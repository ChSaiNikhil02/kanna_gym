from pathlib import Path
import psycopg
from app.core.config import settings
from app.core.database import _build_conninfo


def migrate() -> None:
    print(f'[Migrate] Connecting to PostgreSQL {settings.DB_HOST}:{settings.DB_PORT} / "{settings.DB_NAME}"...')
    schema_path = Path(__file__).parent / "schema.sql"
    sql = schema_path.read_text(encoding="utf-8")

    try:
        with psycopg.connect(_build_conninfo(), autocommit=True) as conn:
            conn.execute(sql)
        print("[Migrate] Success! All tables, GIN/composite/covering indexes, O(1) triggers, refresh_tokens & view ready.")
    except psycopg.OperationalError as exc:
        msg = str(exc)
        if "password authentication failed" in msg.lower():
            print("[Migrate] Password authentication failed. Update DB_PASSWORD in backend/.env and retry.")
        elif "does not exist" in msg.lower():
            print(f'[Migrate] Database "{settings.DB_NAME}" not found. Check exact spelling/case in pgAdmin.')
        else:
            print(f"[Migrate] Failed: {msg}")
        raise SystemExit(1)


if __name__ == "__main__":
    migrate()
