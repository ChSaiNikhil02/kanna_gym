import json
from fastapi import HTTPException, status
from app.core.database import get_conn, get_tx
from app.core.security import hash_secret
from app.utils.formatting import sanitize_phone


def list_staff(gym_id: str) -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT id, full_name, staff_role_label, phone, can_use_app, last_login_at
            FROM users
            WHERE gym_id = %s AND role = 'staff'
            ORDER BY created_at ASC
            """,
            (gym_id,),
        ).fetchall()

    return [
        {
            "id": str(s["id"]),
            "name": s["full_name"],
            "role": s["staff_role_label"],
            "phone": s["phone"],
            "active": bool(s["can_use_app"]),
            "lastLoginAt": s["last_login_at"].isoformat() if s["last_login_at"] else None,
        }
        for s in rows
    ]


def create_staff(gym_id: str, name: str, role: str, phone: str, pin: str) -> dict:
    clean_phone = sanitize_phone(phone)
    if len(clean_phone) < 10:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Enter a valid 10-digit phone number")

    pin_hash = hash_secret(pin)
    with get_tx() as conn:
        row = conn.execute(
            """
            INSERT INTO users (gym_id, full_name, phone, password_hash, role, staff_role_label, can_use_app)
            VALUES (%s, %s, %s, %s, 'staff', %s, TRUE)
            RETURNING id, full_name, staff_role_label, phone, can_use_app
            """,
            (gym_id, name.strip(), clean_phone, pin_hash, role.strip() or "Trainer"),
        ).fetchone()

    return {
        "id": str(row["id"]),
        "name": row["full_name"],
        "role": row["staff_role_label"],
        "phone": row["phone"],
        "active": bool(row["can_use_app"]),
    }


def toggle_staff_access(gym_id: str, staff_id: str) -> dict:
    with get_tx() as conn:
        row = conn.execute(
            """
            UPDATE users
            SET can_use_app = NOT can_use_app
            WHERE id = %s AND gym_id = %s AND role = 'staff'
            RETURNING id, full_name, staff_role_label, phone, can_use_app
            """,
            (staff_id, gym_id),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Staff member not found")

        # Instant kill-switch: revoke all active refresh tokens when turned OFF
        if not row["can_use_app"]:
            conn.execute(
                "UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = %s AND revoked_at IS NULL",
                (staff_id,),
            )

    return {
        "id": str(row["id"]),
        "name": row["full_name"],
        "role": row["staff_role_label"],
        "phone": row["phone"],
        "active": bool(row["can_use_app"]),
    }


def mark_staff_handover(gym_id: str, admin_id: str, staff_id: str) -> dict:
    """
    Owner clicks tick mark confirming they physically received all cash held by this staff member.
    NOW (and only now!) we insert the real rows into `payments`, which triggers
    daily_financial_summary and updates Collected today, Left with you, Day by day,
    December so far, and Accounts!
    """
    from app.core.config import settings

    today = settings.get_today()

    with get_tx() as conn:
        staff = conn.execute(
            "SELECT id, full_name FROM users WHERE id = %s AND gym_id = %s AND role = 'staff' LIMIT 1",
            (staff_id, gym_id),
        ).fetchone()
        if not staff:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Staff member not found")

        holding_rows = conn.execute(
            """
            SELECT sc.id, sc.member_id, sc.plan_id, sc.amount, sc.payment_method,
                   sc.period_start, sc.period_end, sc.notes, sc.payment_id
            FROM staff_collections sc
            WHERE sc.gym_id = %s AND sc.staff_id = %s AND sc.status = 'holding'
            FOR UPDATE
            """,
            (gym_id, staff_id),
        ).fetchall()

        settled_count = len(holding_rows)
        settled_amount = 0.0

        for r in holding_rows:
            amt = float(r["amount"])
            settled_amount += amt

            # Create the real payment entry NOW (triggers daily_financial_summary!)
            pay_id = r["payment_id"]
            if pay_id is None:
                pay_row = conn.execute(
                    """
                    INSERT INTO payments (
                      gym_id, member_id, plan_id, amount, payment_method,
                      paid_on, period_start, period_end, recorded_by, notes
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    RETURNING id
                    """,
                    (
                        gym_id,
                        r["member_id"],
                        r["plan_id"],
                        amt,
                        r["payment_method"],
                        today,
                        r["period_start"],
                        r["period_end"],
                        staff_id,
                        r["notes"] or f"Handed over by {staff['full_name'].split(' ')[0]}",
                    ),
                ).fetchone()
                pay_id = pay_row["id"]

            conn.execute(
                """
                UPDATE staff_collections
                SET status = 'handed_over',
                    payment_id = %s,
                    handed_over_by = %s,
                    handed_over_at = NOW()
                WHERE id = %s
                """,
                (pay_id, admin_id, r["id"]),
            )

        if settled_count > 0:
            conn.execute(
                """
                INSERT INTO audit_logs (gym_id, actor_id, action, entity_type, entity_id, meta)
                VALUES (%s, %s, 'STAFF_CASH_HANDED_OVER', 'user', %s, %s::jsonb)
                """,
                (gym_id, admin_id, staff_id, json.dumps({"amount": settled_amount, "count": settled_count})),
            )

    return {
        "staffId": staff_id,
        "staffName": staff["full_name"],
        "settledAmount": settled_amount,
        "settledCount": settled_count,
    }
