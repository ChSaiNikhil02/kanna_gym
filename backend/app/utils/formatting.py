import re
from datetime import date

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def format_short_date(d: date | str) -> str:
    if isinstance(d, str):
        d = date.fromisoformat(d[:10])
    return f"{d.day} {MONTHS[d.month - 1]}"


def format_relative_day(d: date | str, today: date) -> str:
    if isinstance(d, str):
        d = date.fromisoformat(d[:10])
    diff = (today - d).days
    if diff <= 0:
        return "Today"
    if diff == 1:
        return "Yesterday"
    if diff < 30:
        return f"{diff} days ago"
    return format_short_date(d)


def sanitize_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)
    if len(digits) > 10 and digits.startswith("91"):
        return digits[2:]
    return digits
