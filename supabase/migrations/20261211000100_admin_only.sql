-- Owner decision (2026-12-11): the dashboard is for the administrator only. RBTs and other staff
-- do not sign in. Additive: the earlier role policies stay, and this adds a RESTRICTIVE policy to
-- every table. Postgres ANDs restrictive policies with the permissive ones, so a signed-in user who
-- is not an admin can read or change nothing, not even their own profile.
--
-- Any table added later must get the same policy; tests/db/rls.test.ts fails if one is missing.

do $$
declare t text;
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
  loop
    execute format(
      'create policy admin_only on public.%I as restrictive for all to authenticated using (public.is_admin()) with check (public.is_admin())',
      t);
  end loop;
end $$;
