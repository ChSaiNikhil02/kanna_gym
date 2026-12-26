from datetime import timedelta
from fastapi import HTTPException, status
from app.core.config import settings
from app.core.database import get_conn, get_tx
from app.utils.formatting import format_relative_day, sanitize_phone


def list_requests(gym_id: str, user_id: str, role: str) -> list[dict]:
    today = settings.get_today()
    fee_col = ", r.estimated_fee" if role == "admin" else ""
    staff_filter = "AND r.requested_by = %s" if role == "staff" else ""
    params = (gym_id, user_id) if role == "staff" else (gym_id,)

    with get_conn() as conn:
        rows = conn.execute(
            f"""
            SELECT r.id, r.full_name, r.phone, r.status, r.requested_on{fee_col},
                   p.name AS plan_name, u.full_name AS requested_by_name
            FROM member_requests r
            JOIN membership_plans p ON p.id = r.plan_id
            JOIN users u ON u.id = r.requested_by
            WHERE r.gym_id = %s {staff_filter}
            ORDER BY CASE WHEN r.status = 'waiting' THEN 0 ELSE 1 END, r.created_at DESC
            LIMIT 100
            """,
            params,
        ).fetchall()

    out = []
    for r in rows:
        item = {
            "id": str(r["id"]),
            "name": r["full_name"],
            "phone": r["phone"],
            "plan": r["plan_name"],
            "requestedBy": r["requested_by_name"].split(" ")[0],
            "dateLabel": format_relative_day(r["requested_on"], today),
            "status": r["status"],
        }
        if role == "admin":
            item["fee"] = float(r["estimated_fee"])
        out.append(item)
    return out


def create_request(gym_id: str, staff_id: str, name: str, phone: str, plan_name: str) -> dict:
    today = settings.get_today()
    clean_phone = sanitize_phone(phone)
    if len(clean_phone) < 10:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Enter a valid 10-digit WhatsApp number")

    with get_tx() as conn:
        plan = conn.execute(
            "SELECT id, name, price_inr FROM membership_plans WHERE gym_id = %s AND name = %s AND is_active = TRUE LIMIT 1",
            (gym_id, plan_name),
        ).fetchone()
        if not plan:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Selected plan not found")

        row = conn.execute(
            """
            INSERT INTO member_requests (gym_id, full_name, phone, plan_id, estimated_fee, requested_by, status, requested_on)
            VALUES (%s, %s, %s, %s, %s, %s, 'waiting', %s)
            RETURNING id, status
            """,
            (gym_id, name.strip(), clean_phone, plan["id"], float(plan["price_inr"]), staff_id, today),
        ).fetchone()

    return {
        "id": str(row["id"]),
        "name": name.strip(),
        "plan": plan["name"],
        "dateLabel": "Today",
        "status": row["status"],
    }


def approve_request(gym_id: str, admin_id: str, request_id: str) -> dict:
    today = settings.get_today()

    with get_tx() as conn:
        req = conn.execute(
            """
            SELECT r.id, r.full_name, r.phone, r.plan_id, r.estimated_fee, r.status, p.duration_days
            FROM member_requests r
            JOIN membership_plans p ON p.id = r.plan_id
            WHERE r.id = %s AND r.gym_id = %s
            FOR UPDATE
            """,
            (request_id, gym_id),
        ).fetchone()
        if not req:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Request not found")
        if req["status"] != "waiting":
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Request already processed")

        fee = float(req["estimated_fee"])
        paid_till = today + timedelta(days=int(req["duration_days"]))

        mem = conn.execute(
            """
            INSERT INTO members (gym_id, plan_id, full_name, phone, status, agreed_fee, joined_on, paid_till, created_by)
            VALUES (%s, %s, %s, %s, 'paid', %s, %s, %s, %s)
            RETURNING id
            """,
            (gym_id, req["plan_id"], req["full_name"], req["phone"], fee, today, paid_till, admin_id),
        ).fetchone()
        member_id = str(mem["id"])

        conn.execute(
            """
            INSERT INTO payments (gym_id, member_id, plan_id, amount, payment_method, paid_on, period_start, period_end, recorded_by)
            VALUES (%s, %s, %s, %s, 'cash', %s, %s, %s, %s)
            """,
            (gym_id, member_id, req["plan_id"], fee, today, today, paid_till, admin_id),
        )

        conn.execute(
            """
            UPDATE member_requests
            SET status = 'added', reviewed_by = %s, approved_member_id = %s, reviewed_at = NOW()
            WHERE id = %s
            """,
            (admin_id, member_id, request_id),
        )

    return {"requestId": request_id, "memberId": member_id, "name": req["full_name"], "fee": fee, "status": "added"}


def reject_request(gym_id: str, admin_id: str, request_id: str) -> dict:
    with get_tx() as conn:
        row = conn.execute(
            """
            UPDATE member_requests
            SET status = 'rejected', reviewed_by = %s, reviewed_at = NOW()
            WHERE id = %s AND gym_id = %s AND status = 'waiting'
            RETURNING id, full_name
            """,
            (admin_id, request_id, gym_id),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Waiting request not found")
    return {"requestId": request_id, "name": row["full_name"], "status": "rejected"}
