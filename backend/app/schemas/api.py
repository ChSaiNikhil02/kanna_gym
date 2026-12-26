from typing import Literal, Optional
from pydantic import BaseModel, Field

PlanName = Literal["1 Month", "3 Months", "6 Months", "1 Year"]
PaymentMethod = Literal["cash", "upi", "card", "bank"]
ExpenseCategorySlug = Literal["cleaning", "water", "electricity", "equipment", "salary", "rent", "other"]


class AdminLoginRequest(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=180)
    password: str = Field(..., min_length=4, max_length=128)


class StaffLoginRequest(BaseModel):
    phone: str = Field(..., min_length=10, max_length=15)
    pin: str = Field(..., pattern=r"^\d{4}$")


class RefreshTokenRequest(BaseModel):
    refreshToken: str = Field(..., min_length=10)


class LogoutRequest(BaseModel):
    refreshToken: Optional[str] = None


class CreateMemberRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    phone: str = Field(..., min_length=10, max_length=15)
    planName: PlanName
    paidNow: bool = True
    paymentMethod: PaymentMethod = "cash"


class RecordPaymentRequest(BaseModel):
    mode: Literal["full", "one_month", "advance", "custom"] = "full"
    amount: Optional[float] = Field(None, gt=0)
    months: int = Field(1, ge=1, le=24)
    paymentMethod: PaymentMethod = "cash"


class StaffCollectPaymentRequest(BaseModel):
    mode: Literal["full", "one_month", "custom"] = "full"
    amount: Optional[float] = Field(None, gt=0)
    paymentMethod: PaymentMethod = "cash"
    pin: str = Field(..., pattern=r"^\d{4}$")


class CreateExpenseRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=150)
    amount: float = Field(..., gt=0)
    categorySlug: ExpenseCategorySlug = "other"
    spentOn: Optional[str] = Field(None, pattern=r"^\d{4}-\d{2}-\d{2}$")


class CreateMemberRequestByStaff(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    phone: str = Field(..., min_length=10, max_length=15)
    planName: PlanName


class CreateStaffRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    role: str = Field("Trainer", min_length=2, max_length=60)
    phone: str = Field(..., min_length=10, max_length=15)
    pin: str = Field("1234", pattern=r"^\d{4}$")
