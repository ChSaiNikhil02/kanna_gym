from typing import Optional
from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from app.dependencies.auth import AuthUser, require_role
from app.schemas.api import CreateExpenseRequest
from app.services import account_service

router = APIRouter(prefix="/accounts", tags=["Accounts (Admin Only)"])


@router.get("/monthly")
def monthly_accounts(month: Optional[str] = Query(None), user: AuthUser = Depends(require_role("admin"))):
    return {"success": True, "data": account_service.get_monthly_accounts(user.gym_id, month)}


@router.get("/daily")
def day_ledger(date: Optional[str] = Query(None), user: AuthUser = Depends(require_role("admin"))):
    return {"success": True, "data": account_service.get_day_ledger(user.gym_id, date)}


@router.post("/expenses", status_code=201)
def add_expense(body: CreateExpenseRequest, user: AuthUser = Depends(require_role("admin"))):
    data = account_service.add_expense(
        gym_id=user.gym_id,
        admin_id=user.id,
        title=body.title,
        amount=body.amount,
        category_slug=body.categorySlug,
        spent_on=body.spentOn,
    )
    return {"success": True, "data": data}


@router.get("/export")
def export_csv(month: Optional[str] = Query(None), user: AuthUser = Depends(require_role("admin"))):
    filename, csv_content = account_service.export_monthly_csv(user.gym_id, month)
    return Response(
        content=csv_content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
