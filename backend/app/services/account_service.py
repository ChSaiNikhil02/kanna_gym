import calendar
import csv
import io
import json
from datetime import date
from app.core.config import settings
from app.core.database import get_conn, get_tx


def get_monthly_accounts(gym_id: str, month: str | None = None) -> dict:
    today = settings.get_today()
    target = month if (month and len(month) == 7 and month[4] == "-") else today.isoformat()[:7]
    year, mon = map(int, target.split("-"))
    days_in_month = calendar.monthrange(year, mon)[1]
    month_start = date(year, mon, 1)
    month_end = date(year, mon, days_in_month)

    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT summary_date, money_in, money_out
            FROM daily_financial_summary
            WHERE gym_id = %s AND summary_date >= %s AND summary_date <= %s
            ORDER BY summary_date ASC
            """,
            (gym_id, month_start, month_end),
        ).fetchall()

    money_in = 0.0
    money_out = 0.0
    daily = []
    for r in rows:
        mi = float(r["money_in"])
        mo = float(r["money_out"])
        money_in += mi
        money_out += mo
        daily.append({
            "isoDate": r["summary_date"].isoformat(),
            "day": r["summary_date"].day,
            "moneyIn": mi,
            "moneyOut": mo,
        })

    return {
        "month": target,
        "todayIso": today.isoformat(),
        "daysInMonth": days_in_month,
        "moneyIn": money_in,
        "moneyOut": money_out,
        "leftWithYou": money_in - money_out,
        "daily": daily,
    }


def get_day_ledger(gym_id: str, date_str: str | None = None) -> dict:
    today = settings.get_today()
    target_date = date.fromisoformat(date_str) if date_str else today

    with get_conn() as conn:
        summary = conn.execute(
            "SELECT money_in, money_out FROM daily_financial_summary WHERE gym_id = %s AND summary_date = %s",
            (gym_id, target_date),
        ).fetchone() or {"money_in": 0, "money_out": 0}

        rows = conn.execute(
            """
            SELECT id, tx_type, title, amount, member_id, icon_key
            FROM v_daily_ledger
            WHERE gym_id = %s AND tx_date = %s
            ORDER BY tx_type ASC, created_at DESC
            """,
            (gym_id, target_date),
        ).fetchall()

    is_today = target_date == today
    txs = [
        {
            "id": str(r["id"]),
            "type": r["tx_type"],
            "title": r["title"],
            "subtitle": (
                ("Fee paid, today" if is_today else "Fee paid")
                if r["tx_type"] == "in"
                else ("Expense, today" if is_today else "Expense")
            ),
            "amount": float(r["amount"]),
            "memberId": str(r["member_id"]) if r["member_id"] else None,
            "iconType": r["icon_key"],
        }
        for r in rows
    ]

    return {
        "isoDate": target_date.isoformat(),
        "isToday": is_today,
        "moneyIn": float(summary["money_in"]),
        "moneyOut": float(summary["money_out"]),
        "transactions": txs,
    }


def add_expense(gym_id: str, admin_id: str, title: str, amount: float, category_slug: str, spent_on: str | None) -> dict:
    target_date = date.fromisoformat(spent_on) if spent_on else settings.get_today()

    with get_tx() as conn:
        cat = conn.execute(
            "SELECT id, icon_key FROM expense_categories WHERE slug = %s LIMIT 1",
            (category_slug,),
        ).fetchone() or conn.execute(
            "SELECT id, icon_key FROM expense_categories WHERE slug = 'other' LIMIT 1"
        ).fetchone()

        row = conn.execute(
            """
            INSERT INTO expenses (gym_id, category_id, title, amount, spent_on, payment_method, recorded_by)
            VALUES (%s, %s, %s, %s, %s, 'cash', %s)
            RETURNING id
            """,
            (gym_id, cat["id"], title.strip(), amount, target_date, admin_id),
        ).fetchone()

        conn.execute(
            """
            INSERT INTO audit_logs (gym_id, actor_id, action, entity_type, entity_id, meta)
            VALUES (%s, %s, 'EXPENSE_ADDED', 'expense', %s, %s::jsonb)
            """,
            (gym_id, admin_id, str(row["id"]), json.dumps({"title": title.strip(), "amount": amount})),
        )

    return {
        "id": str(row["id"]),
        "title": title.strip(),
        "amount": amount,
        "iconType": cat["icon_key"],
        "isoDate": target_date.isoformat(),
    }


def export_monthly_csv(gym_id: str, month: str | None = None) -> tuple[str, str]:
    today = settings.get_today()
    target = month if (month and len(month) == 7 and month[4] == "-") else today.isoformat()[:7]
    year, mon = map(int, target.split("-"))
    days_in_month = calendar.monthrange(year, mon)[1]
    month_start = date(year, mon, 1)
    month_end = date(year, mon, days_in_month)

    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT tx_date, tx_type, title, amount
            FROM v_daily_ledger
            WHERE gym_id = %s AND tx_date >= %s AND tx_date <= %s
            ORDER BY tx_date DESC, created_at DESC
            """,
            (gym_id, month_start, month_end),
        ).fetchall()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Date", "Type", "Title", "Amount (INR)"])
    for r in rows:
        writer.writerow([
            r["tx_date"].isoformat(),
            "Money In" if r["tx_type"] == "in" else "Money Out",
            r["title"],
            float(r["amount"]),
        ])

    return f"kanna-gym-accounts-{target}.csv", buf.getvalue()
