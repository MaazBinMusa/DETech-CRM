from __future__ import annotations

from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, Field, model_validator, field_validator


class AuthCredentials(BaseModel):
    email: str
    password: str = Field(min_length=6)


class CustomerCodeCreate(BaseModel):
    industry_code: str = Field(min_length=2, max_length=2)
    customer_code: str = Field(min_length=4, max_length=4)


class CustomerCreate(BaseModel):
    customer_name: str = Field(min_length=1, max_length=200)
    contact_name: Optional[str] = Field(default=None, max_length=200)
    industry: Optional[str] = Field(default=None, max_length=100)
    sector: Literal["public", "private", "defense", "others"]
    industry_code: str = Field(min_length=2, max_length=2)
    customer_code: str = Field(min_length=4, max_length=4)
    email: Optional[str] = Field(default=None, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    phone: Optional[str] = Field(default=None, pattern=r"^\+?[0-9()\-\s]{7,25}$")
    notes: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("email", "phone", "contact_name", "industry", "notes", mode="before")
    @classmethod
    def normalize_optional_strings(cls, value):
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value

class CustomerUpdate(CustomerCreate):
    pass


class RfqCreate(BaseModel):
    customer_id: str = Field(min_length=1)
    rfq_description: str = Field(min_length=1, max_length=2000)
    rfq_date: date
    due_date: Optional[date] = None
    status: str = Field(min_length=1, max_length=100)
    po_status: Optional[str] = Field(default=None, max_length=100)
    po_amount: Optional[float] = Field(default=None, ge=0)
    bid_security: Optional[float] = Field(default=None, ge=0)
    remarks: Optional[str] = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def validate_dates(self) -> "RfqCreate":
        if self.due_date and self.due_date < self.rfq_date:
            raise ValueError("Due date cannot be earlier than the RFQ date.")
        return self

    @field_validator("po_status", "remarks", mode="before")
    @classmethod
    def normalize_optional_strings(cls, value):
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value


class QuotationLineItem(BaseModel):
    description: str = Field(min_length=1, max_length=500)
    quantity: float = Field(gt=0)
    unit_price: float = Field(ge=0)


class QuotationVersionCreate(BaseModel):
    valid_until: Optional[date] = None
    items: list[QuotationLineItem] = Field(min_length=1, max_length=100)
    tax_rate: float = Field(default=0, ge=0, le=100)
    terms: Optional[str] = Field(default=None, max_length=5000)
    remarks: Optional[str] = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def validate_validity(self) -> "QuotationVersionCreate":
        if self.valid_until and self.valid_until < date.today():
            raise ValueError("Valid until cannot be earlier than today.")
        return self

    @field_validator("terms", "remarks", mode="before")
    @classmethod
    def normalize_optional_strings(cls, value):
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value
