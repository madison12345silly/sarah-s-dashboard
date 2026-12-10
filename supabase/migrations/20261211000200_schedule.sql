-- Phase 2: weekly schedule builder. Additive only.
-- A/B rotation templates, schedule weeks (one per Monday), and dated sessions generated from them.
-- Conflicts and missing coverage are computed from these rows, never stored as flags.

create type public.session_status as enum ('client_cancelled', 'client_out', 'no_auth', 'clinic_closed');
create type public.week_status as enum ('draft', 'closed');

-- ─── Rotation templates (the old Master A / Master B tabs) ─────────────────
create table public.rotation_templates (
  id     uuid primary key default gen_random_uuid(),
  code   text not null unique check (code ~ '^[A-Z]$'),
  name   text not null check (length(trim(name)) between 1 and 40),
  sort   smallint not null default 0
);
insert into public.rotation_templates (code, name, sort) values ('A', 'Week A', 1), ('B', 'Week B', 2);

-- Who normally covers a session slot on a weekday in a template. No row = nobody yet.
-- Tied to the slot by id, so the old "matched by row position" drift can't happen.
create table public.rotation_assignments (
  template_id uuid not null references public.rotation_templates(id) on delete cascade,
  slot_id     uuid not null references public.client_session_slots(id) on delete cascade,
  weekday     smallint not null check (weekday between 1 and 5),
  staff_id    uuid not null references public.staff(id) on delete cascade,
  updated_at  timestamptz not null default now(),
  updated_by  uuid,
  primary key (template_id, slot_id, weekday)
);
create index rotation_assignments_staff on public.rotation_assignments (staff_id);
create trigger rotation_assignments_updated before update on public.rotation_assignments for each row execute function public.set_updated_at();

-- ─── Weeks ──────────────────────────────────────────────────────────────────
create table public.schedule_weeks (
  id           uuid primary key default gen_random_uuid(),
  week_start   date not null unique check (extract(isodow from week_start) = 1),
  template_id  uuid references public.rotation_templates(id),
  status       public.week_status not null default 'draft',
  notes        text check (notes is null or length(notes) <= 1000),
  created_at   timestamptz not null default now(),
  created_by   uuid default auth.uid(),
  closed_at    timestamptz,
  closed_by    uuid
);

-- One row per client session per day. staff_id null and status null = missing coverage.
create table public.sessions (
  id          uuid primary key default gen_random_uuid(),
  week_id     uuid not null references public.schedule_weeks(id) on delete restrict,
  date        date not null,
  client_id   uuid not null references public.clients(id) on delete restrict,
  slot_id     uuid references public.client_session_slots(id) on delete set null,
  start_time  time not null,
  end_time    time not null,
  location    public.location_kind not null,
  room        text check (room is null or length(room) <= 20),
  staff_id    uuid references public.staff(id) on delete restrict,
  status      public.session_status,
  source      text not null default 'template' check (source in ('template', 'manual', 'import')),
  notes       text check (notes is null or length(notes) <= 300),
  updated_at  timestamptz not null default now(),
  updated_by  uuid,
  constraint session_times check (end_time > start_time),
  constraint session_staff_or_status check (staff_id is null or status is null),
  constraint session_one_per_slot_day unique (slot_id, date)
);
create index sessions_week on public.sessions (week_id);
create index sessions_date_staff on public.sessions (date, staff_id);
create index sessions_client_date on public.sessions (client_id, date);
create trigger sessions_updated before update on public.sessions for each row execute function public.set_updated_at();

-- A session must fall inside its week (Mon–Fri).
create or replace function public.session_in_week() returns trigger
language plpgsql set search_path = '' as $$
declare ws date;
begin
  select week_start into ws from public.schedule_weeks where id = new.week_id;
  if new.date < ws or new.date > ws + 4 then
    raise exception 'Session date is outside its week';
  end if;
  return new;
end $$;
create trigger sessions_in_week before insert or update of date, week_id on public.sessions
  for each row execute function public.session_in_week();

-- Closed weeks are immutable.
create or replace function public.block_closed_week() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.schedule_weeks w where w.id = coalesce(new.week_id, old.week_id) and w.status = 'closed') then
    raise exception 'This week is closed and can''t be changed';
  end if;
  return coalesce(new, old);
end $$;
create trigger sessions_closed_week before insert or update or delete on public.sessions
  for each row execute function public.block_closed_week();

create or replace function public.block_closed_week_row() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'closed' then raise exception 'This week is closed and can''t be changed'; end if;
  return coalesce(new, old);
end $$;
create trigger schedule_weeks_closed before update or delete on public.schedule_weeks
  for each row execute function public.block_closed_week_row();

create trigger audit_rotation after insert or update or delete on public.rotation_assignments for each row execute function public.audit_row();
create trigger audit_weeks after insert or update or delete on public.schedule_weeks for each row execute function public.audit_row();
create trigger audit_sessions after insert or update or delete on public.sessions for each row execute function public.audit_row();

-- ─── Start a new week ───────────────────────────────────────────────────────
-- Creates the week and its sessions from the template. Never overwrites: an existing week for that
-- Monday raises 'week_exists'. Runs as the caller, so RLS still applies.
--   * a session for every active slot of every active client, on each of the slot's weekdays,
--     inside the client's service window
--   * per-weekday time overrides apply
--   * clinic closures become sessions with status clinic_closed (visible, never "missing")
--   * the template's RBT is copied only if they are still active and schedulable
create or replace function public.start_week(p_week_start date, p_template uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare wid uuid;
begin
  if extract(isodow from p_week_start) <> 1 then raise exception 'week_not_monday'; end if;
  if exists (select 1 from public.schedule_weeks where week_start = p_week_start) then raise exception 'week_exists'; end if;

  insert into public.schedule_weeks (week_start, template_id) values (p_week_start, p_template) returning id into wid;

  insert into public.sessions (week_id, date, client_id, slot_id, start_time, end_time, location, room, staff_id, status, source)
  select wid, d.date, c.id, s.id,
         coalesce(o.start_time, s.default_start), coalesce(o.end_time, s.default_end),
         coalesce(s.location, c.location), s.room,
         case when cal.date is null and st.id is not null then st.id end,
         case when cal.date is not null then 'clinic_closed'::public.session_status end,
         'template'
  from public.client_session_slots s
  join public.clients c on c.id = s.client_id and c.is_active
  cross join lateral (select (p_week_start + g)::date as date, (g + 1)::smallint as weekday from generate_series(0, 4) g) d
  left join public.client_slot_overrides o on o.slot_id = s.id and o.weekday = d.weekday
  left join public.clinic_calendar cal on cal.date = d.date and cal.closes_clinic
  left join public.rotation_assignments ra on ra.template_id = p_template and ra.slot_id = s.id and ra.weekday = d.weekday
  left join public.staff st on st.id = ra.staff_id and st.is_active and st.schedulable
  where s.is_active
    and d.weekday = any (s.weekdays)
    and (c.service_start is null or d.date >= c.service_start)
    and (c.service_end is null or d.date <= c.service_end);

  return wid;
end $$;
revoke all on function public.start_week(date, uuid) from public, anon;
grant execute on function public.start_week(date, uuid) to authenticated;

-- ─── RLS ────────────────────────────────────────────────────────────────────
alter table public.rotation_templates   enable row level security;
alter table public.rotation_assignments enable row level security;
alter table public.schedule_weeks       enable row level security;
alter table public.sessions             enable row level security;
revoke all on public.rotation_templates, public.rotation_assignments, public.schedule_weeks, public.sessions from anon;

-- Administrator only (see 20261211000100_admin_only.sql). Permissive + restrictive, like every table.
create policy admin_all on public.rotation_templates   for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_all on public.rotation_assignments for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_all on public.schedule_weeks       for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_all on public.sessions             for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_only on public.rotation_templates   as restrictive for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_only on public.rotation_assignments as restrictive for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_only on public.schedule_weeks       as restrictive for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_only on public.sessions             as restrictive for all to authenticated using (public.is_admin()) with check (public.is_admin());
