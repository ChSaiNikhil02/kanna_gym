from dataclasses import dataclass
from typing import Callable
import jwt
from fastapi import Depends, HTTPException, Request, status
from app.core.database import get_conn
from app.core.security import decode_access_token


@dataclass
class AuthUser:
    id: str
    gym_id: str
    role: str
    full_name: str
    phone: str
    staff_role_label: str


def get_current_user(request: Request) -> AuthUser:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing access token")

    token = auth_header[7:].strip()
    try:
        payload = decode_access_token(token)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Access token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid access token")

    with get_conn() as conn:
        row = conn.execute(
            """
            SELECT id, gym_id, role, full_name, phone, staff_role_label, can_use_app
            FROM users
            WHERE id = %s AND gym_id = %s
            LIMIT 1
            """,
            (payload["sub"], payload["gym_id"]),
        ).fetchone()

    if not row:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account not found")

    if not row["can_use_app"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="App access has been turned off by the gym owner",
        )

    return AuthUser(
        id=str(row["id"]),
        gym_id=str(row["gym_id"]),
        role=str(row["role"]),
        full_name=str(row["full_name"]),
        phone=str(row["phone"]),
        staff_role_label=str(row["staff_role_label"]),
    )


def require_role(*allowed_roles: str) -> Callable[[AuthUser], AuthUser]:
    def _checker(user: AuthUser = Depends(get_current_user)) -> AuthUser:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the gym owner can access this section",
            )
        return user

    return _checker
