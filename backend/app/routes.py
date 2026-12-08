from __future__ import annotations

import re
from datetime import date
from typing import Any, Callable, Dict, List
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status

from app.dependencies import get_current_user, get_database_client
from app.models import (
    AuthCredentials,
    CustomerCodeCreate,
    CustomerCreate,
    CustomerUpdate,
    QuotationVersionCreate,
    RfqCreate,
)
from app.supabase_client import get_supabase_client

router = APIRouter(prefix="/api")


def response_data(response: Any) -> Any:
    return getattr(response, "data", None) if response is not None else None


def delete_customer_code_if_unused(client: Any, customer_code: str | None) -> None:
    if not customer_code:
        return

    references = client.table("customers").select("id").eq("customer_code", customer_code).limit(1).execute()
    if not response_data(references):
        client.table("customer_codes").delete().eq("combined", customer_code).execute()


def fetch_all_rows(query_factory: Callable[[], Any]) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    offset = 0
    page_size = 1000
    while True:
        page = response_data(query_factory().range(offset, offset + page_size - 1).execute()) or []
        rows.extend(page)
        if len(page) < page_size:
            return rows
        offset += page_size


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
    code_created = False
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
            client.table("customer_codes").insert(
                {"industry_code": industry_code, "customer_code": customer_index, "combined": new_code}
            ).execute()
            code_created = True

        body = payload.model_dump(exclude={"industry_code"})
        body["customer_code"] = new_code
        try:
            result = client.table("customers").update(body).eq("id", customer_id).execute()
        except Exception:
            if code_created:
                client.table("customer_codes").delete().eq("combined", new_code).execute()
            raise

        if code_created:
            delete_customer_code_if_unused(client, old_code)

        rows = response_data(result) or []
        return rows[0] if rows else body
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to update customer in Supabase: {error}") from error


def customer_deletion_counts(client: Any, customer_id: str) -> Dict[str, int]:
    rfqs = fetch_all_rows(lambda: client.table("rfqs").select("id").eq("customer_id", customer_id))
    rfq_ids = [rfq["id"] for rfq in rfqs]
    if not rfq_ids:
        return {"rfq_count": 0, "quotation_count": 0}

    quotations = fetch_all_rows(
        lambda: client.table("quotation_versions").select("id").in_("rfq_id", rfq_ids)
    )
    return {
        "rfq_count": len(rfq_ids),
        "quotation_count": len(quotations),
    }


@router.get("/customers/{customer_id}/deletion-impact")
def get_customer_deletion_impact(
    customer_id: str,
    _: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> Dict[str, int]:
    try:
        current = client.table("customers").select("id").eq("id", customer_id).maybe_single().execute()
        if not response_data(current):
            raise HTTPException(status_code=404, detail="Customer not found.")
        return customer_deletion_counts(client, customer_id)
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to check customer deletion impact: {error}") from error


@router.delete("/customers/{customer_id}")
def delete_customer(
    customer_id: str,
    _: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> Dict[str, Any]:
    try:
        current_result = client.table("customers").select("customer_code").eq("id", customer_id).maybe_single().execute()
        current = response_data(current_result)
        if not current:
            raise HTTPException(status_code=404, detail="Customer not found.")
        counts = customer_deletion_counts(client, customer_id)
        client.table("customers").delete().eq("id", customer_id).execute()
        delete_customer_code_if_unused(client, current.get("customer_code"))
        return {"message": "Customer and related records deleted successfully.", **counts}
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to delete customer from Supabase: {error}") from error


def quotation_summaries_by_rfq(client: Any) -> Dict[str, List[Dict[str, Any]]]:
    versions = fetch_all_rows(
        lambda: client.table("quotation_versions")
        .select("id,rfq_id,version_number,quote_number,quote_date,valid_until,created_at")
        .order("version_number", desc=True)
    )
    summaries: Dict[str, List[Dict[str, Any]]] = {}
    for version in versions:
        summaries.setdefault(version["rfq_id"], []).append(version)
    return summaries


@router.get("/rfqs")
@router.get("/quotations", include_in_schema=False)
def list_rfqs(
    _: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> List[Dict[str, Any]]:
    try:
        rfqs = fetch_all_rows(lambda: client.table("rfqs").select("*").order("rfq_date", desc=True))
        summaries = quotation_summaries_by_rfq(client)
        customers = fetch_all_rows(lambda: client.table("customers").select("id,customer_name"))
        customer_names = {
            customer["id"]: customer["customer_name"]
            for customer in customers
        }
        return [
            {
                **rfq,
                "customer_name": customer_names.get(rfq["customer_id"], rfq["customer_name"]),
                "quotation_versions": summaries.get(rfq["id"], []),
                "quotation_count": len(summaries.get(rfq["id"], [])),
            }
            for rfq in rfqs
        ]
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to read RFQs from Supabase: {error}") from error


@router.post("/rfqs", status_code=status.HTTP_201_CREATED)
@router.post("/quotations", status_code=status.HTTP_201_CREATED, include_in_schema=False)
def create_rfq(
    payload: RfqCreate,
    user: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> Dict[str, Any]:
    try:
        customer_result = client.table("customers").select("id,customer_name").eq("id", payload.customer_id).maybe_single().execute()
        customer = response_data(customer_result)
        if not customer:
            raise HTTPException(status_code=422, detail="Please select an existing customer.")

        body = payload.model_dump(mode="json")
        body["customer_name"] = customer["customer_name"]
        body["created_by"] = getattr(user, "id", None)
        result = client.table("rfqs").insert(body).execute()
        rows = response_data(result) or []
        return rows[0] if rows else body
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to create RFQ in Supabase: {error}") from error


@router.put("/rfqs/{rfq_id}")
@router.put("/quotations/{rfq_id}", include_in_schema=False)
def update_rfq(
    rfq_id: str,
    payload: RfqCreate,
    _: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> Dict[str, Any]:
    try:
        current = client.table("rfqs").select("id").eq("id", rfq_id).maybe_single().execute()
        if not response_data(current):
            raise HTTPException(status_code=404, detail="RFQ not found.")

        customer_result = client.table("customers").select("id,customer_name").eq("id", payload.customer_id).maybe_single().execute()
        customer = response_data(customer_result)
        if not customer:
            raise HTTPException(status_code=422, detail="Please select an existing customer.")

        body = payload.model_dump(mode="json")
        body["customer_name"] = customer["customer_name"]
        result = client.table("rfqs").update(body).eq("id", rfq_id).execute()
        rows = response_data(result) or []
        return rows[0] if rows else body
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to update RFQ in Supabase: {error}") from error


@router.delete("/rfqs/{rfq_id}")
def delete_rfq(
    rfq_id: str,
    _: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> Dict[str, Any]:
    try:
        current = client.table("rfqs").select("id").eq("id", rfq_id).maybe_single().execute()
        if not response_data(current):
            raise HTTPException(status_code=404, detail="RFQ not found.")
        quotation_count = len(
            fetch_all_rows(lambda: client.table("quotation_versions").select("id").eq("rfq_id", rfq_id))
        )
        client.table("rfqs").delete().eq("id", rfq_id).execute()
        return {
            "message": "RFQ and related quotations deleted successfully.",
            "quotation_count": quotation_count,
        }
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to delete RFQ from Supabase: {error}") from error


def quotation_version_with_context(client: Any, version: Dict[str, Any]) -> Dict[str, Any]:
    rfq_result = client.table("rfqs").select("*").eq("id", version["rfq_id"]).maybe_single().execute()
    rfq = response_data(rfq_result)
    if not rfq:
        raise HTTPException(status_code=404, detail="The RFQ for this quotation no longer exists.")
    customer_result = client.table("customers").select("*").eq("id", rfq["customer_id"]).maybe_single().execute()
    customer = response_data(customer_result)
    if customer:
        rfq["customer_name"] = customer["customer_name"]
    return {**version, "rfq": rfq, "customer": customer}


def quotation_versions_with_context(client: Any, versions: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    rfqs = fetch_all_rows(lambda: client.table("rfqs").select("*"))
    customers = fetch_all_rows(lambda: client.table("customers").select("*"))
    rfqs_by_id = {rfq["id"]: rfq for rfq in rfqs}
    customers_by_id = {customer["id"]: customer for customer in customers}
    results = []
    for version in versions:
        rfq = rfqs_by_id.get(version["rfq_id"])
        if not rfq:
            raise HTTPException(status_code=404, detail="The RFQ for a quotation no longer exists.")
        customer = customers_by_id.get(rfq["customer_id"])
        if customer:
            rfq["customer_name"] = customer["customer_name"]
        results.append({**version, "rfq": rfq, "customer": customer})
    return results


def insert_quotation_version(
    rfq_id: str,
    payload: QuotationVersionCreate,
    user: Any,
    client: Any,
    supersedes_id: str | None = None,
) -> Dict[str, Any]:
    rfq_result = client.table("rfqs").select("id").eq("id", rfq_id).maybe_single().execute()
    if not response_data(rfq_result):
        raise HTTPException(status_code=404, detail="RFQ not found.")

    body = payload.model_dump(mode="json")
    body.update(
        {
            "rfq_id": rfq_id,
            "quote_number": f"QT-{date.today().year}-{uuid4().hex[:12].upper()}",
            "quote_date": date.today().isoformat(),
            "created_by": getattr(user, "id", None),
        }
    )
    if supersedes_id:
        body["supersedes_id"] = supersedes_id
    result = client.table("quotation_versions").insert(body).execute()
    rows = response_data(result) or []
    if not rows:
        raise HTTPException(status_code=502, detail="Supabase did not return the saved quotation version.")
    return quotation_version_with_context(client, rows[0])


@router.get("/quotation-versions")
def list_quotation_versions(
    _: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> List[Dict[str, Any]]:
    try:
        versions = fetch_all_rows(
            lambda: client.table("quotation_versions").select("*").order("created_at", desc=True)
        )
        return quotation_versions_with_context(client, versions)
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to read quotation versions from Supabase: {error}") from error


@router.get("/quotation-versions/{version_id}")
def get_quotation_version(
    version_id: str,
    _: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> Dict[str, Any]:
    try:
        result = client.table("quotation_versions").select("*").eq("id", version_id).maybe_single().execute()
        version = response_data(result)
        if not version:
            raise HTTPException(status_code=404, detail="Quotation not found.")
        return quotation_version_with_context(client, version)
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to read quotation from Supabase: {error}") from error


@router.post("/rfqs/{rfq_id}/quotation-versions", status_code=status.HTTP_201_CREATED)
def create_quotation_version(
    rfq_id: str,
    payload: QuotationVersionCreate,
    user: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> Dict[str, Any]:
    try:
        return insert_quotation_version(rfq_id, payload, user, client)
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to generate quotation from RFQ: {error}") from error


@router.post("/quotation-versions/{version_id}/revisions", status_code=status.HTTP_201_CREATED)
def revise_quotation(
    version_id: str,
    payload: QuotationVersionCreate,
    user: Any = Depends(get_current_user),
    client: Any = Depends(get_database_client),
) -> Dict[str, Any]:
    try:
        source_result = client.table("quotation_versions").select("id,rfq_id").eq("id", version_id).maybe_single().execute()
        source = response_data(source_result)
        if not source:
            raise HTTPException(status_code=404, detail="Quotation to revise was not found.")
        return insert_quotation_version(source["rfq_id"], payload, user, client, supersedes_id=version_id)
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Unable to save quotation revision: {error}") from error
