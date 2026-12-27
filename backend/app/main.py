import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from psycopg.errors import InvalidTextRepresentation, UniqueViolation
from app.core.config import settings
from app.core.database import close_pool, get_conn, open_pool, test_db_connection
from app.routers import accounts, app_version, auth, dashboard, jobs, members, requests, staff

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("kanna_gym")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    open_pool()
    try:
        info = test_db_connection()
        logger.info("[DB] %s", info)
    except Exception as exc:
        logger.warning(
            '[DB Warning] Could not connect to "%s" yet: %s — update DB_PASSWORD in backend/.env and run: python -m app.db.migrate && python -m app.db.seed',
            settings.DB_NAME,
            exc,
        )
    yield
    close_pool()


app = FastAPI(
    title="Vaishnavi Kanna Gym API",
    description="FastAPI backend for Gym Owner & Staff mobile apps with PostgreSQL 18, JWT (access + refresh), and background notification triggers.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": False, "message": str(exc.detail)},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    first = exc.errors()[0] if exc.errors() else {}
    return JSONResponse(
        status_code=400,
        content={"success": False, "message": first.get("msg", "Invalid input"), "details": exc.errors()},
    )


@app.exception_handler(UniqueViolation)
async def unique_violation_handler(_request: Request, _exc: UniqueViolation):
    return JSONResponse(
        status_code=409,
        content={"success": False, "message": "A record with this phone number already exists"},
    )


@app.exception_handler(InvalidTextRepresentation)
async def invalid_uuid_handler(_request: Request, _exc: InvalidTextRepresentation):
    return JSONResponse(
        status_code=400,
        content={"success": False, "message": "Invalid ID format"},
    )


@app.api_route("/api/health", methods=["GET", "HEAD"], tags=["Health"])
def health():
    with get_conn() as conn:
        conn.execute("SELECT 1")
    return {"success": True, "status": "ok", "stack": "FastAPI + PostgreSQL", "database": "connected"}


@app.api_route("/api/ping", methods=["GET", "HEAD"], tags=["Health"])
def ping():
    # Tiny 2-byte keep-alive endpoint for cron-job.org / UptimeRobot (never hits "output too large")
    return "ok"


app.include_router(auth.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(members.router, prefix="/api")
app.include_router(accounts.router, prefix="/api")
app.include_router(requests.router, prefix="/api")
app.include_router(staff.router, prefix="/api")
app.include_router(jobs.router, prefix="/api")
app.include_router(app_version.router, prefix="/api")
