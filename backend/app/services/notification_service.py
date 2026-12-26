"""
Background trigger hooks for WhatsApp messages, SMS, and push notifications.
Called via FastAPI BackgroundTasks so API responses stay instant even at 100k+ scale.

Swap the print/log bodies below with WhatsApp Cloud API / Twilio / FCM calls when ready.
"""
import logging

logger = logging.getLogger("kanna_gym.notifications")


def trigger_welcome_whatsapp(member_name: str, phone: str, plan_name: str, paid_till: str) -> None:
    logger.info(
        "[TRIGGER:WHATSAPP_WELCOME] to=%s name=%s plan=%s paid_till=%s",
        phone, member_name, plan_name, paid_till,
    )


def trigger_payment_receipt_whatsapp(member_name: str, phone: str, amount: float, paid_till: str) -> None:
    logger.info(
        "[TRIGGER:WHATSAPP_RECEIPT] to=%s name=%s amount=%.2f paid_till=%s",
        phone, member_name, amount, paid_till,
    )


def trigger_owner_new_request_alert(staff_name: str, member_name: str, plan_name: str) -> None:
    logger.info(
        "[TRIGGER:OWNER_ALERT] New member request from staff=%s for member=%s (%s)",
        staff_name, member_name, plan_name,
    )


def trigger_staff_request_decision_alert(member_name: str, decision: str) -> None:
    logger.info(
        "[TRIGGER:STAFF_ALERT] Request for member=%s marked as %s",
        member_name, decision,
    )


def trigger_overdue_reminder_batch(gym_id: str, overdue_count: int) -> None:
    logger.info(
        "[TRIGGER:OVERDUE_REMINDERS] gym_id=%s count=%d",
        gym_id, overdue_count,
    )


def trigger_owner_staff_collection_alert(staff_name: str, member_name: str, amount: float) -> None:
    logger.info(
        "[TRIGGER:OWNER_ALERT] Staff=%s collected ₹%.2f from member=%s (awaiting handover)",
        staff_name, amount, member_name,
    )


def trigger_staff_handover_confirmed_alert(staff_name: str, amount: float, count: int) -> None:
    logger.info(
        "[TRIGGER:STAFF_ALERT] Owner confirmed handover of ₹%.2f (%d payments) from staff=%s",
        amount, count, staff_name,
    )
