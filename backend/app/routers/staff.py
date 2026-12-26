from fastapi import APIRouter, BackgroundTasks, Depends
from app.dependencies.auth import AuthUser, require_role
from app.schemas.api import CreateStaffRequest
from app.services import notification_service, staff_service

router = APIRouter(prefix="/staff", tags=["Staff (Admin Only)"])


@router.get("")
def list_staff(user: AuthUser = Depends(require_role("admin"))):
    return {"success": True, "data": staff_service.list_staff(user.gym_id)}


@router.post("", status_code=201)
def create_staff(body: CreateStaffRequest, user: AuthUser = Depends(require_role("admin"))):
    data = staff_service.create_staff(user.gym_id, body.name, body.role, body.phone, body.pin)
    return {"success": True, "data": data}


@router.patch("/{staff_id}/toggle")
def toggle_staff(staff_id: str, user: AuthUser = Depends(require_role("admin"))):
    data = staff_service.toggle_staff_access(user.gym_id, staff_id)
    return {"success": True, "data": data}


@router.post("/{staff_id}/handover")
def confirm_handover(
    staff_id: str,
    background_tasks: BackgroundTasks,
    user: AuthUser = Depends(require_role("admin")),
):
    data = staff_service.mark_staff_handover(user.gym_id, user.id, staff_id)
    if data["settledCount"] > 0:
        background_tasks.add_task(
            notification_service.trigger_staff_handover_confirmed_alert,
            data["staffName"], data["settledAmount"], data["settledCount"],
        )
    return {"success": True, "data": data}
