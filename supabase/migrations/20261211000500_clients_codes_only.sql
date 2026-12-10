-- Owner decision (2026-12-11): no full client names in the database. A client is identified only by
-- the clinic's code (display_initials, e.g. KaLo). This migration REMOVES client names, other names
-- and old sheet session labels (owner-approved data change).
-- Before running it on a database that has clients, run scripts/backfill-initials.ts so every client has
-- a code and the gitignored name → code map exists for later imports. It stops if any client lacks a code.
do $$
begin
  if exists (select 1 from public.clients where display_initials is null or trim(display_initials) = '') then
    raise exception 'Every client needs a code first: run scripts/backfill-initials.ts';
  end if;
end $$;

alter table public.clients alter column first_name drop not null;

update public.clients set first_name = null, last_name = null, aliases = '{}';
update public.client_session_slots set legacy_name = null;

-- Names may never come back; the code is required and unique across all clients (active or not).
alter table public.clients add constraint clients_no_names check (first_name is null and last_name is null and aliases = '{}');
alter table public.client_session_slots add constraint slots_no_sheet_names check (legacy_name is null);
alter table public.clients alter column display_initials set not null;
drop index public.clients_active_display_initials;
create unique index clients_display_initials_unique on public.clients (lower(display_initials));
comment on column public.clients.display_initials is 'The client''s code, e.g. KaLo. The only identifier; no names are stored.';
