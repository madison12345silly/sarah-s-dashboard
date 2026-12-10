-- Phase 1 foundation: people, lists, settings, roles, RLS.
-- Additive only. Every table that holds client or staff data has RLS enabled in this same migration.

-- ─── Types ──────────────────────────────────────────────────────────────────
create type public.app_role       as enum ('admin', 'scheduler', 'staff');
create type public.rule_kind      as enum ('in', 'out', 'dnc');
create type public.code_set       as enum ('client', 'staff');
create type public.name_display   as enum ('full', 'first_last_initial', 'initials');
create type public.location_kind  as enum ('clinic', 'home');
create type public.credential_type as enum ('RBT', 'BLS', 'LBA');
create type public.schedule_role  as enum ('RBT', 'Float', 'Training');
create type public.work_type      as enum ('full_time', 'part_time');

-- ─── Shared helpers ─────────────────────────────────────────────────────────
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

-- Weekday arrays use ISO numbering, 1 = Monday … 5 = Friday.
create or replace function public.valid_weekdays(days smallint[]) returns boolean
language sql immutable as $$
  select days is not null and days <@ array[1,2,3,4,5]::smallint[]
$$;

-- ─── Lists ──────────────────────────────────────────────────────────────────
create table public.job_titles (
  id            uuid primary key default gen_random_uuid(),
  name          text not null unique check (length(trim(name)) between 1 and 60),
  default_schedule_role public.schedule_role,
  requires_rbt  boolean not null default false,
  requires_bls  boolean not null default false,
  requires_lba  boolean not null default false,
  sort          smallint not null default 0
);

create table public.attendance_codes (
  id               uuid primary key default gen_random_uuid(),
  code_set         public.code_set not null,
  code             text not null check (code ~ '^[A-Za-z]{1,4}$'),
  label            text not null check (length(trim(label)) between 1 and 40),
  rule             public.rule_kind not null,
  -- Share of a day counted as IN. Staff half-day codes are rule 'out' with weight_in 0.5
  -- (the Employee tracker counts them as half IN, half OUT).
  weight_in        numeric(3,2) not null default 0 check (weight_in between 0 and 1),
  blocks_schedule  boolean not null default false,
  deducts_available boolean not null default false,
  sort             smallint not null default 0,
  retired_at       timestamptz,
  created_at       timestamptz not null default now()
);
-- Codes are referenced by id, so renaming or retiring never breaks history.
-- Letters only need to be unique among codes still in use, per set.
create unique index attendance_codes_live_code on public.attendance_codes (code_set, upper(code)) where retired_at is null;
create unique index attendance_codes_live_label on public.attendance_codes (code_set, lower(label)) where retired_at is null;

create table public.clinic_calendar (
  date          date primary key,
  kind          text not null check (kind in ('holiday', 'closure')),
  name          text not null check (length(trim(name)) between 1 and 80),
  closes_clinic boolean not null default true
);

create table public.settings (
  id                   boolean primary key default true check (id),
  clinic_name          text not null default 'Clinic',
  attendance_goal      numeric(4,3) not null default 0.900 check (attendance_goal > 0 and attendance_goal <= 1),
  client_name_display  public.name_display not null default 'first_last_initial',
  non_working_weekdays smallint[] not null default '{6,7}',
  updated_at           timestamptz not null default now(),
  updated_by           uuid
);
insert into public.settings default values;

-- ─── Staff ──────────────────────────────────────────────────────────────────
create table public.staff (
  id                     uuid primary key default gen_random_uuid(),
  display_name           text not null check (length(trim(display_name)) between 1 and 60),
  first_name             text not null check (length(trim(first_name)) between 1 and 60),
  last_name              text check (last_name is null or length(last_name) <= 60),
  aliases                text[] not null default '{}',
  is_active              boolean not null default true,
  hire_date              date,
  end_date               date,
  end_reason             text check (end_reason is null or length(end_reason) <= 200),
  job_title_id           uuid references public.job_titles(id),
  work_type              public.work_type,
  -- Scheduling
  schedulable            boolean not null default false,
  schedule_role          public.schedule_role,
  max_weekly_hours       numeric(5,2) check (max_weekly_hours is null or max_weekly_hours between 0 and 80),
  works_weekdays         smallint[] not null default '{1,2,3,4,5}' check (public.valid_weekdays(works_weekdays)),
  available_am           boolean not null default true,
  available_midday       boolean not null default true,
  available_pm           boolean not null default true,
  can_home               boolean not null default false,
  tricare_certified      boolean not null default false,
  on_call_eligible       boolean not null default false,
  exclude_while_training boolean not null default false,
  availability_mode      text not null default 'standard' check (availability_mode in ('standard', 'hourly_by_date')),
  -- Birthday without year: visible to schedulers. Full date lives in staff_private (admin only).
  birthday_month         smallint check (birthday_month between 1 and 12),
  birthday_day           smallint check (birthday_day between 1 and 31),
  notes                  text check (notes is null or length(notes) <= 1000),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  updated_by             uuid,
  constraint staff_schedulable_needs_role check (not schedulable or schedule_role is not null),
  constraint staff_birthday_pair check ((birthday_month is null) = (birthday_day is null)),
  constraint staff_end_after_hire check (end_date is null or hire_date is null or end_date >= hire_date)
);
create unique index staff_active_display_name on public.staff (lower(display_name)) where is_active;
create index staff_active_idx on public.staff (is_active, schedulable);
create trigger staff_updated before update on public.staff for each row execute function public.set_updated_at();

create table public.staff_private (
  staff_id        uuid primary key references public.staff(id) on delete cascade,
  birth_date      date,
  cert_number     text check (cert_number is null or length(cert_number) <= 40),
  updated_at      timestamptz not null default now(),
  updated_by      uuid
);
create trigger staff_private_updated before update on public.staff_private for each row execute function public.set_updated_at();

create table public.credentials (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid not null references public.staff(id) on delete cascade,
  type        public.credential_type not null,
  required    boolean not null default true,
  expires_on  date,
  notes       text check (notes is null or length(notes) <= 300),
  updated_at  timestamptz not null default now(),
  updated_by  uuid,
  unique (staff_id, type)
);
create trigger credentials_updated before update on public.credentials for each row execute function public.set_updated_at();

-- ─── Clients ────────────────────────────────────────────────────────────────
create table public.clients (
  id                uuid primary key default gen_random_uuid(),
  first_name        text not null check (length(trim(first_name)) between 1 and 60),
  last_name         text check (last_name is null or length(last_name) <= 60),
  aliases           text[] not null default '{}',
  is_active         boolean not null default true,
  location          public.location_kind not null default 'clinic',
  service_start     date,
  service_end       date,
  end_reason        text check (end_reason is null or length(end_reason) <= 200),
  requires_tricare  boolean not null default false,
  weekly_hour_limit numeric(5,2) check (weekly_hour_limit is null or weekly_hour_limit between 0 and 60),
  notes             text check (notes is null or length(notes) <= 1000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  updated_by        uuid,
  constraint clients_service_order check (service_end is null or service_start is null or service_end >= service_start)
);
create index clients_active_idx on public.clients (is_active);
create trigger clients_updated before update on public.clients for each row execute function public.set_updated_at();

-- A client's recurring session (the old "Clients" tab had one row per session, e.g. "X" and "X PM").
create table public.client_session_slots (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references public.clients(id) on delete cascade,
  label          text not null default '' check (length(label) <= 20),
  legacy_name    text,
  default_start  time not null,
  default_end    time not null,
  weekdays       smallint[] not null default '{1,2,3,4,5}' check (public.valid_weekdays(weekdays)),
  location       public.location_kind,            -- null = use the client's location
  room           text check (room is null or length(room) <= 20),
  is_active      boolean not null default true,
  sort           smallint not null default 0,
  notes          text check (notes is null or length(notes) <= 300),
  updated_at     timestamptz not null default now(),
  updated_by     uuid,
  constraint slot_times check (default_end > default_start)
);
create index client_session_slots_client on public.client_session_slots (client_id);
create trigger client_session_slots_updated before update on public.client_session_slots for each row execute function public.set_updated_at();

create table public.client_slot_overrides (
  slot_id     uuid not null references public.client_session_slots(id) on delete cascade,
  weekday     smallint not null check (weekday between 1 and 5),
  start_time  time not null,
  end_time    time not null,
  primary key (slot_id, weekday),
  constraint override_times check (end_time > start_time)
);

-- ─── Users / roles ──────────────────────────────────────────────────────────
create table public.profiles (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  email       text not null,
  role        public.app_role not null default 'staff',
  staff_id    uuid unique references public.staff(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid
);
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

-- Every new auth user gets a least-privilege profile; admins raise it.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, email) values (new.id, coalesce(new.email, ''))
  on conflict (user_id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.current_app_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where user_id = auth.uid()
$$;
create or replace function public.current_staff_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select staff_id from public.profiles where user_id = auth.uid()
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select role = 'admin' from public.profiles where user_id = auth.uid()), false)
$$;
create or replace function public.is_staff_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select role in ('admin', 'scheduler') from public.profiles where user_id = auth.uid()), false)
$$;

-- Admins may not demote the last admin (keeps the clinic from locking itself out).
create or replace function public.keep_one_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin')
     and (select count(*) from public.profiles where role = 'admin') <= 1 then
    raise exception 'At least one admin is required';
  end if;
  return coalesce(new, old);
end $$;
create trigger profiles_keep_admin before update or delete on public.profiles
  for each row execute function public.keep_one_admin();

-- ─── Audit (field names only, never values: no client data in logs) ─────────
create table public.audit_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor       uuid,
  table_name  text not null,
  row_id      text not null,
  action      text not null,
  fields      text[] not null default '{}'
);
create index audit_log_row on public.audit_log (table_name, row_id);

create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  changed text[] := '{}';
  k text;
  rid text;
begin
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(to_jsonb(new)) loop
      if k not in ('updated_at', 'updated_by') and (to_jsonb(new) -> k) is distinct from (to_jsonb(old) -> k) then
        changed := changed || k;
      end if;
    end loop;
    if cardinality(changed) = 0 then return new; end if;
  end if;
  rid := coalesce(to_jsonb(coalesce(new, old)) ->> 'id', to_jsonb(coalesce(new, old)) ->> 'staff_id',
                  to_jsonb(coalesce(new, old)) ->> 'user_id', to_jsonb(coalesce(new, old)) ->> 'slot_id', '');
  insert into public.audit_log (actor, table_name, row_id, action, fields)
  values (auth.uid(), tg_table_name, rid, lower(tg_op), changed);
  return coalesce(new, old);
end $$;

create trigger audit_staff after insert or update or delete on public.staff for each row execute function public.audit_row();
create trigger audit_staff_private after insert or update or delete on public.staff_private for each row execute function public.audit_row();
create trigger audit_credentials after insert or update or delete on public.credentials for each row execute function public.audit_row();
create trigger audit_clients after insert or update or delete on public.clients for each row execute function public.audit_row();
create trigger audit_slots after insert or update or delete on public.client_session_slots for each row execute function public.audit_row();
create trigger audit_profiles after insert or update or delete on public.profiles for each row execute function public.audit_row();
create trigger audit_settings after update on public.settings for each row execute function public.audit_row();
create trigger audit_codes after insert or update or delete on public.attendance_codes for each row execute function public.audit_row();

-- ─── Row Level Security ─────────────────────────────────────────────────────
alter table public.job_titles            enable row level security;
alter table public.attendance_codes      enable row level security;
alter table public.clinic_calendar       enable row level security;
alter table public.settings              enable row level security;
alter table public.staff                 enable row level security;
alter table public.staff_private         enable row level security;
alter table public.credentials           enable row level security;
alter table public.clients               enable row level security;
alter table public.client_session_slots  enable row level security;
alter table public.client_slot_overrides enable row level security;
alter table public.profiles              enable row level security;
alter table public.audit_log             enable row level security;

-- Nothing is public. The anon role gets no table access at all.
revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon;
revoke all on public.audit_log from authenticated;
grant select on public.audit_log to authenticated;

-- Lists: everyone signed in can read; admins edit codes/titles/settings; managers edit the calendar.
create policy read_job_titles on public.job_titles for select to authenticated using (true);
create policy write_job_titles on public.job_titles for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy read_codes on public.attendance_codes for select to authenticated using (true);
create policy write_codes on public.attendance_codes for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy read_calendar on public.clinic_calendar for select to authenticated using (true);
create policy write_calendar on public.clinic_calendar for all to authenticated using (public.is_staff_manager()) with check (public.is_staff_manager());
create policy read_settings on public.settings for select to authenticated using (true);
create policy update_settings on public.settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Staff: managers see everyone; a staff user sees only their own row.
create policy staff_read on public.staff for select to authenticated
  using (public.is_staff_manager() or id = public.current_staff_id());
create policy staff_insert on public.staff for insert to authenticated with check (public.is_staff_manager());
create policy staff_update on public.staff for update to authenticated
  using (public.is_staff_manager()) with check (public.is_staff_manager());
create policy staff_delete on public.staff for delete to authenticated using (public.is_admin());

-- Certification numbers and full birthdates: admins only.
create policy staff_private_admin on public.staff_private for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy credentials_read on public.credentials for select to authenticated
  using (public.is_staff_manager() or staff_id = public.current_staff_id());
create policy credentials_write on public.credentials for all to authenticated
  using (public.is_staff_manager()) with check (public.is_staff_manager());

-- Clients: managers only for now. Staff will see the clients on their own sessions (Phase 2+)
-- through a view that applies the name-display setting.
create policy clients_manage on public.clients for select to authenticated using (public.is_staff_manager());
create policy clients_insert on public.clients for insert to authenticated with check (public.is_staff_manager());
create policy clients_update on public.clients for update to authenticated using (public.is_staff_manager()) with check (public.is_staff_manager());
create policy clients_delete on public.clients for delete to authenticated using (public.is_admin());
create policy slots_manage on public.client_session_slots for all to authenticated
  using (public.is_staff_manager()) with check (public.is_staff_manager());
create policy overrides_manage on public.client_slot_overrides for all to authenticated
  using (public.is_staff_manager()) with check (public.is_staff_manager());

-- Profiles: you can read your own; admins read and change everyone's.
create policy profiles_read on public.profiles for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy profiles_admin_update on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy profiles_admin_delete on public.profiles for delete to authenticated using (public.is_admin());

create policy audit_admin_read on public.audit_log for select to authenticated using (public.is_admin());

-- ─── Display names (respects the clinic's name-display setting) ─────────────
create or replace function public.format_client_name(first text, last text, mode public.name_display)
returns text language sql immutable as $$
  select case mode
    when 'full' then trim(first || coalesce(' ' || nullif(trim(last), ''), ''))
    when 'first_last_initial' then trim(first || coalesce(' ' || left(nullif(trim(last), ''), 1) || '.', ''))
    else upper(left(trim(first), 1)) || coalesce(upper(left(nullif(trim(last), ''), 1)), '')
  end
$$;
