from fastapi import APIRouter, Depends
from app.dependencies.auth import AuthUser, require_role
from app.services import dashboard_service

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/admin")
def admin_dashboard(user: AuthUser = Depends(require_role("admin"))):
    return {"success": True, "data": dashboard_service.get_admin_dashboard(user.gym_id)}


@router.get("/staff")
def staff_home(user: AuthUser = Depends(require_role("staff"))):
    return {"success": True, "data": dashboard_service.get_staff_home(user.gym_id, user.id)}
