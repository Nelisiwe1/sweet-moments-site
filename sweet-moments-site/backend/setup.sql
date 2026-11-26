-- =====================================================================
-- SWEET MOMENTS — DATABASE SETUP (Supabase)
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- It is safe to run again: it only creates what is missing and
-- replaces the functions and security rules with these versions.
--
-- BEFORE YOU RUN IT: change the email on the last line to the email
-- you will use to sign in to the admin page.
-- =====================================================================

-- ---------- Tables ----------------------------------------------------

-- People allowed to use the admin page (matched on their sign-in email).
create table if not exists public.admins (
  email text primary key
);

-- Pre-orders and enquiries from the website.
create table if not exists public.orders (
  id            uuid primary key default gen_random_uuid(),
  reference     text not null unique,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  kind          text not null check (kind in ('preorder', 'enquiry')),
  status        text not null default 'new'
                check (status in ('new', 'confirmed', 'paid', 'ready', 'completed', 'cancelled')),
  name          text not null check (char_length(name) between 1 and 120),
  phone         text check (char_length(phone) <= 40),
  email         text check (char_length(email) <= 200),
  date_needed   date,
  fulfilment    text check (fulfilment in ('Collection', 'Delivery')),
  address       text check (char_length(address) <= 300),
  notes         text check (char_length(notes) <= 2000),
  items         jsonb not null default '[]'::jsonb,
  quoted_total  numeric(10, 2) check (quoted_total >= 0),
  admin_notes   text check (char_length(admin_notes) <= 4000),
  constraint orders_contact_present check (coalesce(phone, '') <> '' or coalesce(email, '') <> '')
);
create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status);

-- "Notify me" waitlist.
create table if not exists public.waitlist (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  contact     text not null unique check (char_length(contact) between 5 and 200)
);

-- Keep updated_at current when an order is changed.
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists orders_touch_updated_at on public.orders;
create trigger orders_touch_updated_at
  before update on public.orders
  for each row execute function public.touch_updated_at();

-- ---------- Who is an admin -------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ---------- Security rules (Row Level Security) -----------------------
-- Visitors can NOT read or change any table directly. They can only
-- submit through the two functions further down. Only admins can read,
-- update or delete.

alter table public.admins   enable row level security;
alter table public.orders   enable row level security;
alter table public.waitlist enable row level security;

revoke all on table public.admins, public.orders, public.waitlist from anon;
grant usage on schema public to anon, authenticated;
grant select, update, delete on table public.orders, public.waitlist to authenticated;
grant select on table public.admins to authenticated;

drop policy if exists "admins read orders"    on public.orders;
drop policy if exists "admins update orders"  on public.orders;
drop policy if exists "admins delete orders"  on public.orders;
drop policy if exists "admins read waitlist"  on public.waitlist;
drop policy if exists "admins delete waitlist" on public.waitlist;
drop policy if exists "admins read admins"    on public.admins;

create policy "admins read orders"    on public.orders   for select to authenticated using (public.is_admin());
create policy "admins update orders"  on public.orders   for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins delete orders"  on public.orders   for delete to authenticated using (public.is_admin());
create policy "admins read waitlist"  on public.waitlist for select to authenticated using (public.is_admin());
create policy "admins delete waitlist" on public.waitlist for delete to authenticated using (public.is_admin());
create policy "admins read admins"    on public.admins   for select to authenticated using (public.is_admin());

-- ---------- Website submits a pre-order or enquiry --------------------

create or replace function public.create_order(
  p_kind        text,
  p_name        text,
  p_phone       text default null,
  p_email       text default null,
  p_date_needed date default null,
  p_fulfilment  text default null,
  p_address     text default null,
  p_notes       text default null,
  p_items       jsonb default '[]'::jsonb
)
returns text
language plpgsql security definer
set search_path = public
as $$
declare
  v_ref    text;
  v_items  jsonb := coalesce(p_items, '[]'::jsonb);
  v_phone  text := nullif(trim(coalesce(p_phone, '')), '');
  v_email  text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_recent int;
begin
  if p_kind is null or p_kind not in ('preorder', 'enquiry') then
    raise exception 'Choose whether this is a pre-order or an enquiry.';
  end if;
  if coalesce(trim(p_name), '') = '' then
    raise exception 'Please add your name.';
  end if;
  if v_phone is null and v_email is null then
    raise exception 'Add a cell number or email so we can reply to you.';
  end if;
  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) > 50 or length(v_items::text) > 20000 then
    raise exception 'Your order list is too long. Please send it in parts or message us.';
  end if;
  if p_kind = 'preorder' and jsonb_array_length(v_items) = 0 then
    raise exception 'Add at least one item to your pre-order.';
  end if;
  if p_kind = 'preorder' and p_date_needed is null then
    raise exception 'Choose the date you need your order.';
  end if;
  if p_kind = 'enquiry' and coalesce(trim(p_notes), '') = '' and jsonb_array_length(v_items) = 0 then
    raise exception 'Tell us what you would like to ask.';
  end if;
  if p_date_needed is not null and p_date_needed < current_date then
    raise exception 'The date needed is in the past.';
  end if;
  if p_fulfilment is not null and p_fulfilment not in ('Collection', 'Delivery') then
    raise exception 'Choose collection or delivery.';
  end if;

  -- Simple spam guard: at most 5 submissions per hour from one contact.
  select count(*) into v_recent
  from public.orders
  where created_at > now() - interval '1 hour'
    and ((v_phone is not null and phone = v_phone) or (v_email is not null and email = v_email));
  if v_recent >= 5 then
    raise exception 'We have already received several requests from you. Please try again in an hour, or message us.';
  end if;

  loop
    v_ref := 'SM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from public.orders where reference = v_ref);
  end loop;

  insert into public.orders (reference, kind, name, phone, email, date_needed, fulfilment, address, notes, items)
  values (
    v_ref, p_kind, left(trim(p_name), 120), left(v_phone, 40), left(v_email, 200), p_date_needed,
    p_fulfilment, left(nullif(trim(coalesce(p_address, '')), ''), 300),
    left(nullif(trim(coalesce(p_notes, '')), ''), 2000), v_items
  );
  return v_ref;
end $$;

-- ---------- Website adds someone to the waitlist ----------------------

create or replace function public.join_waitlist(p_contact text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_contact text := lower(trim(coalesce(p_contact, '')));
begin
  if char_length(v_contact) < 5 or char_length(v_contact) > 200 then
    raise exception 'Enter an email address or a full WhatsApp number.';
  end if;
  insert into public.waitlist (contact) values (v_contact)
  on conflict (contact) do nothing;
end $$;

-- ---------- Who may call the functions --------------------------------

revoke all on function public.create_order(text, text, text, text, date, text, text, text, jsonb) from public;
revoke all on function public.join_waitlist(text) from public;
revoke all on function public.is_admin() from public;
grant execute on function public.create_order(text, text, text, text, date, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.join_waitlist(text) to anon, authenticated;
grant execute on function public.is_admin() to authenticated;

-- ---------- Your admin login ------------------------------------------
-- Change this to the email you'll sign in with. To add another person
-- later, run this line again with their email.
insert into public.admins (email) values (lower('nelisiwengeme3@gmail.com'))
on conflict (email) do nothing;
