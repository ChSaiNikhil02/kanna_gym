from fastapi import APIRouter, BackgroundTasks, Depends, Query
from app.dependencies.auth import AuthUser, get_current_user, require_role
from app.schemas.api import CreateMemberRequest, RecordPaymentRequest, StaffCollectPaymentRequest
from app.services import member_service, notification_service

router = APIRouter(prefix="/members", tags=["Members"])


@router.get("")
def list_members(
    status: str = Query("all"),
    search: str = Query(""),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: AuthUser = Depends(get_current_user),
):
    data = member_service.list_members(user.gym_id, user.role, status, search, limit, offset)
    return {"success": True, "data": data}


@router.get("/{member_id}")
def get_member(member_id: str, user: AuthUser = Depends(get_current_user)):
    data = member_service.get_member_detail(user.gym_id, member_id, user.role)
    return {"success": True, "data": data}


@router.post("", status_code=201)
def create_member(
    body: CreateMemberRequest,
    background_tasks: BackgroundTasks,
    user: AuthUser = Depends(require_role("admin")),
):
    data = member_service.create_member(
        gym_id=user.gym_id,
        admin_id=user.id,
        name=body.name,
        phone=body.phone,
        plan_name=body.planName,
        paid_now=body.paidNow,
        payment_method=body.paymentMethod,
    )
    background_tasks.add_task(
        notification_service.trigger_welcome_whatsapp,
        data["name"], data["phone"], data["plan"], data["paidTill"],
    )
    return {"success": True, "data": data}


@router.post("/{member_id}/payments", status_code=201)
def take_payment(
    member_id: str,
    body: RecordPaymentRequest,
    background_tasks: BackgroundTasks,
    user: AuthUser = Depends(require_role("admin")),
):
    data = member_service.record_payment(
        gym_id=user.gym_id,
        admin_id=user.id,
        member_id=member_id,
        mode=body.mode,
        custom_amount=body.amount,
        months=body.months,
        payment_method=body.paymentMethod,
    )
    background_tasks.add_task(
        notification_service.trigger_payment_receipt_whatsapp,
        data["name"], data["phone"], data["amount"], data["paidTill"],
    )
    return {"success": True, "data": data}


@router.post("/{member_id}/staff-collect", status_code=201)
def staff_collect(
    member_id: str,
    body: StaffCollectPaymentRequest,
    background_tasks: BackgroundTasks,
    user: AuthUser = Depends(require_role("staff")),
):
    data = member_service.record_staff_collection(
        gym_id=user.gym_id,
        staff_id=user.id,
        staff_name=user.full_name,
        member_id=member_id,
        pin=body.pin,
        mode=body.mode,
        custom_amount=body.amount,
        payment_method=body.paymentMethod,
    )
    background_tasks.add_task(
        notification_service.trigger_owner_staff_collection_alert,
        user.full_name, data["name"], data["amount"],
    )
    return {"success": True, "data": data}


@router.patch("/{member_id}/toggle-stopped")
def toggle_stopped(member_id: str, user: AuthUser = Depends(require_role("admin"))):
    data = member_service.toggle_member_stopped(user.gym_id, user.id, member_id)
    return {"success": True, "data": data}
