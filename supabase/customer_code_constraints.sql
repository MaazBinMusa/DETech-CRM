-- Enforce one registry entry and one customer per combined customer code.
-- Run in Supabase Dashboard > SQL Editor.

create unique index if not exists customer_codes_combined_unique
    on public.customer_codes(combined);

create unique index if not exists customers_customer_code_unique
    on public.customers(customer_code);