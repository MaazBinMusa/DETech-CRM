-- Add customer sector and database-level validation.
-- Run in Supabase Dashboard > SQL Editor.

alter table public.customers
    add column if not exists sector text;

update public.customers
set sector = 'others'
where sector is null
    or sector not in ('public', 'private', 'defense', 'others');

alter table public.customers
    alter column sector set not null;

alter table public.customers
    drop constraint if exists customers_sector_check;

alter table public.customers
    add constraint customers_sector_check
    check (sector in ('public', 'private', 'defense', 'others'));

alter table public.customers
    drop constraint if exists customers_email_check;

update public.customers
set email = null
where email is not null
    and email !~* E'^[^@[:space:]]+@[^@[:space:]]+\\.[^@[:space:]]+$';

alter table public.customers
    add constraint customers_email_check
        check (email is null or email ~* E'^[^@[:space:]]+@[^@[:space:]]+\\.[^@[:space:]]+$');

alter table public.customers
    drop constraint if exists customers_phone_check;

update public.customers
set phone = null
where phone is not null
    and phone !~ E'^\\+?[0-9()\\-[:space:]]{7,25}$';

alter table public.customers
    add constraint customers_phone_check
        check (phone is null or phone ~ E'^\\+?[0-9()\\-[:space:]]{7,25}$');

alter table public.quotations
    drop constraint if exists quotations_amounts_check;

alter table public.quotations
    add constraint quotations_amounts_check
    check ((po_amount is null or po_amount >= 0) and (bid_security is null or bid_security >= 0));
