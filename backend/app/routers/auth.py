from fastapi import APIRouter, Depends, Request
from app.dependencies.auth import AuthUser, get_current_user
from app.schemas.api import AdminLoginRequest, LogoutRequest, RefreshTokenRequest, StaffLoginRequest
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/admin/login")
def admin_login(body: AdminLoginRequest, request: Request):
    data = auth_service.login_user(
        identifier=body.identifier,
        secret=body.password,
        expected_role="admin",
        device_info=request.headers.get("user-agent"),
    )
    return {"success": True, "data": data}


@router.post("/staff/login")
def staff_login(body: StaffLoginRequest, request: Request):
    data = auth_service.login_user(
        identifier=body.phone,
        secret=body.pin,
        expected_role="staff",
        device_info=request.headers.get("user-agent"),
    )
    return {"success": True, "data": data}


@router.post("/refresh")
def refresh_tokens(body: RefreshTokenRequest, request: Request):
    data = auth_service.rotate_refresh_token(
        refresh_token=body.refreshToken,
        device_info=request.headers.get("user-agent"),
    )
    return {"success": True, "data": data}


@router.post("/logout")
def logout(body: LogoutRequest):
    auth_service.revoke_refresh_token(body.refreshToken)
    return {"success": True, "data": {"loggedOut": True}}


@router.get("/me")
def me(user: AuthUser = Depends(get_current_user)):
    return {"success": True, "data": auth_service.get_profile(user)}
