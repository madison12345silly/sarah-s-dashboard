-- Coverage counts per week, computed in SQL (lists and the dashboard read these, never stored flags).
-- Sessions with a status (cancelled, out, no auth, clinic closed) need no RBT.
-- security_invoker: the view runs with the caller's rights, so the admin-only RLS still applies.
create view public.week_coverage with (security_invoker = true) as
select w.id as week_id, w.week_start, w.template_id, w.status,
       count(s.id) filter (where s.status is null)                          as needed,
       count(s.id) filter (where s.status is null and s.staff_id is not null) as assigned,
       count(s.id) filter (where s.status is null and s.staff_id is null)     as missing,
       count(s.id) filter (where s.status is not null)                      as not_needed
from public.schedule_weeks w
left join public.sessions s on s.week_id = w.id
group by w.id;
revoke all on public.week_coverage from anon;
