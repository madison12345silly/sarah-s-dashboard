# Build: Clinic Scheduling & Operations App (replaces 3 Google Sheets)

## Context

I'm building this for a client: an ABA therapy clinic. Right now they run scheduling and operations across three Google Sheets workbooks. I want one web app that **replaces** those spreadsheets. The data should live in the app's own database, and staff should stop working in Sheets.

Exports of all three workbooks are in `/data-import/` (`.xlsx`). **Read them before anything else.** They are the source of truth for how the clinic actually works. Each workbook is summarized below:

1. **"3 session day - Current"**: scheduling and coverage (the main workbook)
2. **"2026 Client Attendance Tracker"**: daily client attendance
3. **"2026 Employee Attendance Tracker"**: staff attendance, time off, and credentials

Stack: Next.js (App Router) + TypeScript + Tailwind + Supabase (Postgres, Auth, Row Level Security). Deploy target: Vercel. If something in the exports makes a different choice clearly better, tell me before you switch.

## How the clinic works today (main workbook)

- **Session blocks:** each day has three blocks: AM (8–12), Midday (1–3), PM (3–5). Clients are booked into blocks, and each session has an RBT assigned.
- **Staff setup:** active flag, name, role (RBT / Float / others in the data), weekdays available (Mon–Fri), morning/midday/afternoon availability, can do home sessions, max weekly hours, on-call eligible, excluded while training, Tricare certified, notes.
- **Client setup:** default session/time, room or location, active flag, daily overrides of start/end time by weekday.
- **Weekly schedules:** one tab per week (named by the Monday date, e.g. `11.30.2026`), built from a **Week Template** using an **A/B rotation**. Per client, per weekday: assigned RBT, start, end, hours, active flag, conflict flag. Also tracks covered days, missing days, and second sessions. The Monday date anchors each week.
- **Schedule Adjustments:** one-off changes for a given week.
- **PTO / Unavailable:** staff time off (full days or timed), used for coverage and availability math.
- **Conflicts:** double-booked staff, staff scheduled while out, ineligible assignments, etc.
- **Daily Coverage Center:** for a selected day, each employee and what they're doing in each block (client name + time, Available, or out), with a reason. Counts at the top: AM/Midday/PM coverage, staff out today, training today.
- **Weekly Operations Dashboard:** active week, active client count, coverage %, missing coverage count, conflict count, staff workload, missing coverage by client, and a **weekly setup checklist**: week start date correct, employee view dates match, staff outs reviewed, client outs reviewed, schedule adjustments reviewed, conflicts, no-coverage count, final employee view reviewed, projected archived. Each item has a computed status plus a manual "done" checkbox.
- **Employee View:** a schedule view staff can read.
- **Attendance:** raw attendance gets imported (Attendance Import / Raw / Detail), then rolled up into **Weekly Client Hours** and **Client Attendance Monthly**.
- **RBT Attainment:** per week, per RBT: staff max hours, booked hours, available hours (max minus qualifying time out; a full day off counts as a share of weekly hours, a timed entry counts as its duration). Team totals for the selected week, with a saved monthly roll-up. A log keeps each closed week.
- **Archives:** a monthly snapshot of the projected schedule (`Archive_MM_YYYY`).
- **Lists:** dropdown values (roles, reasons, locations, etc.).

## Workbook 2: "2026 Client Attendance Tracker"

This is built on a store-bought attendance template that was written for employees. **In this workbook, every column or tab labeled "Employee" actually means client.** Name things correctly in the app.

- **Menus:** attendance codes, each with a letter code and a counting rule:
  - **Count as IN:** Present P, Tardy T, Left Early L, After Hours Pickup A, Out AM AM
  - **Count as OUT:** No Call No Show N, Unexcused U, Vacation V
  - **Do Not Count:** Doc Appt D, Holiday H, Illness I, Cancel No Cover C, Family Emergency E, No Auth NA, Not Scheduled NS

  Also on this tab: the clinic holiday and closure list (date + type) and the non-working days.
- **Employees List (= client list):** ID, start date, name, role, location, reporting manager, work type, active/inactive status, notes.
- **Attendance Logs** (~10k rows): date, client, time in, time out, total hours (computed), log type (code), notes.
- **Monthly Report:** pick a month and year; it compares each client against an attendance goal (90% today). Shows team attendance %, how many are meeting goal, below goal, and **repeat below goal**, plus how many were counseled. Includes a **counseling log**: month, year, client, counseled?, date, notes.
- **Team Monthly / Team Annual / Employee Monthly / Employee Annual reports:** a calendar grid per person (by code or by hours), with IN/OUT day totals, IN/OUT hour totals, and an IN vs OUT %. The annual reports can show days or hours. The per-person reports list each day's times, comments, absences and tardies.

## Workbook 3: "2026 Employee Attendance Tracker"

Same template, used for staff.

- **Menus:** a different code set from the client workbook:
  - **Count as IN:** Present P, Tardy T
  - **Count as OUT:** Approved Time Off A, Half Day out PM, No Call/No Show NS, Personal Pe, Half Day out AM, Left Early L, Unexcused U
  - **Do Not Count:** Illness/Dr/Note I, Holiday H, Bereavement B, Family Leave F, Clinic Closed C, Vacation V

  Also: the holiday list and non-working days (Sat, …).
- **Employees List:** RBT certification #, date of hire, name, birthday, role, **RBT / BLS / LBA expiration dates**, a computed status and days left for each, work type, work status, notes. This is credential tracking.
- **Attendance Logs** (~10k rows): same columns as the client workbook.
- **Monthly KPI:** same layout as the client Monthly Report, plus an "attendance rows need review" check that flags bad or incomplete log rows.
- **Team and Employee monthly and annual reports:** same as in the client workbook.

## How the three workbooks overlap (fix this in the app)

- The **staff list** lives in two places: the main workbook's Staff tab and the Employee tracker. The **client list** also lives in two places: the Clients tab and the Client tracker. The app should have **one staff table and one client table.** Match records by name during import, and show me anything that doesn't match.
- The main workbook's **Attendance Import / Raw / Detail**, **Weekly Client Hours** and **Client Attendance Monthly** tabs probably pull from the Client tracker's logs. Confirm this in Phase 0. In the app, attendance is entered once and everything else is computed from it.
- The main workbook's **PTO_Unavailable** tab and the Employee tracker's time-off codes describe the same events. They should become a single staff time-off/attendance record that feeds the schedule (coverage, conflicts, RBT available hours) **and** the staff attendance reports.
- The **holiday and closure lists** become one clinic calendar. Closed days block scheduling and count as "Do Not Count" for attendance.
- **Attendance codes and their counting rules** must be editable by admins (add, rename, retire, change the rule). Keep separate code sets for clients and staff. Retiring a code must not break historical rows.

Formulas and conditional formatting in the exports carry real business rules. Reproduce that logic. Don't just copy the cell values.

## Users and permissions

Assume these roles unless the exports or I say otherwise:
- **Admin:** everything, including user management and settings.
- **Scheduler:** builds and edits schedules, PTO, adjustments, attendance imports; sees all dashboards.
- **Staff (RBT):** read-only access to **their own** schedule and time off; can submit a time-off request.

Enforce this with Supabase RLS, not only in the UI. No public pages besides login.

## Privacy

This data includes client names and attendance for an ABA clinic, which means health-related info. It also includes staff birthdays and certification numbers. Only admins can see certification numbers and full birthdates; everyone else sees birthdays as month/day only.
- Every table with client data needs RLS on from day one.
- Never log client data to the console, analytics, or error messages.
- Add a setting for how client names display (full name / first name + last initial / initials).
- Add a short `SECURITY.md` that covers what the clinic needs to confirm before real client data goes in: a HIPAA BAA with their hosting providers, and who has admin access.

## Design

This is a working tool that schedulers use all day. It should be calm, dense where it needs to be, and quick to scan.
- No generic AI-dashboard look. That means no gradient hero banners, no rows of identical rounded stat cards with icons, no filler text or slogans, and no decorative blobs.
- Clear hierarchy: the thing that needs attention (missing coverage, conflicts) should be the most visible thing on the page.
- The schedule grids are the core of the app. Build them like a well-made spreadsheet: sticky headers, a sticky first column, readable at 100+ rows, keyboard-navigable.
- Status color is for meaning only (covered / missing / conflict / out). Use one restrained neutral palette plus one accent. Put the clinic's brand colors and logo in a single theme file I can swap: `/src/theme.ts`.
- Use one good sans-serif for the UI. Tabular numerals for hours and counts.
- Desktop first for schedulers. The staff "my schedule" view and the daily coverage view must work well on a phone.
- Every data view needs real loading, empty, error, and success states. Empty states should say what to do next in one line.
- Accessibility: semantic tables, visible focus, labels on every input, color never the only signal, WCAG AA contrast.

## Supabase cost and data rules

- Keep queries lean: no polling loops, no realtime subscriptions unless a screen truly needs them, paginate long lists, index the columns you filter on.
- Compute dashboard numbers with SQL views or functions, not by pulling whole tables into the browser.
- Make migrations additive. Never drop or rewrite a table that has data without asking me first.
- Archives and closed-week logs are snapshots. Once a week is closed, editing the live schedule must not change them.

## Work in phases. Stop after each one.

At the end of each phase: run the tests, list what changed, list anything you weren't sure about, and wait for me to approve before starting the next phase. Don't rebuild things that already work.

**Phase 0: Discovery (no app code yet)**
Read all three exports. Write `/docs/data-map.md` covering:
- what each workbook and tab does
- every column and the business rule behind it (including formulas)
- how the three workbooks relate to each other
- the proposed database schema
- what you'll import vs. compute
- questions for me

Point out anything that's duplicated, unused, or contradictory between the workbooks.

**Phase 1: Foundation**
- Supabase schema and migrations, RLS policies, and seed data from the exports (staff, clients, lists).
- Auth with the three roles, plus user invites for admins.
- App shell: navigation that holds every section, so there are no orphan pages.
- Screens to view and edit Staff and Clients, with validation.

- **Design approval:** show three screens (login, the main layout, and a sample schedule) for the owner or the client to approve before building out the rest of the app.

**Phase 2: Weekly schedule builder**
- A/B rotation templates.
- "Start a new week" from a template using the Monday date. Never overwrite an existing week.
- Assignment grid: client × weekday × block, with an RBT picker that only offers eligible staff (available, not out, under max hours, home-capable when the location needs it, Tricare when required).
- Live conflict detection and missing-coverage flags.

**Phase 3: Daily operations**
- Daily Coverage Center.
- Staff time off and attendance using the staff code set, plus staff time-off requests with approval.
- Schedule Adjustments for the week.
- The clinic calendar (holidays and closures).
- All of these feed into conflicts and coverage.

**Phase 4: Dashboard and staff view**
- Weekly Operations Dashboard with the setup checklist (computed status + manual done).
- Staff workload, and missing coverage by client.
- The staff "My Schedule" view: phone-friendly and read-only.

**Phase 5: Attendance, credentials, and reporting**
- **Daily client attendance entry.** It should be fast: a day view with every scheduled client pre-listed, one tap per code, and times prefilled from the schedule.
- **Attendance import** for the file format they use today: preview, map columns, and show errors before saving.
- **Monthly attendance reports** for clients and for staff: goal % (editable), meeting / below / repeat below goal, a "rows need review" check, and a counseling log with who, date and notes.
- **Team calendar-grid reports** (monthly and annual) with a code/hours toggle, plus per-person monthly and annual reports.
- **Weekly Client Hours, Client Attendance Monthly, RBT Attainment** with weekly close and monthly roll-up, and monthly archive snapshots.
- **Credential tracking** for RBT, BLS and LBA: expiration dates, status, days left, a list of credentials expiring in the next 30, 60 and 90 days, and a dashboard flag for anything expired. Expired credentials should show a warning in the RBT picker.
- CSV export for every report.

**Phase 6: Migration and hand-off**
- A one-time import script that loads, from all three workbooks:
  - the historical schedule weeks (July 2026 on) and archives
  - both attendance logs (~10k rows each)
  - the counseling logs
  - credentials

  It needs a dry-run mode, a summary of row counts per table, and a list of unmatched names and unknown codes for me to resolve.
- An admin guide (`/docs/admin-guide.md`) in plain language for the clinic.

## Testing

Write tests for the logic, not only the UI:
- available-hours math
- conflict rules
- coverage %
- week creation from a template
- RLS (staff can't read other staff's schedules or any client they aren't assigned to)
- the attendance import parser
- attendance % using the IN / OUT / Do Not Count rules, for both code sets
- repeat-below-goal logic
- credential days-left and status

For one real month, check the attendance numbers against the trackers' Monthly Report and Monthly KPI tabs.

After each phase, check the numbers against the spreadsheets. For at least one real week, show me the app's numbers next to the spreadsheet's numbers: coverage %, missing coverage, booked/available hours.

## Before you start

Use plan mode for Phase 0. If something here conflicts with what the exports show, trust the exports and tell me what was different.


### Design update (owner request, 2026-12-10): summer glitter theme

This replaces the earlier "one neutral palette plus one accent / no decoration" rules. The parts kept are marked.

- **Colors:** hot pink and bubblegum pink, with sunshine yellow, tangerine, pool blue and lime as accents.
- **Glitter:** a real glitter texture on the header and sidebar.
- **Fonts and buttons:** a playful rounded font for headings, and pink buttons that shimmer on hover.
- **Summer pictures:** suns, popsicles and beach balls on the login screen and on pages that don't have anything in them yet.
- **Confetti:** a quick burst when a week hits 100% coverage or the weekly checklist is all done.
- **Kept:** schedules, tables and reports stay on white or pale blush with dark text. The colors for missing coverage, conflicts and staff who are out stay different from the brand pinks, so a problem never blends into the theme. Animations turn off when the device is set to reduce motion. WCAG AA contrast still applies.

App name (owner request, 2026-12-10): the app is called **Sarah's Dashboard**. The name is set in `src/theme.ts`.

## Access change (owner decision, 2026-12-11): administrator only

The dashboard is only for Sarah, the clinic administrator. RBTs and other staff do not sign in. This replaces the three roles under "Users and permissions":
- Only accounts with the admin role can read or change anything. The database enforces this with a restrictive `admin_only` policy on every table (`supabase/migrations/20261211000100_admin_only.sql`), and any other login is signed out with a message.
- Admins can invite another administrator (for example, a backup) and remove access. There is no role picker.
- **Phase 3:** staff time off is entered by the administrator. Staff time-off *requests with approval* are dropped, since staff have no login.
- Scheduler and admin are the same person, so there is no separate scheduler role.
- **Phase 4:** the staff "My Schedule" view is dropped. **Phase 2** adds a downloadable PDF of the weekly schedule table instead (whole team, or one RBT), for Sarah to send to staff.
- The RLS tests now check that RBT, scheduler and unlinked logins read nothing in any table and change nothing, and that every table has the admin-only policy.

## Client codes instead of names (owner decision, 2026-12-11)

- **Clients only:** the dashboard stores no client names. Each client is identified by the clinic's code: the first two letters of the first name plus the first two of the last name, e.g. KaLo. When two clients would clash, the first-name part gets longer (KapWi, KoWi). The owner provides the real codes.
- **Staff names stay,** because they aren't health information and the PDFs sent to RBTs need them.
- **"How client names show" no longer applies,** so that setting was removed from the screens.
- **Imports:** the spreadsheet importers match names through a local, gitignored name → code map. Names are never written to the database.
- **This replaces** the brief's client-name display setting, since every view now shows codes.

## Phase 2–3 decisions (owner, 2026-12-11)

- **Usual session times:** 8–12, 1–3 and 3–5. The schedule groups sessions into AM / Midday / PM
  by the time they start (before 12, 12–3, from 3).
- **Madison** is an assistant trainer and RBT, so she takes sessions. The sheet still flags her as
  "Exclude while training"; the `staffNotInTraining` import override clears that.
- **Clinic closures** update weeks already started (draft weeks only). Removing a closure brings
  back the rotation's RBT.
- **Time off** is entered by the administrator, with the staff code set. Codes that block the
  schedule make the person "out": their sessions show as conflicts and the picker skips them.
