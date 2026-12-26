from contextlib import contextmanager
from typing import Iterator
import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool
from app.core.config import settings


def _build_conninfo() -> str:
    if settings.DATABASE_URL:
        url = settings.DATABASE_URL.strip()
        if settings.DB_SSL and "sslmode=" not in url:
            sep = "&" if "?" in url else "?"
            url = f"{url}{sep}sslmode=require"
        return url
    # Keyword/value conninfo safely preserves spaces in DB names like "Kanna Gym"
    escaped_name = settings.DB_NAME.replace("\\", "\\\\").replace("'", "\\'")
    escaped_pw = settings.DB_PASSWORD.replace("\\", "\\\\").replace("'", "\\'")
    sslmode = "require" if settings.DB_SSL else "prefer"
    return (
        f"host='{settings.DB_HOST}' "
        f"port={settings.DB_PORT} "
        f"dbname='{escaped_name}' "
        f"user='{settings.DB_USER}' "
        f"password='{escaped_pw}' "
        f"sslmode={sslmode} "
        f"connect_timeout=8"
    )


pool = ConnectionPool(
    conninfo=_build_conninfo(),
    min_size=settings.DB_POOL_MIN,
    max_size=settings.DB_POOL_MAX,
    open=False,
    kwargs={"row_factory": dict_row},
)


def open_pool() -> None:
    if pool.closed:
        pool.open(wait=False)


def close_pool() -> None:
    if not pool.closed:
        pool.close()


@contextmanager
def get_conn() -> Iterator[psycopg.Connection]:
    with pool.connection() as conn:
        yield conn


@contextmanager
def get_tx() -> Iterator[psycopg.Connection]:
    with pool.connection() as conn:
        with conn.transaction():
            yield conn


def test_db_connection() -> str:
    with psycopg.connect(_build_conninfo(), row_factory=dict_row) as conn:
        row = conn.execute("SELECT current_database() AS db, version() AS ver").fetchone()
        return f'Connected to "{row["db"]}" ({row["ver"].split(",")[0]})'
