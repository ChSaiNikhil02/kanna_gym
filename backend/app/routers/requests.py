from fastapi import APIRouter, BackgroundTasks, Depends
from app.dependencies.auth import AuthUser, get_current_user, require_role
from app.schemas.api import CreateMemberRequestByStaff
from app.services import notification_service, request_service

router = APIRouter(prefix="/requests", tags=["Member Requests"])


@router.get("")
def list_requests(user: AuthUser = Depends(get_current_user)):
    data = request_service.list_requests(user.gym_id, user.id, user.role)
    return {"success": True, "data": data}


@router.post("", status_code=201)
def create_request(
    body: CreateMemberRequestByStaff,
    background_tasks: BackgroundTasks,
    user: AuthUser = Depends(require_role("staff")),
):
    data = request_service.create_request(user.gym_id, user.id, body.name, body.phone, body.planName)
    background_tasks.add_task(
        notification_service.trigger_owner_new_request_alert,
        user.full_name, body.name, body.planName,
    )
    return {"success": True, "data": data}


@router.post("/{request_id}/approve")
def approve_request(
    request_id: str,
    background_tasks: BackgroundTasks,
    user: AuthUser = Depends(require_role("admin")),
):
    data = request_service.approve_request(user.gym_id, user.id, request_id)
    background_tasks.add_task(
        notification_service.trigger_staff_request_decision_alert,
        data["name"], "added",
    )
    return {"success": True, "data": data}


@router.post("/{request_id}/reject")
def reject_request(
    request_id: str,
    background_tasks: BackgroundTasks,
    user: AuthUser = Depends(require_role("admin")),
):
    data = request_service.reject_request(user.gym_id, user.id, request_id)
    background_tasks.add_task(
        notification_service.trigger_staff_request_decision_alert,
        data["name"], "rejected",
    )
    return {"success": True, "data": data}
