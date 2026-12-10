# Security and privacy

Sarah's Dashboard holds client schedules and attendance for an ABA clinic. That is health-related
information, so treat everything in the database as protected health information (PHI).

## Hosting agreements (HIPAA BAA)

Before any real client data goes into a hosted environment, the clinic needs a signed Business
Associate Agreement with each provider that stores or processes it:

| Provider | What it holds | What a BAA needs (check current terms) |
| --- | --- | --- |
| Supabase | Database, logins, backups | A paid plan with the HIPAA add-on, a signed BAA, and the project marked "High Compliance" |
| Vercel | Runs the app; sees requests and responses | A plan that offers a BAA (Enterprise, or Pro with the HIPAA add-on), and a signed BAA |
| Email sender (Supabase SMTP or a custom one) | Invite and password-reset emails | These emails contain no client data. Still use a provider that will sign a BAA if you can |

Until those are signed, use only made-up data in hosted environments.

## Who has admin access

Admins can see certification numbers and full birthdates, change roles, and change clinic-wide
settings. Keep this list short and current. Review it whenever someone leaves.

| Person | Why they need admin | Added |
| --- | --- | --- |
| _(clinic owner: fill in)_ | Owner | |

People with access to the Supabase dashboard or the service-role key can read everything, whatever
their role in the app. Treat them as admins and list them here too.

## How the app protects data

- **Administrator only.** The clinic administrator, who also does the scheduling, is the only kind
  of user. RBTs and other staff have no logins; they get their schedules as PDFs the administrator
  sends. Every table has RLS on plus a restrictive `admin_only` policy, so the signed-out role and
  any non-admin login can read and change nothing. The database enforces this, not just the
  screens, and `tests/db/rls.test.ts` tests it.
- **No public pages** except sign-in, password reset and the email link handler. Public sign-up is
  off: accounts exist only by admin invite.
- **There must always be an admin.** The database refuses to demote the last one.
- **The audit log** records who changed which fields and when. It never records the values.
- **No client data in logs.** Database error text is never shown or logged; the app maps errors to
  plain messages. Don't add `console.log` calls that print rows, and don't add analytics.
- **No client names are stored.** Each client is identified only by the clinic's code (e.g. KaLo).
  The database refuses name fields (`clients_no_names`), and the code is required and unique.
  This reduces risk, but codes built from names, together with dates of service, can still identify a
  child. Treat the database as PHI and keep the hosting BAA requirement above.
- **The name → code map** (`data-import/client-codes.json`) exists only on the machine that ran the
  import, for matching later spreadsheet imports. It's gitignored and must never be uploaded. Delete
  it once the imports are finished.
- **Downloaded schedule PDFs** show client codes and RBT names. Send them only to the RBTs who need
  them, through channels the clinic approves for client information. Once a PDF leaves the app,
  the app can't protect it.

## Data files

- The spreadsheet exports and import reports live in `data-import/`, which git ignores. Never commit
  them, paste them into tickets or chats, or move them to shared drives.
- Delete `data-import/` from any machine once the import is finished and checked.
- Tests and docs use only made-up names.
- The service-role key goes only in server environment variables, never in code or in the browser.

## Reporting a problem

If you think data was exposed, tell the clinic owner the same day. The clinic's HIPAA breach process
decides what happens next.
