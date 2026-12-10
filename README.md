# Sarah's Dashboard

The scheduling and attendance app for the clinic. It replaces the Client tracker, the Employee
tracker and the "3 session day" workbooks.

Built with Next.js (App Router), TypeScript, Tailwind, and Supabase (Postgres, Auth, Row Level
Security). Hosting isn't chosen yet: it runs anywhere Next.js runs (Vercel or another host). Read
[SECURITY.md](SECURITY.md) before you put real data anywhere: client data needs a host with a signed
HIPAA business associate agreement (BAA).
The full brief is in [docs/brief.md](docs/brief.md).

## Current state (December 2026)

Phases 0–3 of the brief are built. Only the clinic administrator signs in; RBTs get the schedule as a
PDF. Clients are stored by code only (e.g. KaLo), never by name.

| Screen | What it does |
|---|---|
| **Daily coverage** | One day at a glance: coverage %, sessions with no RBT (assign one in place), anyone booked while out, free RBTs per block, and who is where in each block. |
| **Weekly schedule** | Start a week from the Week A / Week B rotation (never overwrites a week). Spreadsheet-style grid: pick an RBT per session from those who can take it; live coverage, missing and conflict counts. Download a PDF for the whole team, every RBT, or one RBT. |
| **Rotation templates** | The usual RBT for each session in Week A and Week B. |
| **Adjustments** | One-off changes for a week: new times, client out / cancelled / scheduled out, second sessions. Each can be removed to put the session back. |
| **Staff time off** | Time off and staff attendance codes, all day or part of a day, over a date range. Anyone out is flagged on the schedule and skipped by the RBT picker. |
| **Clinic calendar** | Holidays and closures. Adding a closure marks that day's sessions Clinic closed, also in weeks already started; removing it restores them. |
| **Staff, Clients** | Staff details, availability and credentials; clients by code with their session times. |
| **Admin** | Invite another administrator, remove access, clinic settings. |

Conflict rules: inactive or in training, not working that day or block, home session without a
home-capable RBT, Tricare needed, out (time off), double-booked, and over weekly maximum hours.

Coming next: Phase 4 (weekly operations dashboard, workload), Phase 5 (client and staff attendance,
reports, credential tracking, CSV export) and Phase 6 (historical import and the admin guide). Those
menu items show their phase and a placeholder until then.

### Project layout

- `src/app/(app)/` – the signed-in screens (one folder per menu item)
- `src/app/login`, `src/app/auth` – sign in, invites, password reset
- `src/components/` – shared UI: forms, grid, page header, confetti, summer pictures
- `src/theme.ts`, `src/app/globals.css`, `public/theme/` – the summer glitter design
- `src/lib/schedule/` – scheduling rules, daily coverage and the PDF (pure, unit-tested)
- `src/lib/data/` – server-side database reads
- `src/lib/validation/` – form rules
- `supabase/migrations/` – database schema, Row Level Security, functions
- `scripts/` – spreadsheet importers and the Docker-free local stack
- `tests/unit`, `tests/db` – logic tests and database/RLS tests
- `docs/brief.md` – the brief and every owner decision since; `docs/data-map.md` – how the
  spreadsheets map to the app

## Run it locally

1. `npm install`
2. Start a local Supabase. With Docker, run `npx supabase init` (once) and then `npx supabase start`.
   Without Docker, `scripts/local-stack/start.sh` runs Postgres, Supabase Auth and PostgREST
   directly. See the comments at the top of that script.
3. Apply the migrations in `supabase/migrations/` in order: `npx supabase db reset`, or `psql -f`
   each file.
4. Copy `.env.example` to `.env.local` and fill it in.
5. `npm run dev`, then open http://localhost:3000.

You need a first admin account. Create a user in Supabase Auth, then run:

```sql
update public.profiles set role = 'admin' where user_id = '<the user id>';
```

From then on, admins invite everyone else from **Admin → Users**.

## Hosted Supabase settings

- **Authentication → Sign In / Providers:** turn off "Allow new users to sign up". Accounts come
  only from invites.
- **Authentication → URL Configuration:** set the Site URL to the app's public URL, and add
  `<site>/auth/confirm` to the redirect URLs.
- **Authentication → Email Templates:** the links must go through the app's confirm route.
  - Invite: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/set-password`
  - Reset password: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/set-password`

  `scripts/local-stack/templates/` has working examples.

## Importing the spreadsheets

1. Export the three workbooks to `data-import/raw/` as JSON. Git ignores this folder; never commit
   it.
2. Name matches the importer can't work out go in `data-import/overrides.json`.
3. `npm run import:people -- --dry-run` checks everything without writing anything.
4. `npm run import:people` writes staff, clients and sessions in one transaction. It refuses to run
   if there are already staff or clients. Clients are stored by code only (e.g. KaLo). The
   name → code map goes to `data-import/client-codes.json`, which stays local.
5. `npm run import:rotation` loads the Week A and Week B rotation, using that map.

The command prints counts only. Names and the list of problems go to `data-import/import-report.md`.

## Checks

```bash
npm run lint
```

```bash
npm run typecheck
```

```bash
npm test
```

`npm test` runs the database tests only when `TEST_DATABASE_URL` is set: a superuser Postgres URL.
The tests create and drop their own throwaway database, so it can point at your local server.

## Theme

Colors, corner radii and textures are all in `src/theme.ts`. Each text and color pair there was
checked for WCAG AA contrast, so recheck after changing a color. `scripts/theme/make-glitter.py`
regenerates the glitter images in `public/theme/`.
