import hmac
from fastapi import APIRouter, BackgroundTasks, Header, HTTPException, status
from app.core.config import settings
from app.core.database import get_tx
from app.services import notification_service

router = APIRouter(prefix="/jobs", tags=["Scheduled Jobs"])


@router.post("/daily-refresh")
def daily_refresh(
    background_tasks: BackgroundTasks,
    x_job_secret: str = Header(default="", alias="X-Job-Secret"),
):
    """
    Secret-protected endpoint triggered daily by GitHub Actions Cron (free!).
    1. Marks any 'paid' member whose paid_till < today as 'unpaid'.
    2. Fires background overdue reminder trigger hook (ready for WhatsApp Cloud API).
    """
    if not x_job_secret or not hmac.compare_digest(x_job_secret, settings.JOB_SECRET):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid job secret")

    today = settings.get_today()
    results = []

    with get_tx() as conn:
        gyms = conn.execute("SELECT id, name FROM gyms").fetchall()
        for g in gyms:
            gid = str(g["id"])
            updated = conn.execute(
                "SELECT fn_refresh_overdue_members(%s, %s) AS cnt",
                (gid, today),
            ).fetchone()["cnt"]

            unpaid_cnt = conn.execute(
                "SELECT unpaid_count FROM gym_member_counters WHERE gym_id = %s",
                (gid,),
            ).fetchone()
            total_unpaid = int(unpaid_cnt["unpaid_count"]) if unpaid_cnt else 0

            results.append({
                "gymId": gid,
                "gymName": g["name"],
                "newlyMarkedUnpaid": int(updated),
                "totalUnpaid": total_unpaid,
            })
            if total_unpaid > 0:
                background_tasks.add_task(notification_service.trigger_overdue_reminder_batch, gid, total_unpaid)

    return {"success": True, "date": today.isoformat(), "gyms": results}
