import json
import math
from datetime import date, timedelta
from fastapi import HTTPException, status
from app.core.config import settings
from app.core.database import get_conn, get_tx
from app.core.security import verify_secret
from app.utils.formatting import format_short_date, sanitize_phone


def compute_billing_info(
    mem_status: str,
    agreed_fee: float,
    duration_days: int,
    paid_till: date,
    pending_balance: float,
    today: date,
) -> dict:
    """Single source of truth for overdue months, monthly rate, and balance due."""
    plan_months = max(1, round(duration_days / 30))
    monthly_rate = round(agreed_fee / plan_months)

    if mem_status == "unpaid":
        days_late = max(1, (today - paid_till).days)
        months_due = max(1, math.ceil(days_late / 30))
        gross_due = months_due * monthly_rate
        total_due = round(pending_balance) if pending_balance > 0 else gross_due
    elif mem_status == "paid":
        days_late = 0
        months_due = 0
        gross_due = 0
        total_due = round(pending_balance) if pending_balance > 0 else 0
    else:
        # stopped
        days_late = max(0, (today - paid_till).days)
        months_due = 0
        gross_due = 0
        total_due = round(pending_balance) if pending_balance > 0 else 0

    return {
        "planMonths": plan_months,
        "monthlyRate": monthly_rate,
        "daysLate": days_late if mem_status == "unpaid" else None,
        "monthsDue": months_due,
        "pendingBalance": round(pending_balance),
        "grossDue": gross_due,
        "totalDue": total_due,
    }


def list_members(
    gym_id: str,
    role: str,
    status_filter: str = "all",
    search: str = "",
    limit: int = 50,
    offset: int = 0,
) -> dict:
    today = settings.get_today()
    safe_limit = min(max(1, limit), 100)
    safe_offset = max(0, offset)

    conditions = ["m.gym_id = %s", "m.is_deleted = FALSE"]
    params: list = [gym_id]

    if status_filter in ("paid", "unpaid", "stopped"):
        conditions.append("m.status = %s")
        params.append(status_filter)

    q = search.strip()
    if q:
        conditions.append("(m.full_name ILIKE %s OR m.phone ILIKE %s)")
        like = f"%{q}%"
        params.extend([like, like])

    where_sql = " AND ".join(conditions)
    extra_cols = ", m.agreed_fee, m.pending_balance, p.duration_days" if role == "admin" else ", p.duration_days"

    with get_conn() as conn:
        counters = conn.execute(
            "SELECT total_count, paid_count, unpaid_count, stopped_count FROM gym_member_counters WHERE gym_id = %s",
            (gym_id,),
        ).fetchone() or {"total_count": 0, "paid_count": 0, "unpaid_count": 0, "stopped_count": 0}

        rows = conn.execute(
            f"""
            SELECT m.id, m.full_name, m.phone, m.status, m.joined_on, m.paid_till,
                   p.name AS plan_name{extra_cols}
            FROM members m
            JOIN membership_plans p ON p.id = m.plan_id
            WHERE {where_sql}
            ORDER BY m.joined_on DESC, m.created_at DESC
            LIMIT %s OFFSET %s
            """,
            [*params, safe_limit, safe_offset],
        ).fetchall()

    items = []
    for m in rows:
        days_late = max(1, (today - m["paid_till"]).days) if m["status"] == "unpaid" else None
        months_due = max(1, math.ceil(days_late / 30)) if days_late else 0
        item = {
            "id": str(m["id"]),
            "name": m["full_name"],
            "phone": m["phone"],
            "status": m["status"],
            "plan": m["plan_name"],
            "joinedDate": format_short_date(m["joined_on"]),
            "paidTill": format_short_date(m["paid_till"]),
            "paidTillIso": m["paid_till"].isoformat(),
            "daysLate": days_late,
            "monthsDue": months_due,
        }
        if role == "admin":
            billing = compute_billing_info(
                m["status"],
                float(m["agreed_fee"]),
                int(m["duration_days"]),
                m["paid_till"],
                float(m["pending_balance"]),
                today,
            )
            item["fee"] = float(m["agreed_fee"])
            item["monthlyRate"] = billing["monthlyRate"]
            item["pendingBalance"] = billing["pendingBalance"]
            item["totalDue"] = billing["totalDue"]
        items.append(item)

    return {
        "items": items,
        "counts": {
            "total": int(counters["total_count"]),
            "paid": int(counters["paid_count"]),
            "unpaid": int(counters["unpaid_count"]),
            "stopped": int(counters["stopped_count"]),
        },
        "pagination": {
            "limit": safe_limit,
            "offset": safe_offset,
            "hasMore": len(items) == safe_limit,
        },
    }


def get_member_detail(gym_id: str, member_id: str, role: str) -> dict:
    today = settings.get_today()

    with get_conn() as conn:
        m = conn.execute(
            """
            SELECT m.id, m.full_name, m.phone, m.status, m.agreed_fee, m.pending_balance,
                   m.joined_on, m.paid_till, m.notes,
                   p.id AS plan_id, p.name AS plan_name, p.duration_days
            FROM members m
            JOIN membership_plans p ON p.id = m.plan_id
            WHERE m.id = %s AND m.gym_id = %s AND m.is_deleted = FALSE
            LIMIT 1
            """,
            (member_id, gym_id),
        ).fetchone()

        if not m:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")

        payments = []
        if role == "admin":
            pay_rows = conn.execute(
                """
                SELECT id, amount, payment_method, paid_on, notes
                FROM payments
                WHERE member_id = %s AND gym_id = %s
                ORDER BY paid_on DESC, created_at DESC
                LIMIT 50
                """,
                (member_id, gym_id),
            ).fetchall()
            payments = [
                {
                    "id": str(p["id"]),
                    "date": format_short_date(p["paid_on"]),
                    "isoDate": p["paid_on"].isoformat(),
                    "amount": float(p["amount"]),
                    "method": p["payment_method"],
                    "note": p["notes"] or "",
                }
                for p in pay_rows
            ]

    billing = compute_billing_info(
        m["status"],
        float(m["agreed_fee"]),
        int(m["duration_days"]),
        m["paid_till"],
        float(m["pending_balance"]),
        today,
    )

    # Preview what new Paid Till date will be if paying advance
    advance_base = max(m["paid_till"], today)
    next_month_paid_till = advance_base + timedelta(days=30)

    data = {
        "id": str(m["id"]),
        "name": m["full_name"],
        "phone": m["phone"],
        "status": m["status"],
        "plan": m["plan_name"],
        "joinedDate": format_short_date(m["joined_on"]),
        "paidTill": format_short_date(m["paid_till"]),
        "paidTillIso": m["paid_till"].isoformat(),
        "daysLate": billing["daysLate"],
        "monthsDue": billing["monthsDue"],
        "notes": m["notes"] or "",
        "payments": payments,
    }
    # Staff can see due amounts on an unpaid member so they can collect accurately via "Paid to me"
    # (They still NEVER receive payment history, gym revenue, accounts, or expenses!)
    if role == "admin" or m["status"] == "unpaid" or billing["pendingBalance"] > 0:
        data.update({
            "planMonths": billing["planMonths"],
            "monthlyRate": billing["monthlyRate"],
            "pendingBalance": billing["pendingBalance"],
            "grossDue": billing["grossDue"],
            "totalDue": billing["totalDue"],
        })
    if role == "admin":
        data.update({
            "fee": float(m["agreed_fee"]),
            "nextAdvancePaidTill": format_short_date(next_month_paid_till),
        })
    return data


def create_member(
    gym_id: str, admin_id: str, name: str, phone: str, plan_name: str, paid_now: bool, payment_method: str
) -> dict:
    today = settings.get_today()
    clean_phone = sanitize_phone(phone)
    if len(clean_phone) < 10:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Enter a valid 10-digit WhatsApp number")

    with get_tx() as conn:
        plan = conn.execute(
            "SELECT id, name, duration_days, price_inr FROM membership_plans WHERE gym_id = %s AND name = %s AND is_active = TRUE LIMIT 1",
            (gym_id, plan_name),
        ).fetchone()
        if not plan:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Selected plan not found")

        fee = float(plan["price_inr"])
        paid_till = today + timedelta(days=int(plan["duration_days"])) if paid_now else today
        mem_status = "paid" if paid_now else "unpaid"

        row = conn.execute(
            """
            INSERT INTO members (gym_id, plan_id, full_name, phone, status, agreed_fee, pending_balance, joined_on, paid_till, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, 0, %s, %s, %s)
            RETURNING id
            """,
            (gym_id, plan["id"], name.strip(), clean_phone, mem_status, fee, today, paid_till, admin_id),
        ).fetchone()
        member_id = str(row["id"])

        if paid_now:
            conn.execute(
                """
                INSERT INTO payments (gym_id, member_id, plan_id, amount, payment_method, paid_on, period_start, period_end, recorded_by, notes)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (gym_id, member_id, plan["id"], fee, payment_method, today, today, paid_till, admin_id, f"Joined ({plan_name})"),
            )

        conn.execute(
            """
            INSERT INTO audit_logs (gym_id, actor_id, action, entity_type, entity_id, meta)
            VALUES (%s, %s, 'MEMBER_CREATED', 'member', %s, %s::jsonb)
            """,
            (gym_id, admin_id, member_id, json.dumps({"name": name.strip(), "plan": plan_name, "paidNow": paid_now})),
        )

    return {
        "id": member_id,
        "name": name.strip(),
        "phone": clean_phone,
        "plan": plan_name,
        "fee": fee,
        "status": mem_status,
        "paidTill": format_short_date(paid_till),
    }


def record_payment(
    gym_id: str,
    admin_id: str,
    member_id: str,
    mode: str = "full",
    custom_amount: float | None = None,
    months: int = 1,
    payment_method: str = "cash",
) -> dict:
    """
    Handles all 4 real-world gym payment scenarios cleanly:
      - 'full':      Pays entire due (all overdue months or remaining pending balance)
      - 'one_month': Pays exactly 1 month rate (reduces >30-day overdue by 30 days)
      - 'advance':   Extends paid_till FROM max(paid_till, today) — never overwrites paid days!
      - 'custom':    Partial payment (e.g. owes 10,000, pays 5,000 -> stores 5,000 pending_balance)
    """
    today = settings.get_today()

    with get_tx() as conn:
        member = conn.execute(
            """
            SELECT m.id, m.full_name, m.phone, m.plan_id, m.status, m.agreed_fee,
                   m.pending_balance, m.paid_till, p.duration_days
            FROM members m
            JOIN membership_plans p ON p.id = m.plan_id
            WHERE m.id = %s AND m.gym_id = %s AND m.is_deleted = FALSE
            FOR UPDATE
            """,
            (member_id, gym_id),
        ).fetchone()
        if not member:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")

        billing = compute_billing_info(
            member["status"],
            float(member["agreed_fee"]),
            int(member["duration_days"]),
            member["paid_till"],
            float(member["pending_balance"]),
            today,
        )
        monthly_rate = billing["monthlyRate"]
        current_paid_till: date = member["paid_till"]
        current_balance = float(member["pending_balance"])

        new_balance = current_balance
        new_paid_till = current_paid_till
        new_status = member["status"]
        note = ""

        if mode == "advance":
            safe_months = max(1, min(24, months))
            amount_to_record = float(safe_months * monthly_rate)
            # Extend from existing paid_till if still active!
            base_date = max(current_paid_till, today)
            new_paid_till = base_date + timedelta(days=30 * safe_months)
            new_status = "paid"
            new_balance = 0.0
            note = f"Advance ({safe_months} mo)"

        elif mode == "one_month":
            amount_to_record = float(monthly_rate)
            if current_balance > 0:
                rem = round(current_balance - amount_to_record, 2)
                if rem <= 0:
                    new_balance = 0.0
                    new_paid_till = max(current_paid_till + timedelta(days=30 * max(1, billing["monthsDue"])), today + timedelta(days=30))
                    new_status = "paid"
                    note = "Cleared remaining balance"
                else:
                    new_balance = rem
                    new_status = "unpaid"
                    note = f"Partial (1 mo) · Bal ₹{int(rem):,}"
            else:
                base_date = current_paid_till if current_paid_till < today else current_paid_till
                new_paid_till = base_date + timedelta(days=30)
                new_status = "paid" if new_paid_till >= today else "unpaid"
                note = "1 month fee"

        elif mode == "custom":
            if not custom_amount or custom_amount <= 0:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Enter a valid payment amount")
            amount_to_record = round(float(custom_amount), 2)

            if member["status"] == "paid" and current_balance <= 0:
                # Custom advance payment for an already-paid member
                months_covered = max(0, int(amount_to_record // monthly_rate))
                if months_covered > 0:
                    new_paid_till = max(current_paid_till, today) + timedelta(days=30 * months_covered)
                note = f"Custom advance (₹{int(amount_to_record):,})"
                new_status = "paid"
            else:
                # Partial payment against overdue/pending balance
                due_base = current_balance if current_balance > 0 else float(billing["grossDue"] or monthly_rate)
                rem = round(due_base - amount_to_record, 2)
                if rem <= 0:
                    new_balance = 0.0
                    target_till = current_paid_till + timedelta(days=30 * max(1, billing["monthsDue"]))
                    new_paid_till = target_till if target_till >= today else today + timedelta(days=30)
                    new_status = "paid"
                    note = "Custom · Full due cleared"
                else:
                    new_balance = rem
                    new_status = "unpaid"
                    note = f"Partial paid · Bal ₹{int(rem):,}"

        else:  # 'full'
            if current_balance > 0:
                amount_to_record = current_balance
                new_balance = 0.0
                target_till = current_paid_till + timedelta(days=30 * max(1, billing["monthsDue"]))
                new_paid_till = target_till if target_till >= today else today + timedelta(days=30)
                new_status = "paid"
                note = "Remaining balance paid"
            elif member["status"] == "unpaid":
                months_to_pay = max(1, billing["monthsDue"])
                amount_to_record = float(months_to_pay * monthly_rate)
                new_paid_till = current_paid_till + timedelta(days=30 * months_to_pay)
                if new_paid_till < today:
                    new_paid_till = today + timedelta(days=30)
                new_balance = 0.0
                new_status = "paid"
                note = f"Full due ({months_to_pay} mo)"
            else:
                # Restarting stopped or paying active plan
                amount_to_record = float(member["agreed_fee"])
                base_date = max(current_paid_till, today)
                new_paid_till = base_date + timedelta(days=int(member["duration_days"]))
                new_balance = 0.0
                new_status = "paid"
                note = "Membership renewal"

        conn.execute(
            """
            INSERT INTO payments (gym_id, member_id, plan_id, amount, payment_method, paid_on, period_start, period_end, recorded_by, notes)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (gym_id, member_id, member["plan_id"], amount_to_record, payment_method, today, current_paid_till, new_paid_till, admin_id, note),
        )

        conn.execute(
            """
            UPDATE members
            SET status = %s,
                paid_till = %s,
                pending_balance = %s,
                stopped_at = NULL
            WHERE id = %s
            """,
            (new_status, new_paid_till, new_balance, member_id),
        )

        conn.execute(
            """
            INSERT INTO audit_logs (gym_id, actor_id, action, entity_type, entity_id, meta)
            VALUES (%s, %s, 'PAYMENT_RECORDED', 'member', %s, %s::jsonb)
            """,
            (
                gym_id,
                admin_id,
                member_id,
                json.dumps({"mode": mode, "amount": amount_to_record, "newBalance": new_balance, "method": payment_method}),
            ),
        )

    return {
        "memberId": member_id,
        "name": member["full_name"],
        "phone": member["phone"],
        "amount": amount_to_record,
        "pendingBalance": new_balance,
        "paidTill": format_short_date(new_paid_till),
        "status": new_status,
        "note": note,
    }


def record_staff_collection(
    gym_id: str,
    staff_id: str,
    staff_name: str,
    member_id: str,
    pin: str,
    mode: str = "full",
    custom_amount: float | None = None,
    payment_method: str = "cash",
) -> dict:
    """
    Staff collects cash/UPI from an unpaid member after confirming with their 4-digit login PIN.
    Creates BOTH the real payment record AND a 'holding' row in staff_collections
    until the Owner clicks the tick button to confirm handover.
    """
    today = settings.get_today()

    with get_tx() as conn:
        # 1. Verify staff's 4-digit login PIN (mistake-proof confirmation)
        staff_row = conn.execute(
            "SELECT password_hash, can_use_app FROM users WHERE id = %s AND gym_id = %s AND role = 'staff' LIMIT 1",
            (staff_id, gym_id),
        ).fetchone()
        if not staff_row or not staff_row["can_use_app"]:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Staff access is turned off")
        if not verify_secret(pin, staff_row["password_hash"]):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Wrong PIN. Please enter your 4-digit login PIN.")

        # 2. Lock member row & calculate exact billing
        member = conn.execute(
            """
            SELECT m.id, m.full_name, m.phone, m.plan_id, m.status, m.agreed_fee,
                   m.pending_balance, m.paid_till, p.duration_days
            FROM members m
            JOIN membership_plans p ON p.id = m.plan_id
            WHERE m.id = %s AND m.gym_id = %s AND m.is_deleted = FALSE
            FOR UPDATE
            """,
            (member_id, gym_id),
        ).fetchone()
        if not member:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")

        billing = compute_billing_info(
            member["status"],
            float(member["agreed_fee"]),
            int(member["duration_days"]),
            member["paid_till"],
            float(member["pending_balance"]),
            today,
        )
        monthly_rate = billing["monthlyRate"]
        current_paid_till: date = member["paid_till"]
        current_balance = float(member["pending_balance"])

        if member["status"] == "paid" and current_balance <= 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This member has already paid")

        new_balance = current_balance
        new_paid_till = current_paid_till
        new_status = member["status"]
        note = ""
        short_staff = staff_name.split(" ")[0]

        if mode == "one_month":
            amount_to_record = float(monthly_rate)
            if current_balance > 0:
                rem = round(current_balance - amount_to_record, 2)
                if rem <= 0:
                    new_balance = 0.0
                    new_paid_till = max(current_paid_till + timedelta(days=30 * max(1, billing["monthsDue"])), today + timedelta(days=30))
                    new_status = "paid"
                    note = f"Paid to {short_staff} · Cleared"
                else:
                    new_balance = rem
                    new_status = "unpaid"
                    note = f"Paid to {short_staff} · Bal ₹{int(rem):,}"
            else:
                new_paid_till = current_paid_till + timedelta(days=30)
                new_status = "paid" if new_paid_till >= today else "unpaid"
                note = f"Paid to {short_staff} (1 mo)"
        elif mode == "custom":
            if not custom_amount or custom_amount <= 0:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Enter a valid amount")
            amount_to_record = round(float(custom_amount), 2)
            due_base = current_balance if current_balance > 0 else float(billing["grossDue"] or monthly_rate)
            rem = round(due_base - amount_to_record, 2)
            if rem <= 0:
                new_balance = 0.0
                target_till = current_paid_till + timedelta(days=30 * max(1, billing["monthsDue"]))
                new_paid_till = target_till if target_till >= today else today + timedelta(days=30)
                new_status = "paid"
                note = f"Paid to {short_staff} · Full cleared"
            else:
                new_balance = rem
                new_status = "unpaid"
                note = f"Paid to {short_staff} · Bal ₹{int(rem):,}"
        else:
            if current_balance > 0:
                amount_to_record = current_balance
                new_balance = 0.0
                target_till = current_paid_till + timedelta(days=30 * max(1, billing["monthsDue"]))
                new_paid_till = target_till if target_till >= today else today + timedelta(days=30)
                new_status = "paid"
                note = f"Paid to {short_staff} · Balance cleared"
            else:
                months_to_pay = max(1, billing["monthsDue"])
                amount_to_record = float(months_to_pay * monthly_rate)
                new_paid_till = current_paid_till + timedelta(days=30 * months_to_pay)
                if new_paid_till < today:
                    new_paid_till = today + timedelta(days=30)
                new_balance = 0.0
                new_status = "paid"
                note = f"Paid to {short_staff} ({months_to_pay} mo)"

        # DO NOT insert into `payments` yet!
        # Money stays ONLY in `staff_collections` (status='holding', payment_id=NULL)
        # so Owner's Collected today, Day by day, December so far, Left with you, and
        # Accounts ledger do NOT change until the Owner clicks the ✓ handover tick mark!
        conn.execute(
            """
            UPDATE members
            SET status = %s, paid_till = %s, pending_balance = %s, stopped_at = NULL
            WHERE id = %s
            """,
            (new_status, new_paid_till, new_balance, member_id),
        )

        conn.execute(
            """
            INSERT INTO staff_collections (
              gym_id, payment_id, member_id, plan_id, staff_id, amount,
              payment_method, period_start, period_end, notes, status, collected_on
            )
            VALUES (%s, NULL, %s, %s, %s, %s, %s, %s, %s, %s, 'holding', %s)
            """,
            (
                gym_id,
                member_id,
                member["plan_id"],
                staff_id,
                amount_to_record,
                payment_method,
                current_paid_till,
                new_paid_till,
                note,
                today,
            ),
        )

        conn.execute(
            """
            INSERT INTO audit_logs (gym_id, actor_id, action, entity_type, entity_id, meta)
            VALUES (%s, %s, 'STAFF_PAYMENT_COLLECTED', 'member', %s, %s::jsonb)
            """,
            (gym_id, staff_id, member_id, json.dumps({"amount": amount_to_record, "newBalance": new_balance, "method": payment_method})),
        )

    return {
        "memberId": member_id,
        "name": member["full_name"],
        "phone": member["phone"],
        "amount": amount_to_record,
        "pendingBalance": new_balance,
        "paidTill": format_short_date(new_paid_till),
        "status": new_status,
        "note": note,
    }


def toggle_member_stopped(gym_id: str, admin_id: str, member_id: str) -> dict:
    today = settings.get_today()

    with get_tx() as conn:
        member = conn.execute(
            "SELECT id, status, paid_till FROM members WHERE id = %s AND gym_id = %s AND is_deleted = FALSE FOR UPDATE",
            (member_id, gym_id),
        ).fetchone()
        if not member:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")

        next_status = (
            ("unpaid" if member["paid_till"] < today else "paid")
            if member["status"] == "stopped"
            else "stopped"
        )

        conn.execute(
            f"UPDATE members SET status = %s, stopped_at = {'NOW()' if next_status == 'stopped' else 'NULL'} WHERE id = %s",
            (next_status, member_id),
        )

        conn.execute(
            """
            INSERT INTO audit_logs (gym_id, actor_id, action, entity_type, entity_id, meta)
            VALUES (%s, %s, 'MEMBER_STATUS_CHANGED', 'member', %s, %s::jsonb)
            """,
            (gym_id, admin_id, member_id, json.dumps({"from": member["status"], "to": next_status})),
        )

    return {"memberId": member_id, "status": next_status}
