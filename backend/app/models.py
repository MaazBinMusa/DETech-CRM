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


class QuotationCreate(BaseModel):
    customer_name: str = Field(min_length=1, max_length=200)
    rfq_description: str = Field(min_length=1, max_length=2000)
    rfq_date: date
    due_date: Optional[date] = None
    status: Literal["Quotation Submitted", "Submitted", "In progress", "No availability, not Quoted", "Won", "Lost"]
    po_status: Optional[str] = Field(default=None, max_length=100)
    po_amount: Optional[float] = Field(default=None, ge=0)
    bid_security: Optional[float] = Field(default=None, ge=0)
    remarks: Optional[str] = Field(default=None, max_length=2000)

    @model_validator(mode="after")
    def validate_dates(self) -> "QuotationCreate":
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
