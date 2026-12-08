-- Fresh-install schema for RFQs and generated quotation versions.
-- For existing installations, use rfq_quotation_workflow_migration.sql instead.

create table if not exists public.rfqs (
    id uuid primary key default gen_random_uuid(),
    customer_id uuid not null references public.customers(id) on delete cascade,
    customer_name text not null,
    rfq_description text not null,
    rfq_date date not null,
    due_date date,
    status text not null,
    po_status text,
    po_amount numeric(14, 2),
    bid_security numeric(14, 2),
    remarks text,
    created_by uuid references auth.users(id),
    created_at timestamptz not null default now()
);

create index if not exists rfqs_customer_id_idx on public.rfqs(customer_id);
create index if not exists rfqs_rfq_date_idx on public.rfqs(rfq_date desc);

create table if not exists public.quotation_versions (
    id uuid primary key default gen_random_uuid(),
    rfq_id uuid not null references public.rfqs(id) on delete cascade,
    version_number integer not null check (version_number > 0),
    quote_number text not null unique,
    quote_date date not null default current_date,
    valid_until date,
    items jsonb not null default '[]'::jsonb,
    tax_rate numeric(5, 2) not null default 0 check (tax_rate >= 0 and tax_rate <= 100),
    terms text,
    remarks text,
    supersedes_id uuid references public.quotation_versions(id) on delete set null,
    created_by uuid references auth.users(id),
    created_at timestamptz not null default now(),
    unique (rfq_id, version_number)
);

create index if not exists quotation_versions_rfq_id_idx
    on public.quotation_versions(rfq_id, version_number desc);

create or replace function public.assign_quotation_version_number()
returns trigger
language plpgsql
as $$
begin
    perform pg_advisory_xact_lock(hashtextextended(new.rfq_id::text, 0));
    select coalesce(max(version_number), 0) + 1
      into new.version_number
      from public.quotation_versions
     where rfq_id = new.rfq_id;
    return new;
end;
$$;

drop trigger if exists quotation_versions_assign_number on public.quotation_versions;
create trigger quotation_versions_assign_number
before insert on public.quotation_versions
for each row execute function public.assign_quotation_version_number();

grant select, insert, update, delete on table public.rfqs to service_role;
grant select, insert, update, delete on table public.quotation_versions to service_role;
