-- Phase 3: staff time off and attendance, schedule adjustments, and clinic closures that update weeks.
-- Additive: new tables, functions and triggers; one new enum value; the sessions.source check gains a value.

alter type public.session_status add value if not exists 'scheduled_out';

alter table public.sessions drop constraint if exists sessions_source_check;
alter table public.sessions add constraint sessions_source_check check (source in ('template', 'manual', 'import', 'adjustment'));

-- Audit rows for tables keyed by date (the clinic calendar).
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
                  to_jsonb(coalesce(new, old)) ->> 'user_id', to_jsonb(coalesce(new, old)) ->> 'slot_id',
                  to_jsonb(coalesce(new, old)) ->> 'date', '');
  insert into public.audit_log (actor, table_name, row_id, action, fields)
  values (auth.uid(), tg_table_name, rid, lower(tg_op), changed);
  return coalesce(new, old);
end $$;

-- ─── Staff time off and attendance (one record, staff code set) ─────────────
-- No times = all day. Codes with blocks_schedule make the person "out" for conflicts and the picker.
create table public.staff_attendance (
  id          uuid primary key default gen_random_uuid(),
  date        date not null,
  staff_id    uuid not null references public.staff(id) on delete restrict,
  code_id     uuid not null references public.attendance_codes(id) on delete restrict,
  start_time  time,
  end_time    time,
  notes       text check (notes is null or length(notes) <= 300),
  source      text not null default 'app' check (source in ('app', 'import')),
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid,
  constraint staff_attendance_times check ((start_time is null) = (end_time is null) and (end_time is null or end_time > start_time))
);
create unique index staff_attendance_no_dupes on public.staff_attendance (staff_id, date, code_id, coalesce(start_time, '00:00'::time));
create index staff_attendance_date on public.staff_attendance (date, staff_id);
create trigger staff_attendance_updated before update on public.staff_attendance for each row execute function public.set_updated_at();
create trigger audit_staff_attendance after insert or update or delete on public.staff_attendance for each row execute function public.audit_row();

create or replace function public.staff_attendance_code_set() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.attendance_codes where id = new.code_id and code_set = 'staff') then
    raise exception 'not_staff_code';
  end if;
  return new;
end $$;
create trigger staff_attendance_code before insert or update of code_id on public.staff_attendance
  for each row execute function public.staff_attendance_code_set();

-- Who is out, and when (codes that block scheduling).
create view public.staff_out with (security_invoker = true) as
  select a.id, a.staff_id, a.date, a.start_time, a.end_time, c.code, c.label
  from public.staff_attendance a join public.attendance_codes c on c.id = a.code_id
  where c.blocks_schedule;

-- ─── Schedule adjustments ───────────────────────────────────────────────────
-- Each adjustment changes one session and remembers what it replaced, so removing it puts the session back.
-- A second session points at the session it created.
create type public.adjustment_kind as enum ('time_change', 'client_out', 'client_cancelled', 'scheduled_out', 'second_session');

create table public.schedule_adjustments (
  id            uuid primary key default gen_random_uuid(),
  week_id       uuid not null references public.schedule_weeks(id) on delete restrict,
  session_id    uuid not null unique references public.sessions(id) on delete cascade,
  date          date not null,
  client_id     uuid not null references public.clients(id) on delete restrict,
  kind          public.adjustment_kind not null,
  start_time    time,
  end_time      time,
  prev_start    time,
  prev_end      time,
  prev_staff_id uuid references public.staff(id) on delete set null,
  prev_status   public.session_status,
  notes         text check (notes is null or length(notes) <= 300),
  created_at    timestamptz not null default now(),
  created_by    uuid default auth.uid()
);
create index schedule_adjustments_week on public.schedule_adjustments (week_id, date);
create trigger adjustments_closed_week before insert or update or delete on public.schedule_adjustments
  for each row execute function public.block_closed_week();
create trigger audit_adjustments after insert or update or delete on public.schedule_adjustments for each row execute function public.audit_row();

create or replace function public.add_adjustment(p_session uuid, p_kind public.adjustment_kind, p_start time, p_end time, p_staff uuid, p_notes text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  s public.sessions;
  new_id uuid;
  adj uuid;
begin
  select * into s from public.sessions where id = p_session;
  if not found then raise exception 'session_not_found'; end if;

  if p_kind = 'second_session' then
    if p_start is null or p_end is null or p_end <= p_start then raise exception 'bad_times'; end if;
    if s.status is not null then raise exception 'no_first_session'; end if;
    if p_start < s.end_time and p_end > s.start_time then raise exception 'overlaps_first'; end if;
    if exists (select 1 from public.sessions x where x.client_id = s.client_id and x.date = s.date and x.source = 'adjustment'
               and x.start_time = p_start) then raise exception 'duplicate_second'; end if;
    insert into public.sessions (week_id, date, client_id, slot_id, start_time, end_time, location, room, staff_id, source, notes)
    values (s.week_id, s.date, s.client_id, null, p_start, p_end, s.location, s.room, coalesce(p_staff, s.staff_id), 'adjustment', null)
    returning id into new_id;
    insert into public.schedule_adjustments (week_id, session_id, date, client_id, kind, start_time, end_time, notes)
    values (s.week_id, new_id, s.date, s.client_id, p_kind, p_start, p_end, nullif(trim(p_notes), ''))
    returning id into adj;
    return adj;
  end if;

  if s.source = 'adjustment' then raise exception 'adjust_second_session'; end if;
  if exists (select 1 from public.schedule_adjustments where session_id = s.id) then raise exception 'already_adjusted'; end if;

  insert into public.schedule_adjustments (week_id, session_id, date, client_id, kind, start_time, end_time, prev_start, prev_end, prev_staff_id, prev_status, notes)
  values (s.week_id, s.id, s.date, s.client_id, p_kind,
          case when p_kind = 'time_change' then p_start end, case when p_kind = 'time_change' then p_end end,
          s.start_time, s.end_time, s.staff_id, s.status, nullif(trim(p_notes), ''))
  returning id into adj;

  if p_kind = 'time_change' then
    if p_start is null or p_end is null or p_end <= p_start then raise exception 'bad_times'; end if;
    update public.sessions set start_time = p_start, end_time = p_end where id = s.id;
  else
    update public.sessions set staff_id = null, status = p_kind::text::public.session_status where id = s.id;
  end if;
  return adj;
end $$;

create or replace function public.remove_adjustment(p_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare a public.schedule_adjustments;
begin
  select * into a from public.schedule_adjustments where id = p_id;
  if not found then raise exception 'adjustment_not_found'; end if;
  if a.kind = 'second_session' then
    delete from public.schedule_adjustments where id = a.id;
    delete from public.sessions where id = a.session_id;
  elsif a.kind = 'time_change' then
    delete from public.schedule_adjustments where id = a.id;
    update public.sessions set start_time = a.prev_start, end_time = a.prev_end where id = a.session_id;
  else
    delete from public.schedule_adjustments where id = a.id;
    -- Put the RBT back only if they can still take sessions.
    update public.sessions set status = a.prev_status,
      staff_id = case when a.prev_status is null then (select st.id from public.staff st where st.id = a.prev_staff_id and st.is_active and st.schedulable) end
    where id = a.session_id;
  end if;
end $$;

revoke all on function public.add_adjustment(uuid, public.adjustment_kind, time, time, uuid, text) from public, anon;
revoke all on function public.remove_adjustment(uuid) from public, anon;
grant execute on function public.add_adjustment(uuid, public.adjustment_kind, time, time, uuid, text) to authenticated;
grant execute on function public.remove_adjustment(uuid) to authenticated;

-- ─── Clinic closures update weeks that are already started ─────────────────
-- Adding a closure marks that day's open sessions Clinic closed (draft weeks only).
-- Removing it reopens them with the rotation's RBT, if that RBT can still take sessions.
create or replace function public.apply_calendar_day(p_date date) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if exists (select 1 from public.clinic_calendar where date = p_date and closes_clinic) then
    update public.sessions s set status = 'clinic_closed', staff_id = null
    from public.schedule_weeks w
    where w.id = s.week_id and w.status = 'draft' and s.date = p_date and s.status is null;
  else
    update public.sessions s set status = null,
      staff_id = (select st.id from public.rotation_assignments ra join public.staff st on st.id = ra.staff_id and st.is_active and st.schedulable
                  where ra.template_id = w.template_id and ra.slot_id = s.slot_id and ra.weekday = extract(isodow from s.date)::smallint)
    from public.schedule_weeks w
    where w.id = s.week_id and w.status = 'draft' and s.date = p_date and s.status = 'clinic_closed';
  end if;
end $$;

create or replace function public.clinic_calendar_changed() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then perform public.apply_calendar_day(old.date); end if;
  if tg_op in ('INSERT', 'UPDATE') and (tg_op = 'INSERT' or new.date <> old.date) then perform public.apply_calendar_day(new.date); end if;
  if tg_op = 'UPDATE' and new.date = old.date then perform public.apply_calendar_day(new.date); end if;
  return coalesce(new, old);
end $$;
create trigger clinic_calendar_sessions after insert or update or delete on public.clinic_calendar
  for each row execute function public.clinic_calendar_changed();
create trigger audit_calendar after insert or update or delete on public.clinic_calendar for each row execute function public.audit_row();

-- ─── RLS ────────────────────────────────────────────────────────────────────
alter table public.staff_attendance     enable row level security;
alter table public.schedule_adjustments enable row level security;
revoke all on public.staff_attendance, public.schedule_adjustments, public.staff_out from anon;
create policy admin_all on public.staff_attendance     for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_all on public.schedule_adjustments for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_only on public.staff_attendance     as restrictive for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_only on public.schedule_adjustments as restrictive for all to authenticated using (public.is_admin()) with check (public.is_admin());
