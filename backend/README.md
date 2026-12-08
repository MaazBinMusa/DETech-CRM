# DETech CRM Backend

This is the FastAPI backend for the DETech CRM rebuild.

## Local setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

## Notes

- The frontend lives in `../frontend`
- Supabase credentials are configured through environment variables
- The main API entrypoint is `app.main:app`

## RFQ and quotation schema

Before deploying the RFQ/quotation-version workflow to an existing Supabase project, back up the database and run `../supabase/rfq_quotation_workflow_migration.sql` in the Supabase SQL Editor. It renames existing `public.quotations` records to RFQs and preserves their current fields. The legacy `summary_2026` table is intentionally left untouched and is not included in the new RFQ register. The migration stops if an existing RFQ does not match exactly one customer by name; resolve those records before rerunning it. New installations can use `../supabase/quotations.sql`.

Quotation edits are saved as new versions. The printable quotation is generated from the saved version in the frontend and can be printed or saved as PDF from the browser.
