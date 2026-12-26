from datetime import datetime, timezone
import jwt
from fastapi import HTTPException, status
from app.core.database import get_conn, get_tx
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_refresh_token,
    hash_token,
    verify_secret,
)
from app.dependencies.auth import AuthUser
from app.utils.formatting import sanitize_phone


def _issue_token_pair(conn, user_row: dict, device_info: str | None = None) -> dict:
    user_id = str(user_row["id"])
    gym_id = str(user_row["gym_id"])
    role = str(user_row["role"])

    access_token = create_access_token(user_id, gym_id, role)
    refresh_token, expires_at = create_refresh_token(user_id, gym_id, role)

    conn.execute(
        """
        INSERT INTO refresh_tokens (user_id, token_hash, device_info, expires_at)
        VALUES (%s, %s, %s, %s)
        """,
        (user_id, hash_token(refresh_token), device_info, expires_at),
    )

    return {
        "accessToken": access_token,
        "refreshToken": refresh_token,
        "user": {
            "id": user_id,
            "gymId": gym_id,
            "gymName": user_row["gym_name"],
            "fullName": user_row["full_name"],
            "phone": user_row["phone"],
            "role": role,
            "staffRoleLabel": user_row["staff_role_label"],
        },
    }


def login_user(identifier: str, secret: str, expected_role: str, device_info: str | None = None) -> dict:
    clean_id = identifier.strip()
    is_email = "@" in clean_id
    lookup = clean_id.lower() if is_email else sanitize_phone(clean_id)

    where_field = "LOWER(u.email) = %s" if is_email else "u.phone = %s"

    with get_tx() as conn:
        user = conn.execute(
            f"""
            SELECT u.id, u.gym_id, u.full_name, u.phone, u.email, u.password_hash,
                   u.role, u.staff_role_label, u.can_use_app, g.name AS gym_name
            FROM users u
            JOIN gyms g ON g.id = u.gym_id
            WHERE u.role = %s AND {where_field}
            LIMIT 1
            """,
            (expected_role, lookup),
        ).fetchone()

        if not user:
            msg = (
                "Invalid owner phone/email or password"
                if expected_role == "admin"
                else "Staff phone number not found"
            )
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=msg)

        if not user["can_use_app"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your app access is turned off. Please contact the gym owner.",
            )

        if not verify_secret(secret, user["password_hash"]):
            msg = "Incorrect password" if expected_role == "admin" else "Incorrect 4-digit PIN"
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=msg)

        conn.execute("UPDATE users SET last_login_at = NOW() WHERE id = %s", (user["id"],))
        return _issue_token_pair(conn, user, device_info)


def rotate_refresh_token(refresh_token: str, device_info: str | None = None) -> dict:
    try:
        payload = decode_refresh_token(refresh_token)
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired refresh token")

    token_hash = hash_token(refresh_token)

    with get_tx() as conn:
        row = conn.execute(
            """
            SELECT rt.id AS token_id, rt.revoked_at, rt.expires_at,
                   u.id, u.gym_id, u.full_name, u.phone, u.role, u.staff_role_label, u.can_use_app,
                   g.name AS gym_name
            FROM refresh_tokens rt
            JOIN users u ON u.id = rt.user_id
            JOIN gyms g ON g.id = u.gym_id
            WHERE rt.token_hash = %s AND rt.user_id = %s
            FOR UPDATE
            """,
            (token_hash, payload["sub"]),
        ).fetchone()

        if not row or row["revoked_at"] is not None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token revoked")

        if row["expires_at"] < datetime.now(timezone.utc):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token expired")

        if not row["can_use_app"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your app access has been turned off by the gym owner.",
            )

        # Rotate: revoke old token & issue fresh access + refresh pair
        conn.execute("UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = %s", (row["token_id"],))
        return _issue_token_pair(conn, row, device_info)


def revoke_refresh_token(refresh_token: str | None) -> None:
    if not refresh_token:
        return
    with get_tx() as conn:
        conn.execute(
            "UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = %s AND revoked_at IS NULL",
            (hash_token(refresh_token),),
        )


def get_profile(user: AuthUser) -> dict:
    with get_conn() as conn:
        gym = conn.execute("SELECT name FROM gyms WHERE id = %s LIMIT 1", (user.gym_id,)).fetchone()
    return {
        "id": user.id,
        "gymId": user.gym_id,
        "gymName": gym["name"] if gym else "VAISHNAVI KANNA GYM",
        "fullName": user.full_name,
        "phone": user.phone,
        "role": user.role,
        "staffRoleLabel": user.staff_role_label,
    }
