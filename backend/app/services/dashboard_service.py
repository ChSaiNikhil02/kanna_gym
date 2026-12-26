from datetime import timedelta
from app.core.config import settings
from app.core.database import get_conn
from app.utils.formatting import format_relative_day, format_short_date
from app.services.member_service import compute_billing_info

WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def get_admin_dashboard(gym_id: str) -> dict:
    today = settings.get_today()
    month_start = today.replace(day=1)
    seven_days_start = today - timedelta(days=6)

    with get_conn() as conn:
        # 1. O(1) member counts
        counters = conn.execute(
            "SELECT total_count, paid_count, unpaid_count, stopped_count FROM gym_member_counters WHERE gym_id = %s",
            (gym_id,),
        ).fetchone() or {"total_count": 0, "paid_count": 0, "unpaid_count": 0, "stopped_count": 0}

        # 2. O(1) today rollup
        today_sum = conn.execute(
            "SELECT money_in, money_out, payment_count FROM daily_financial_summary WHERE gym_id = %s AND summary_date = %s",
            (gym_id, today),
        ).fetchone() or {"money_in": 0, "money_out": 0, "payment_count": 0}

        # 3. Monthly rollup (scans <= 31 rows even at 1M+ records)
        month_sum = conn.execute(
            """
            SELECT COALESCE(SUM(money_in), 0) AS money_in, COALESCE(SUM(money_out), 0) AS money_out
            FROM daily_financial_summary
            WHERE gym_id = %s AND summary_date >= %s AND summary_date <= %s
            """,
            (gym_id, month_start, today),
        ).fetchone() or {"money_in": 0, "money_out": 0}

        # 4. 7-day chart
        week_rows = conn.execute(
            """
            SELECT summary_date, money_in, money_out
            FROM daily_financial_summary
            WHERE gym_id = %s AND summary_date >= %s AND summary_date <= %s
            ORDER BY summary_date ASC
            """,
            (gym_id, seven_days_start, today),
        ).fetchall()

        # 5. Pending staff requests (partial index idx_requests_gym_waiting)
        pending_reqs = conn.execute(
            """
            SELECT r.id, r.full_name, r.phone, r.estimated_fee, r.requested_on, r.status,
                   p.name AS plan_name, u.full_name AS requested_by_name
            FROM member_requests r
            JOIN membership_plans p ON p.id = r.plan_id
            JOIN users u ON u.id = r.requested_by
            WHERE r.gym_id = %s AND r.status = 'waiting'
            ORDER BY r.created_at DESC
            LIMIT 20
            """,
            (gym_id,),
        ).fetchall()

        # 6. Top 5 overdue members (composite index idx_members_gym_status_paid_till)
        overdue = conn.execute(
            """
            SELECT m.id, m.full_name, m.phone, m.agreed_fee, m.pending_balance, m.paid_till, p.duration_days
            FROM members m
            JOIN membership_plans p ON p.id = m.plan_id
            WHERE m.gym_id = %s AND m.is_deleted = FALSE AND m.status = 'unpaid'
            ORDER BY m.paid_till ASC
            LIMIT 5
            """,
            (gym_id,),
        ).fetchall()

        # 7. Spent today
        spent_rows = conn.execute(
            """
            SELECT e.id, e.title, e.amount, c.icon_key
            FROM expenses e
            JOIN expense_categories c ON c.id = e.category_id
            WHERE e.gym_id = %s AND e.spent_on = %s
            ORDER BY e.created_at DESC
            """,
            (gym_id, today),
        ).fetchall()

        # 8. New this week
        new_rows = conn.execute(
            """
            SELECT id, full_name, joined_on
            FROM members
            WHERE gym_id = %s AND is_deleted = FALSE AND joined_on >= %s AND joined_on <= %s
            ORDER BY joined_on DESC, created_at DESC
            LIMIT 10
            """,
            (gym_id, seven_days_start, today),
        ).fetchall()

        # 9. Active plans
        plans = conn.execute(
            """
            SELECT id, name, duration_days, price_inr
            FROM membership_plans
            WHERE gym_id = %s AND is_active = TRUE
            ORDER BY sort_order ASC
            """,
            (gym_id,),
        ).fetchall()

        # 10. Money currently held by staff (uses partial index idx_staff_collections_holding)
        holding_rows = conn.execute(
            """
            SELECT sc.id, sc.staff_id, sc.amount, sc.payment_method, sc.collected_on,
                   u.full_name AS staff_name, u.staff_role_label, u.phone AS staff_phone,
                   m.full_name AS member_name
            FROM staff_collections sc
            JOIN users u ON u.id = sc.staff_id
            JOIN members m ON m.id = sc.member_id
            WHERE sc.gym_id = %s AND sc.status = 'holding'
            ORDER BY sc.created_at DESC
            """,
            (gym_id,),
        ).fetchall()

    # Group unhanded staff collections by staff member
    staff_map: dict[str, dict] = {}
    for r in holding_rows:
        sid = str(r["staff_id"])
        if sid not in staff_map:
            staff_map[sid] = {
                "staffId": sid,
                "staffName": r["staff_name"],
                "role": r["staff_role_label"],
                "phone": r["staff_phone"],
                "total": 0.0,
                "count": 0,
                "items": [],
            }
        amt = float(r["amount"])
        staff_map[sid]["total"] += amt
        staff_map[sid]["count"] += 1
        staff_map[sid]["items"].append({
            "id": str(r["id"]),
            "memberName": r["member_name"],
            "amount": amt,
            "paymentMethod": r["payment_method"],
            "dateLabel": format_relative_day(r["collected_on"], today),
        })
    staff_collections = sorted(staff_map.values(), key=lambda x: x["total"], reverse=True)

    collected_today = float(today_sum["money_in"])
    spent_today = float(today_sum["money_out"])
    day_map = {r["summary_date"]: (float(r["money_in"]), float(r["money_out"])) for r in week_rows}

    week_chart = []
    for i in range(7):
        d = seven_days_start + timedelta(days=i)
        mi, mo = day_map.get(d, (0.0, 0.0))
        week_chart.append({
            "isoDate": d.isoformat(),
            "label": "Today" if d == today else WEEKDAY_SHORT[d.weekday()],
            "isToday": d == today,
            "moneyIn": mi,
            "moneyOut": mo,
        })

    return {
        "todayIso": today.isoformat(),
        "collectedToday": collected_today,
        "todayPaymentCount": int(today_sum["payment_count"]),
        "spentToday": spent_today,
        "leftToday": collected_today - spent_today,
        "monthIn": float(month_sum["money_in"]),
        "monthOut": float(month_sum["money_out"]),
        "counts": {
            "total": int(counters["total_count"]),
            "paid": int(counters["paid_count"]),
            "unpaid": int(counters["unpaid_count"]),
            "stopped": int(counters["stopped_count"]),
        },
        "weekChart": week_chart,
        "pendingRequests": [
            {
                "id": str(r["id"]),
                "name": r["full_name"],
                "phone": r["phone"],
                "plan": r["plan_name"],
                "fee": float(r["estimated_fee"]),
                "requestedBy": r["requested_by_name"].split(" ")[0],
                "dateLabel": format_relative_day(r["requested_on"], today),
                "status": r["status"],
            }
            for r in pending_reqs
        ],
        "overdueMembers": [
            {
                "id": str(m["id"]),
                "name": m["full_name"],
                "phone": m["phone"],
                "fee": float(m["agreed_fee"]),
                "daysLate": b["daysLate"],
                "monthsDue": b["monthsDue"],
                "pendingBalance": b["pendingBalance"],
                "totalDue": b["totalDue"],
            }
            for m in overdue
            for b in [compute_billing_info("unpaid", float(m["agreed_fee"]), int(m["duration_days"]), m["paid_till"], float(m["pending_balance"]), today)]
        ],
        "spentTodayItems": [
            {
                "id": str(e["id"]),
                "title": e["title"],
                "amount": float(e["amount"]),
                "iconType": e["icon_key"],
            }
            for e in spent_rows
        ],
        "newThisWeek": [
            {
                "id": str(m["id"]),
                "name": m["full_name"],
                "joinedDate": format_short_date(m["joined_on"]),
                "joinedLabel": format_relative_day(m["joined_on"], today),
            }
            for m in new_rows
        ],
        "plans": [
            {
                "id": str(p["id"]),
                "name": p["name"],
                "durationDays": int(p["duration_days"]),
                "price": float(p["price_inr"]),
            }
            for p in plans
        ],
        "staffCollections": staff_collections,
    }


# STRICT Staff Home — zero gym revenue, expenses, or other staff info!
# Only shows THIS staff member's own unhanded cash ("Money collected by me") while > 0.
def get_staff_home(gym_id: str, staff_id: str) -> dict:
    today = settings.get_today()

    with get_conn() as conn:
        counters = conn.execute(
            "SELECT total_count, paid_count, unpaid_count, stopped_count FROM gym_member_counters WHERE gym_id = %s",
            (gym_id,),
        ).fetchone() or {"total_count": 0, "paid_count": 0, "unpaid_count": 0, "stopped_count": 0}

        overdue = conn.execute(
            """
            SELECT id, full_name, phone, paid_till
            FROM members
            WHERE gym_id = %s AND is_deleted = FALSE AND status = 'unpaid'
            ORDER BY paid_till ASC
            LIMIT 5
            """,
            (gym_id,),
        ).fetchall()

        plans = conn.execute(
            "SELECT id, name, duration_days FROM membership_plans WHERE gym_id = %s AND is_active = TRUE ORDER BY sort_order ASC",
            (gym_id,),
        ).fetchall()

        my_holding = conn.execute(
            """
            SELECT sc.id, sc.amount, sc.payment_method, sc.collected_on, m.full_name AS member_name
            FROM staff_collections sc
            JOIN members m ON m.id = sc.member_id
            WHERE sc.gym_id = %s AND sc.staff_id = %s AND sc.status = 'holding'
            ORDER BY sc.created_at DESC
            """,
            (gym_id, staff_id),
        ).fetchall()

    holding_total = sum(float(r["amount"]) for r in my_holding)

    return {
        "todayIso": today.isoformat(),
        "counts": {
            "total": int(counters["total_count"]),
            "paid": int(counters["paid_count"]),
            "unpaid": int(counters["unpaid_count"]),
            "stopped": int(counters["stopped_count"]),
        },
        "overdueMembers": [
            {
                "id": str(m["id"]),
                "name": m["full_name"],
                "phone": m["phone"],
                "daysLate": max(1, (today - m["paid_till"]).days),
            }
            for m in overdue
        ],
        "plans": [
            {"id": str(p["id"]), "name": p["name"], "durationDays": int(p["duration_days"])}
            for p in plans
        ],
        "myCollected": {
            "total": holding_total,
            "count": len(my_holding),
            "items": [
                {
                    "id": str(r["id"]),
                    "memberName": r["member_name"],
                    "amount": float(r["amount"]),
                    "paymentMethod": r["payment_method"],
                    "dateLabel": format_relative_day(r["collected_on"], today),
                }
                for r in my_holding
            ],
        },
    }
