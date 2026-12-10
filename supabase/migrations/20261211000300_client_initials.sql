-- Owner request (2026-12-11): show clients by the clinic's short code, e.g. KaLo
-- (first two letters of the first name + first two of the last name; longer first-name parts
-- when two clients would clash, e.g. KapWi / KoWi). Additive.
-- display_initials stores each active client's code so it never shifts when another client is
-- added. The app fills it in (src/lib/format.ts assignInitials); the administrator can change it.
alter table public.clients add column display_initials text
  check (display_initials is null or display_initials ~ '^[A-Za-z0-9.''-]{1,10}$');
create unique index clients_active_display_initials on public.clients (lower(display_initials))
  where is_active and display_initials is not null;

-- Default code when none is saved: first two letters of each name, capitalized (KaLo).
create or replace function public.initials_code(first text, last text) returns text
language sql immutable as $$
  select coalesce(initcap(left(regexp_replace(coalesce(first, ''), '[^[:alpha:]]', '', 'g'), 2)), '')
      || coalesce(initcap(left(regexp_replace(coalesce(last, ''), '[^[:alpha:]]', '', 'g'), 2)), '')
$$;

create or replace function public.format_client_name(first text, last text, mode public.name_display)
returns text language sql immutable as $$
  select case mode
    when 'full' then trim(first || coalesce(' ' || nullif(trim(last), ''), ''))
    when 'first_last_initial' then trim(first || coalesce(' ' || left(nullif(trim(last), ''), 1) || '.', ''))
    else public.initials_code(first, last)
  end
$$;

create or replace function public.format_client_name(first text, last text, mode public.name_display, initials text)
returns text language sql immutable as $$
  select case when mode = 'initials' and nullif(trim(initials), '') is not null then trim(initials)
              else public.format_client_name(first, last, mode) end
$$;

update public.settings set client_name_display = 'initials';
alter table public.settings alter column client_name_display set default 'initials';
