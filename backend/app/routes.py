from __future__ import annotations

import re
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, status

from app.dependencies import get_current_user, get_database_client
from app.models import AuthCredentials, CustomerCodeCreate, CustomerCreate, CustomerUpdate, QuotationCreate
from app.supabase_client import get_supabase_client

router = APIRouter(prefix="/api")


def response_data(response: Any) -> Any:
    return getattr(response, "data", None) if response is not None else None


def auth_response_data(response: Any) -> Dict[str, Any]:
    if response is None:
        return {"user": None, "session": None}

    user = getattr(response, "user", None)
    session = getattr(response, "session", None)
    if user is None and session is None:
        data = response_data(response)
        if isinstance(data, dict):
            user = data.get("user")
            session = data.get("session")

    return {
        "user": user.model_dump(mode="json") if hasattr(user, "model_dump") else user,
        "session": session.model_dump(mode="json") if hasattr(session, "model_dump") else session,
    }


@router.post("/auth/signup")
def signup(credentials: AuthCredentials) -> Dict[str, Any]:
    try:
        result = get_supabase_client().auth.sign_up(
            {"email": credentials.email, "password": credentials.password}
        )
        return auth_response_data(result)
    except Exception as error:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error)) from error


@router.post("/auth/login")
def login(credentials: AuthCredentials) -> Dict[str, Any]:
    try:
        result = get_supabase_client().auth.sign_in_with_password(
            {"email": credentials.email, "password": credentials.password}
        )
    except Exception as error:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(error)) from error

    return auth_response_data(result)


@router.post("/auth/logout")
def logout(_: Any = Depends(get_current_user)) -> Dict[str, str]:
    return {"message": "Signed out locally."}


@router.get("/customer-codes")
def list_customer_codes(
    _: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> List[Dict[str, Any]]:
    try:
        result = client.table("customer_codes").select("*").order("created_at", desc=True).execute()
        return response_data(result) or []
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to read customer codes from Supabase: {error}") from error


@router.post("/customer-codes", status_code=status.HTTP_201_CREATED)
def create_customer_code(
    payload: CustomerCodeCreate,
    _: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> Dict[str, Any]:
    industry_code = payload.industry_code.strip().upper()
    customer_code = payload.customer_code.strip()
    if not re.fullmatch(r"[A-Z]{2}", industry_code):
        raise HTTPException(status_code=422, detail="Industry code must be exactly 2 letters.")
    if not re.fullmatch(r"\d{4}", customer_code):
        raise HTTPException(status_code=422, detail="Customer code must be exactly 4 digits.")

    combined = industry_code + customer_code
    try:
        existing = client.table("customer_codes").select("*").eq("combined", combined).maybe_single().execute()
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to check customer codes in Supabase: {error}") from error
    if response_data(existing):
        raise HTTPException(status_code=409, detail="This customer code already exists.")

    try:
        result = client.table("customer_codes").insert(
            {"industry_code": industry_code, "customer_code": customer_code, "combined": combined}
        ).execute()
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to create customer code in Supabase: {error}") from error
    rows = response_data(result) or []
    return rows[0] if rows else {"combined": combined}


@router.get("/customers")
def list_customers(
    _: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> List[Dict[str, Any]]:
    try:
        result = client.table("customers").select("*").order("created_at", desc=True).execute()
        return response_data(result) or []
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to read customers from Supabase: {error}") from error


@router.post("/customers", status_code=status.HTTP_201_CREATED)
def create_customer(
    payload: CustomerCreate,
    user: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> Dict[str, Any]:
    industry_code = payload.industry_code.strip().upper()
    customer_index = payload.customer_code.strip()
    if not re.fullmatch(r"[A-Z]{2}", industry_code):
        raise HTTPException(status_code=422, detail="Industry code must be exactly 2 letters.")
    if not re.fullmatch(r"\d{4}", customer_index):
        raise HTTPException(status_code=422, detail="Customer code must be exactly 4 digits.")

    combined = industry_code + customer_index
    code_created = False
    try:
        existing = client.table("customer_codes").select("combined").eq("combined", combined).maybe_single().execute()
        if response_data(existing):
            raise HTTPException(status_code=409, detail=f"Customer code {combined} already exists.")

        code_result = client.table("customer_codes").insert(
            {"industry_code": industry_code, "customer_code": customer_index, "combined": combined}
        ).execute()
        code_created = True

        body = payload.model_dump(exclude={"industry_code"})
        body["customer_code"] = combined
        body["created_by"] = getattr(user, "id", None)
        result = client.table("customers").insert(body).execute()
        rows = response_data(result) or []
        return rows[0] if rows else body
    except HTTPException:
        raise
    except Exception as error:
        if code_created:
            client.table("customer_codes").delete().eq("combined", combined).execute()
        raise HTTPException(status_code=502, detail=f"Unable to create customer and code in Supabase: {error}") from error


@router.put("/customers/{customer_id}")
def update_customer(
    customer_id: str,
    payload: CustomerUpdate,
    user: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> Dict[str, Any]:
    industry_code = payload.industry_code.strip().upper()
    customer_index = payload.customer_code.strip()
    if not re.fullmatch(r"[A-Z]{2}", industry_code) or not re.fullmatch(r"\d{4}", customer_index):
        raise HTTPException(status_code=422, detail="Customer code must contain 2 letters followed by 4 digits.")

    new_code = industry_code + customer_index
    try:
        current_result = client.table("customers").select("customer_code").eq("id", customer_id).maybe_single().execute()
        current = response_data(current_result)
        if not current:
            raise HTTPException(status_code=404, detail="Customer not found.")
        old_code = current.get("customer_code")

        if old_code != new_code:
            existing = client.table("customer_codes").select("combined").eq("combined", new_code).maybe_single().execute()
            if response_data(existing):
                raise HTTPException(status_code=409, detail=f"Customer code {new_code} already exists.")
            client.table("customer_codes").update(
                {"industry_code": industry_code, "customer_code": customer_index, "combined": new_code}
            ).eq("combined", old_code).execute()

        body = payload.model_dump(exclude={"industry_code"})
        body["customer_code"] = new_code
        result = client.table("customers").update(body).eq("id", customer_id).execute()
        rows = response_data(result) or []
        return rows[0] if rows else body
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to update customer in Supabase: {error}") from error


@router.delete("/customers/{customer_id}")
def delete_customer(
    customer_id: str,
    _: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> Dict[str, str]:
    try:
        current_result = client.table("customers").select("customer_code").eq("id", customer_id).maybe_single().execute()
        current = response_data(current_result)
        if not current:
            raise HTTPException(status_code=404, detail="Customer not found.")
        client.table("customers").delete().eq("id", customer_id).execute()
        client.table("customer_codes").delete().eq("combined", current.get("customer_code")).execute()
        return {"message": "Customer deleted successfully."}
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to delete customer in Supabase: {error}") from error


@router.get("/quotations")
def list_quotations(
    _: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> List[Dict[str, Any]]:
    try:
        result = client.table("quotations").select("*").order("rfq_date", desc=True).execute()
        return response_data(result) or []
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to read quotations from Supabase: {error}") from error


@router.post("/quotations", status_code=status.HTTP_201_CREATED)
def create_quotation(
    payload: QuotationCreate,
    user: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> Dict[str, Any]:
    try:
        customer = client.table("customers").select("customer_name").eq("customer_name", payload.customer_name).maybe_single().execute()
        if not response_data(customer):
            raise HTTPException(status_code=422, detail="Please select an existing customer.")

        body = payload.model_dump(mode="json")
        body["created_by"] = getattr(user, "id", None)
        result = client.table("quotations").insert(body).execute()
        rows = response_data(result) or []
        return rows[0] if rows else body
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to create quotation in Supabase: {error}") from error


@router.put("/quotations/{quotation_id}")
def update_quotation(
    quotation_id: str,
    payload: QuotationCreate,
    _: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> Dict[str, Any]:
    try:
        customer = client.table("customers").select("customer_name").eq("customer_name", payload.customer_name).maybe_single().execute()
        if not response_data(customer):
            raise HTTPException(status_code=422, detail="Please select an existing customer.")

        current = client.table("quotations").select("id").eq("id", quotation_id).maybe_single().execute()
        if not response_data(current):
            raise HTTPException(status_code=404, detail="Quotation not found.")

        body = payload.model_dump(mode="json")
        result = client.table("quotations").update(body).eq("id", quotation_id).execute()
        rows = response_data(result) or []
        return rows[0] if rows else body
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to update quotation in Supabase: {error}") from error
