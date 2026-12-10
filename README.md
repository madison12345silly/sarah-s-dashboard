# Sarah's Dashboard

The scheduling and attendance app for the clinic. It replaces the Client tracker, the Employee
tracker and the "3 session day" workbooks.

Built with Next.js (App Router), TypeScript, Tailwind, and Supabase (Postgres, Auth, Row Level
Security). It deploys to Vercel. Read [SECURITY.md](SECURITY.md) before you put real data anywhere.
The full brief is in [docs/brief.md](docs/brief.md).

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
