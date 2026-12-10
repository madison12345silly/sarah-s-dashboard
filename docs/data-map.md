# Data map: Phase 0 discovery

Sources read on 2026-12-10, live through the Google Sheets API (formulas, validation and conditional formatting included):

| # | Workbook | Tabs | Role |
|---|---|---|---|
| W1 | **3 session day - Current** | 50 (36 hidden) | Scheduling, coverage, dashboards, client hours, RBT attainment |
| W2 | **2026 Client Attendance Tracker** | 10 (1 hidden) | Daily client attendance + reports |
| W3 | **2026 Employee Attendance Tracker** | 10 (1 hidden) | Staff attendance, time off codes, credentials + reports |

W2 and W3 are copies of the same store-bought template ("Ultimate Attendance Tracker", Etsy). In W2 every "Employee" label means **client**.

> **Privacy:** this file is committed, so it contains no client names. The client and staff name-matching tables, and my raw notes, are in `data-import/phase0-name-matching.md` and `data-import/phase0-raw-notes.md`. That folder is gitignored.

---

## 1. Headline findings (read these first)

1. **Conflict detection for Tue–Fri is broken in every week tab.** All five "Conflict" columns (`AF:AJ`) compare *Monday's* columns. A Tuesday or Thursday double-booking is never flagged. This is live today: the 12.14 week has a Float RBT booked with two clients at 3–5pm on both Tue and Thu, and on Thu also marked Unavailable and not working Thursdays per the Staff tab. Every view shows "No conflicts".
2. **The coverage % counts placeholders as covered.** "Filled" means any non-blank cell, so `No Coverage`, `Client Cancelled`, `No Auth` and `Client Out` all count as filled. The dashboard's 96% overstates real coverage.
3. **There are three different "active weeks" at once.** `Dashboard!B3` = 11.16, `Dashboard Pro!K3` = 11.23 (label only), `Employee_View!B4` = 12.14. The tiles, workload and checklist each describe a different week.
4. **The Daily Coverage Center has a hard-coded date (Wed Aug 5).** It shows the Wednesday of the Employee_View week but checks PTO against Aug 5. Its "AM/Midday/PM Coverage" numbers are counts of *idle* staff, not coverage.
5. **"Repeat Below Goal" in both trackers only reads the first ~5,000 log rows.** Its range ends at row 5001 in W2 and 4943 in W3, so recent months are invisible. The Nov 2026 header says **0**, while the table under it lists **3** clients as repeat-below-goal.
6. **The "Counseled" count is always 0.** It counts a separate counseling log (`Q:V`) that is empty. Staff actually type "Yes" into column L, next to a self-sorting list, so those notes attach to whatever client lands on that row next month.
7. **Master A/B rows are tied to Clients rows by position**, while the provider cells are typed in. Rows inserted or deleted in Clients have shifted providers onto the wrong rows. There are `#REF!` rows that still carry staff assignments, and inactive clients that still have providers. Master B is mostly stale (it references 5 staff who have left).
8. **The PTO "Conflict Count" column is always 0.** It looks for dates in the wrong row of the week tab.
9. **There are two different client "attendance %" formulas.** The tracker counts *days* (IN ÷ (IN+OUT)); W1's Client Attendance Monthly counts *hours* (present hrs ÷ counted scheduled hrs). They disagree, and both are labeled "Attendance %".
10. **Times are never entered in either attendance log.** Time In/Out are blank in every row I sampled; arrival and pickup times live in the Notes text ("in at 3:07", no am/pm). All "hours" views in both trackers show 0.
11. **Volumes are smaller than the brief says.** The client log has ~6,975 rows, not ~10k (the grid is just sized for 10,183). The staff log has fewer than ~4,940 rows.
12. **Sessions don't follow the three blocks.** Real sessions include 8–12:30, 8–2, 8–1, 11–2, 12–2, 12–4, 1–5, 2–5 and 5–6pm second sessions. The blocks are display groupings, not the unit of booking.

The full list of bugs is in §6. The app will intentionally **not** reproduce these bugs, so some app numbers will differ from the sheets. §8 lists the reference numbers I captured and the known reasons they will differ.

---

## 2. How the three workbooks connect

```
W2 Client Attendance Tracker                 W3 Employee Attendance Tracker
  Attendance Logs (date, client, code) ──┐     Attendance Logs (date, staff, code)
  Employees List (= clients)             │     Employees List (staff + credentials)
  Menus (client codes, holidays)         │     Menus (staff codes, holidays)  ← separate copy of holidays
                                         │                     ✗ no link to W1
          IMPORTRANGE('Attendance Logs'!B:H)
                                         ▼
W1 3 session day ─ Attendance Import ─► Attendance Detail ─► Client Attendance Monthly
                    Clients!W (alias) ─┘        ▲
  Week tabs (MM.DD.YYYY) ─► Attendance Raw ─────┘  (scheduled hours per client per day, weeks ≥ 2026-08-03)
     ▲   ▲        │
     │   │        ├─► Weekly Client Hours (vs Clients!Z limit)
     │   │        ├─► RBT Attainment (booked vs available) ─ paste values ─► RBT Attainment Log
     │   │        ├─► Employee_View ─ paste ─► Archive_MM_YYYY
     │   │        ├─► Dashboard ─► Dashboard Pro (tiles + checklist)
     │   │        └─► Daily Coverage Center
  Master A / Master B (rotation) + Clients (times, days, service dates)
  Schedule Adjustments (one-offs, second sessions)  PTO_Unavailable (staff out)
```

**Confirmed:** W1's `Attendance Import` is a live `IMPORTRANGE` of W2's `Attendance Logs!B:H`. `Attendance Raw/Detail` and `Client Attendance Monthly` are built from it. W1 **does not** read W3 at all. Staff time off is typed twice: once in `PTO_Unavailable` (W1) and again as codes in W3's logs.

---

## 3. Workbook 1: "3 session day - Current"

### 3.1 Setup tabs

**Staff** (24 rows, `A:Q`). One row per person who can be scheduled.

| Col | Field | Rule / notes |
|---|---|---|
| A | Active? | Yes/No. Inactive staff vanish from views, dashboards and attainment |
| B | Staff | First name only, and the join key everywhere (text). One person uses a short name that differs from W3 |
| C | Role | Only `RBT` and `Float` in use. Formulas also recognise `Training` |
| D–H | Mon–Fri | Works that weekday (Yes/No). Feeds availability and attainment day count |
| I | Can Home? | Not used by any formula |
| J | Max Weekly Hours | Workload "Over Max", attainment baseline |
| K | Notes | e.g. "Summer only" |
| L/M/N | Morning / Midday / Afternoon available | Employee_View: "Unavailable" if No |
| O | On Call Eligible | Employee_View shows "On Call <block>" in open blocks |
| P | Exclude while training | **Not used by any formula** |
| Q | Tricare certified? | **Not used by any formula**. There is no client-side Tricare flag either |

Hard-coded exceptions: one hourly RBT is always "On Call" AM in Employee_View, and their available hours equal their booked hours in RBT Attainment. An `RBT Availability` tab (date, RBT, hours) exists for that person but no formula reads it.

**Clients** (~42 rows, `A:Z`). **One row per session, not per client.** For example, a client with a morning and an afternoon session has two rows: "X" and "X PM".

| Col | Field | Rule |
|---|---|---|
| A | Active? | Gate for masters and dashboard "Active Clients" |
| B | Client | Session label; join key to week tabs, masters and adjustments |
| C/D | Default Start/End | Time values |
| E–I | Mon–Fri | Scheduled that weekday |
| J | Room/Location | `Home` or blank. `Home` drives the 🏠 icon in Employee_View |
| K | Notes | |
| L–U | Mon–Fri start/end override | Used instead of C/D when present |
| V | Session block picker (8-12 / 1-3 / 3-5) | Present but **empty on every row** |
| W | Attendance Log Name | Alias to the W2 client name (dropdown from Attendance Import). **This is the only link between the client lists** |
| X/Y | Service Start / Last Service Date | Week tabs hide the client outside this window |
| Z | Weekly Hour Limit | Weekly Client Hours. "For AM/PM split rows, use the main client row" |

**Lists** (hidden). Column A is the assignment dropdown: staff names *plus status words* `Client Cancelled, Client Out, Clinic Closed, Float, No Auth, No Coverage, Off, On Call, PTO, Training`. Column B is the registry of week tab names (Attendance Raw only reads tabs listed here). It also holds instructions: "Duplicate Week Template → rename MM.DD.YYYY → enter Monday → choose Week A/B → type over a provider for PTO/callouts. Archive old week tabs monthly or quarterly."

### 3.2 Rotation and weekly schedule

**Master A / Master B** (Week A / Week B rotation). One row per Clients row, **matched by row position** (`A6 = IF(Clients!A5="Yes", Clients!B5, "")`). D:H hold typed provider names per weekday. L:Z mirror the times from Clients. Covered Days = count of non-blank D:H. Missing Days = active weekday with a blank provider. Conflict columns are `#REF!`, so the masters have no conflict check.

**Week tabs** (`07.13.2026` … `12.14.2026`; Week Template is the blank original). The tab name is the Monday date. Layouts:
- 07.13–07.27: 36 columns, no second sessions
- 08.03 onward: 45 columns
- 09.21–10.05: 46 columns

The 45-column layout:

| Cols | Field | Rule |
|---|---|---|
| B4 / B5 | Week start, Rotation (Week A/B) | D5:H5 = B4 + 0..4 |
| L2 | Adjustments this week | TEXTJOIN of Schedule Adjustments in Mon–Fri |
| A | Client (session) | Clients row by **position**, shown only if service start ≤ Fri and (Last Service blank → Active, else ≥ Mon) |
| B / C | Default time text / Room | C currently holds typed numbers 1–8 (rooms?) |
| D–H | Provider per day | `Client Out` if an adjustment with reason "Client Out" exists that day, else the rotation provider (Master A/B, matched by client name). **Schedulers type over these cells**; a typed value replaces the formula permanently |
| I | Covered Days | Count of non-blank D:H (status words count) |
| J | Missing Days | Active day, blank provider, **and no adjustment row for that client/date** |
| K | Notes | "Mon cancelled — <rotation provider>" for any adjustment row, including plain time changes |
| L–Z | Start/End/Hours ×5 | Start = adjustment start (if the adjustment has times and reason ≠ Client Cancelled) → else weekday override → else default. Blank if not scheduled that weekday or outside service dates. Hours = (end − start) × 24. Many cells are typed over |
| AA–AE | Active per day | Clients weekday flag, gated by service dates |
| AF–AJ | Conflict per day | Same provider + overlapping times + both active + provider not in {Client Cancelled, Cancelled, No Auth, No Coverage, Off, PTO, Float, On Call}. **Bug: all five columns use Monday's ranges.** Also ignores `Client Out`/`Clinic Closed`/`Training`, PTO and second sessions |
| AK–AQ | Second sessions | From Schedule Adjustments I:M: date, client, start, end, RBT (default = that day's primary provider), hours, status. Status order: `Duplicate second session` → `Check start and end` → `No first session on this date` → `Shorten the first session first` (second start < first end) → `Ready`. Hours count only when Ready |

**Schedule Adjustments**. `B` Date, `C` Client (free text, so some names match nothing), `D/E` Start/End, `F` Reason (mostly blank; special values `Client Out`, `Client Cancelled`, `Scheduled Out`), `I:M` second sessions. Any row for a client/date means "don't count as missing". A row with times means "replace that day's times".

**PTO_Unavailable**. Date, Staff, Start, End, Status ∈ {PTO, Training, Unavailable, Meeting, Schedule Adjustment, Sick, Called Out}, All Day?, Show?, Deduct from hours?, Hours to deduct (always blank), Notes, Conflict Count (broken, always 0). Consumers only read rows 5–190.

### 3.3 Views and dashboards

**Employee_View** (B4 = week tab name). One row per active staff × Mon–Fri cell, listing everything that overlaps each block (AM 8–12, Midday 1–3, PM 3–5). Priority when a block has no session:
1. `Clinic Closed`
2. Visible PTO_Unavailable entry (All Day, or overlapping the block). PTO → "Off <block>", else the status (Sick / Called Out / Unavailable / Training / Meeting / Schedule Adjustment)
3. Staff role Training → "Training"
4. Block or weekday not available → "Unavailable"
5. Role Float → "Float"
6. On-call eligible → "On Call <block>"

A full-day PTO shows "Off". Hours (G) = sum of that staff member's active session hours + Ready second sessions, **even when they are on PTO**. The conflict box reads the hidden `Conflicts` tab, which is empty.

**Dashboard** (hidden, B3 = week). The metrics:
- **Active Clients** = count of Clients rows with Active=Yes. That's session rows (32), not clients, and it ignores service dates.
- **Total Scheduled Client Days** = count of Active=Yes cells.
- **Filled** = active cells with a non-blank provider.
- **Missing** = Total − Filled.
- **Conflict Flags** = count of "Conflict" cells.
- **Missing Coverage List** = per session × day, `Missing` if active and blank. It starts at the week tab's header row (off by one).
- **Staff workload** = active staff, hours from Employee_View (a different week), max from Staff. Status is `Over Max` if over, `None Scheduled` if 0, else `OK`.

**Dashboard Pro** (hidden). Coverage % = Filled ÷ Total. The **weekly setup checklist**:

| Item | Computed status | Manual "Done" |
|---|---|---|
| Week Start Date | week tab B4 = date parsed from tab name → ✓ Correct / ⚠ | — |
| Employee View Dates | Employee_View B8:F8 = Monday..Friday → ✓ / ⚠ | — |
| Staff Outs Reviewed | (checkbox only) | ✓ |
| Client Outs Reviewed | (checkbox only) | ✓ |
| Schedule Adjustments Reviewed | (checkbox only) | ✓ |
| Conflicts | count of "Conflict" → ✓ / ⚠ N | — |
| No Coverage | count of literal "No Coverage" → ✓ / ⚠ N | — |
| Final Employee View | (checkbox only) | ✓ |
| Projected Archived | `Archive_MM_YYYY` contains "PROJECTED - WEEK OF <Month D, YYYY>" | ✓ |

Archive headings are written with the Sunday date (e.g. "WEEK OF DECEMBER 6" for the week of Dec 7), so the Projected Archived check never passes.

**Daily Coverage Center** (hidden). Rows = active staff; columns = blocks 8-12 / 1-3 / 3-5. Each cell shows `PTO` (any visible PTO_Unavailable status overlapping the block), else "Client\nstart–end", else `Available`. The top counts are the number of `Available` cells per block. "Staff out today" is blank. "Training today" is always 0. The Pay Type column is `#REF!`. The date is hard-coded (see §1).

**Weekly Client Hours** (week selector). Per client, with AM/PM rows merged into the main row via alias: booked hours = staffed sessions (provider not a status word, not cancelled) + Ready second sessions. Compared with the `Clients!Z` limit. Shows Remaining and a status: `Over limit` / `At limit` / `Hours available` / `Enter weekly limit`.

**Attendance Raw → Detail → Client Attendance Monthly** (month selector). Raw = scheduled hours per client session per day, from every week tab listed in Lists!B dated between 2026-08-03 and today. When hours are 0 it falls back to the adjustment duration. Detail = Raw rows for the month with the W2 log code (matched by date + `Clients!W` alias). For each row:
- Counted Scheduled = hours, unless the code is Do Not Count *or there is no log entry*
- Present = hours if IN
- Missed = hours if OUT

Monthly per client: Scheduled, Present, Tardies (unique dates), Cancellations (unique OUT dates), Attendance % = Present ÷ Scheduled. Met 90% and Acceptable/Unacceptable use a **hard-coded 90%**. "Second Month Below Goal?" repeats the same calculation for the prior month. Verbal/Written warning date columns are typed by hand.

**RBT Attainment** (week selector + report month):
- **People:** active staff with role RBT, Float or Training.
- **Staff max:** `Staff!J`.
- **Booked:** day hours where provider = person, hours > 0, Active, and not Client Cancelled / Scheduled Out. Plus Ready second sessions. Booked hours count even if the person was out.
- **Available:**
  - Hourly exception person: available = booked.
  - Everyone else: daily share = max ÷ (number of Mon–Fri workdays). Take PTO_Unavailable entries in Mon–Fri for that person where Deduct = Yes, *or* Deduct is blank and status ∈ {PTO, Unavailable, Sick, Called Out}. For each workday, deduct min(daily share, Σ (Hours-to-deduct if numeric, else daily share if All Day, else end − start)). Time out on a non-workday deducts nothing.
  - Available = max(0, Σ daily shares − deductions).
- **Clinic closures are NOT deducted.** The log says to adjust by hand.
- **Team (live week):** Available Σ, Booked Σ, Unfilled = Σ max(0, avail − booked), Attainment = Booked ÷ Available, saved RBT-weeks, rows to review.
- **Monthly (saved):** the same totals over log rows whose Monday falls in the month.
- **RBT Attainment Log:** rows are pasted by hand at week close. Unfilled and Attainment are formulas (attainment can exceed 100%). Status: `Check week, name or booked hours` / `Duplicate week and RBT` / `Enter available hours` / `Saved`. "Update the original row if a saved week needs a correction."

**Archive_MM_YYYY** (07–12/2026): Employee_View output pasted as values, one block per week, headed "PROJECTED - WEEK OF …".

**Conflicts** (hidden): an empty tab with a header. **Dashboard Pro / Dashboard / Daily Coverage Center** are all hidden, so schedulers are working from the visible week tabs and Employee_View.

---

## 4. Workbook 2: "2026 Client Attendance Tracker" (Employee = client)

**Menus.** For each code: Label → Code → enabled (✓/✕) → rule:

| Rule | Codes |
|---|---|
| Count as IN | Present P, Tardy T, Left Early L, After Hours Pickup A, Out AM AM |
| Count as OUT | No Call No Show N, Unexcused U, Vacation V |
| Do Not Count | Doc Appt D, Holiday H, Illness I, Cancel No Cover C, Family Emergency E, No Auth NA, Not Scheduled NS |

These match the brief. The tab also holds the holiday list (date + type: named holiday, Clinic Closed, Thanksgiving Break, Christmas Break; Jul 5 is a Sunday) and non-working days (Sat, Sun). **Logs store the label ("Present"), not the code**, so renaming a label orphans old rows. **Disabling a code (✕) makes its old rows fall out of every count.** The template warns about both.

**Employees List (= clients).** Name, Role (always "Client"), Location (Clinic / In-home), Active/Inactive, Notes (discharge reason + date, e.g. "Cancelled services 6/18 (CareSource)"). ID, start date, manager and work type are empty. 49 rows, ~27 active.

**Attendance Logs** (~6,975 rows). Columns:
- Date, Client, Time In, Time Out (both blank), Total Hours (text "x hrs y minutes"), Log Type (label), Notes
- Helpers: code, hours = MOD(out − in, 1) × 24 (overnight-safe), access 1/2/3 = IN/OUT/DNC, key `date|name`

Workflow: rows are **pre-filled** with date + client for each day, and staff fill in the Log Type. Blank Log Type on a past date = not yet entered. The client dropdown only offers *active* clients. Rows are sorted by client then date for Jan–Aug, and by date then client after that.

**Team Monthly Report.** Rows = **active clients only** (so past months change when someone is discharged). Grid cell = first log matching `date|name`, showing the code or hours. IN days = count(rule IN), OUT days = count(rule OUT), hours likewise. IN vs OUT % text. Role lookup uses approximate MATCH (latent bug).

**Monthly Report** (month, year, goal 90%):
- **Team %** = ΣIN ÷ (ΣIN + ΣOUT), pooled over clients
- **Meeting goal / Below goal**: clients with IN+OUT > 0 and % ≥ / < goal. Clients whose month is all Do Not Count are excluded
- **Repeat below goal**: current < goal AND prior month < goal (both need IN+OUT > 0)
- **Counseled**: count of the counseling log rows for the month with "Yes"
- **Clients Needing Attention** (below goal only): Attendance %, Change = (cur − prior) × 100 pts, Main Reason = most frequent OUT label (ties alphabetical) + the first non-empty note on that label, Prior Month %, Repeat? (prior blank → No), and manual Counseled?/Notes

**Employee Monthly / Annual, Team Annual.** Calendar grids per person: IN/OUT day and hour totals, a count per code, and a list of each day's times and notes. Annual: 12 months from a start month, days or hours, "Show zeros?".

## 5. Workbook 3: "2026 Employee Attendance Tracker"

**Menus.** Staff codes (match the brief; one label typo, "Beraevement"):

| Rule | Codes |
|---|---|
| Count as IN | Present P, Tardy T |
| Count as OUT | Approved Time Off A, Half Day out PM, No Call/No Show NS, Personal Pe, Half Day out AM, Left Early L, Unexcused U |
| Do Not Count | Illness/Dr/Note I, Holiday H, Bereavement B, Family Leave F, Clinic Closed C, Vacation V |

**The same letter means different things in the two sets:**

| Letter | Clients | Staff |
|---|---|---|
| A | After Hours Pickup (IN) | Approved Time Off (OUT) |
| NS | Not Scheduled | No Call/No Show |
| AM | Out AM (IN) | Half Day out AM (OUT) |
| L | Left Early, IN | Left Early, OUT |
| V | Vacation, OUT | Vacation, Do Not Count |

So the two code sets must be completely separate.

**Half days.** For staff, `AM`/`PM` rows count **0.5 IN + 0.5 OUT** (Team Monthly formula: IN = IN rows + 0.5 × half-days; OUT = OUT rows − 0.5 × half-days). The client tracker has no half-day rule.

**Employees List** (credential tracking). Columns:
- RBT Cert # (also holds BCBA cert numbers, or "N/A")
- Date of Hire, Name, Birthday (text "m/d", **no year stored anywhere**), Role
- RBT / BLS / LBA Exp (date, `n/a`, or blank), RBT / BLS / LBA Status, Work Type, Work Status, RBT / BLS / LBA Days Left, Notes (Quit/Fired + date)

Roles: RBT, BT, BCBA, Ops Manager, Lead Trainer, Asst. Trainer, Admin, Facilities Coordinator. 49 rows, ~27 active.

Status formula, in order:
1. Not Active → `Inactive`
2. RBT only: cert # and exp both blank → `Missing`
3. Exp blank → `Missing` (RBT: `Missing Expiration` if a cert # exists)
4. `Expired` (< today) → `Due within 7 days` → `Due within 30 days` → `60` → `90` → `Current`

Days left = exp − today (active only). `n/a` is text, which Sheets treats as greater than any date, so **not-required credentials show "Current"**. Some LBA status cells are typed values rather than formulas. One conditional format rule ("Due within 7 days " with a trailing space) never fires. Two people share a first name; the newer one is stored with a trailing space.

**Monthly KPI.** Same header logic as W2's Monthly Report (main-reason separator " — " with no tie-break), plus:
- **"Attendance rows need review"**: rows with date + name + Log Type filled where the code/rule lookup is blank, i.e. the Log Type isn't an *enabled* menu item. The header counts from row 5 but the list starts at row 9 (the log has a duplicated header block in rows 5–8), so today the header says 1 and the list says none.
- **All Employees detail table**:
  - Scheduled Days = IN + OUT days
  - Days Worked = IN days
  - Attendance % = Worked ÷ Scheduled
  - Met Goal ("No hours recorded" when 0)
  - Approved Days Off = unique dates of Approved Time Off
  - Tardy Days
  - **Call-Out Days = Unexcused + Personal** (No Call/No Show is *not* included)
  - Reasons = joined unique notes
  - Assessment = ≥ 90% (hard-coded) Acceptable/Unacceptable
  - Verbal / Written Warning Given (manual, next to a self-sorting list)

BCBAs, Admin and Facilities have 0 scheduled days (not logged).

---

## 6. Duplicated, unused, contradictory or broken

**Duplicated**
- **Staff list:** in W1 Staff (24, scheduling fields) and in W3 Employees List (49, HR + credentials). They match on first name except one short name. W3 has 7 active people not in Staff, including 2 RBTs hired in Nov with no Staff row.
- **Client list:** in W1 Clients (one row per *session*) and in W2 Employees List (one row per client). They are linked only by `Clients!W`. One mapping is blank, one spelling differs, one W2 surname initial differs, and two W2 clients are Active while W1 says their service ended. See `data-import/phase0-name-matching.md`.
- **Staff time off:** in W1 PTO_Unavailable and in W3 log codes (Approved Time Off, Half Day, Illness…). Nothing reconciles them.
- **Holiday lists:** two copies (W2 Menus, W3 Menus). W1 has none; closures are typed as `Clinic Closed` in week cells.
- **Code → rule mapping:** W1 `Attendance Import!K:L` is a hand-typed copy of W2 Menus that will drift.
- **Counseling / warnings:** in three places. W2 L:M and Q:V; W3 L:M, Q:V and Verbal/Written columns; W1 Verbal/Written Warning Date.

**Unused**
- `Staff!I` Can Home?, `Staff!P` Exclude while training, `Staff!Q` Tricare certified?
- `Clients!V` session block
- `PTO_Unavailable!I` Hours to deduct
- `RBT Availability` tab, `Conflicts` tab, `Schedule Adjustments!A` Week
- In W2/W3: Employee ID, Reporting Manager, Work Type for clients

**Contradictory**
- Client attendance % by days (W2) vs by hours (W1). The goal is editable in W2 but hard-coded to 90% in W1 and in W3's assessment column.
- A client can be Active in W2 after their last service date in W1. Location can be In-home in W2 and blank in W1.
- Staff roles: Float in W1 vs Lead/Asst. Trainer in W3; a BCBA in W3 is listed as an (inactive) RBT in W1.
- "Holiday" is coded for non-holidays: road closures, a staff-training closure, and a date not on the holiday list.
- The holiday lists include weekend dates.

**Broken (the app fixes these, which is why numbers will differ)**
1. Tue–Fri conflict columns reference Monday (§1.1).
2. Coverage counts status words as covered (§1.2).
3. Three different active weeks (§1.3).
4. Daily Coverage Center has a hard-coded date; its counts are idle staff (§1.4).
5. Repeat Below Goal and Main Reason read limited row ranges: W2 header to row 5001, W3 to row 4943 (§1.5).
6. Counseled count reads an empty log; manual notes sit beside a self-sorting list (§1.6).
7. Master rows are positional; there are `#REF!` rows and stale providers (§1.7).
8. PTO Conflict Count is always 0 (§1.8).
9. Team reports list only currently-active clients/staff, so history changes retroactively.
10. Employee_View/attainment count booked hours while the staff member is out. Missing Days treats a time-change adjustment as "not missing".
11. The Projected Archived check never matches (Sunday-dated heading).
12. W3 rows-need-review header and list disagree (different start rows).
13. Credential `n/a` evaluates as Current.
14. PTO consumers stop at row 190; Attendance Raw only sees week tabs registered in Lists!B.
15. Typed-over formulas in week tabs (providers and times) mean the rotation can no longer update those cells. That's intended for providers, but accidental for times and Covered Days on some rows.

---

## 7. Proposed schema (Postgres / Supabase)

Principles:
- Real dates and times everywhere.
- Foreign keys, not name text.
- Every table with client data has RLS on from the first migration.
- Computed numbers come from SQL views/functions.
- Closed weeks and archives are immutable snapshot rows.

### 7.1 People
```
staff                 id, display_name, first_name, last_name, is_active, hire_date, end_date, end_reason,
                      job_title (RBT|BT|BCBA|Ops Manager|Lead Trainer|Asst. Trainer|Admin|Facilities…  → lookup table),
                      schedulable bool, schedule_role (RBT|Float|Training), work_type (full|part),
                      max_weekly_hours numeric, can_home bool, tricare_certified bool, on_call_eligible bool,
                      exclude_while_training bool, availability_mode (standard|hourly_by_date), notes,
                      birthday_month smallint, birthday_day smallint
staff_private         staff_id PK, birth_date, rbt_cert_number           -- admin-only RLS
staff_weekly_availability  staff_id, weekday 1-5, works bool, am bool, midday bool, pm bool
staff_dated_availability   staff_id, date, hours                          -- replaces "RBT Availability" special case
credentials           id, staff_id, type (RBT|BLS|LBA), required bool, number (admin-only via view), expires_on
                      -- status/days_left computed in view credential_status
clients               id, first_name, last_name, is_active, service_start, service_end, end_reason,
                      location (clinic|home), requires_tricare bool, weekly_hour_limit, notes
client_session_slots  id, client_id, label ('AM','PM','' …), default_start time, default_end time,
                      weekdays smallint[] , per-weekday overrides (slot_overrides: slot_id, weekday, start, end),
                      room text, location override, is_active, valid_from, valid_to
profiles              user_id (auth.users), role (admin|scheduler|staff), staff_id null
```

### 7.2 Scheduling
```
rotation_templates    id, name ('Week A','Week B'), is_active
rotation_assignments  template_id, slot_id, weekday, staff_id null, placeholder_status null
schedule_weeks        id, week_start date UNIQUE CHECK (isodow=1), template_id, status (draft|published|closed),
                      created_by, published_at, closed_at, closed_by
sessions              id, week_id, date, client_id, slot_id null, start_time, end_time,
                      staff_id null, assignment_status (assigned|no_coverage|client_out|client_cancelled|
                      no_auth|clinic_closed|scheduled_out), is_second_session bool, source (template|manual|adjustment),
                      room, notes, updated_by, updated_at
schedule_adjustments  id, date, client_id, session_id null, kind (time_change|client_out|client_cancelled|
                      second_session|scheduled_out), start_time, end_time, staff_id null, reason, created_by
week_checklist        week_id, item_key, done bool, done_by, done_at          -- computed status comes from a view
```
"Start a new week" = insert `schedule_weeks` (unique Monday, so an existing week is never overwritten) plus generate `sessions` from template × slots × service dates × clinic calendar. Conflicts and missing coverage are **views over `sessions`**, never stored flags.

### 7.3 Attendance (one model, two code sets)
```
attendance_codes      id, code_set (client|staff), code, label, rule (in|out|dnc), weight_in numeric default 1
                      (0.5 for staff AM/PM half days), blocks_schedule bool, deducts_available bool,
                      sort, retired_at null                     -- rows reference id, so rename/retire never orphans history
client_attendance     id, date, client_id, code_id null, time_in, time_out, notes, entered_by, source(app|import)
                      UNIQUE(client_id, date)                    -- matches sheet behaviour; duplicates surfaced at import
staff_attendance      id, date, staff_id, code_id, start_time null, end_time null, all_day bool,
                      show_on_schedule bool, deduct_override (null|yes|no), hours_override numeric null,
                      request_status (approved|requested|denied), requested_by, decided_by, decided_at, notes, source
clinic_calendar       date PK, kind (holiday|closure), name, closes_clinic bool
settings              attendance_goal numeric (0.90), client_name_display (full|first_last_initial|initials),
                      non_working_weekdays, week_blocks (8-12, 13-15, 15-17)
counseling_log        id, subject_type (client|staff), client_id|staff_id, month, year, counseled bool,
                      action (verbal|written|caregiver_contact|other), action_date, notes, created_by
```
`staff_attendance` replaces both W1 `PTO_Unavailable` and W3's log. The W1 statuses map to staff codes (see Q4). Rows whose code has `blocks_schedule` feed conflicts, coverage and available hours. All rows feed the staff attendance reports.

### 7.4 Snapshots (immutable)
```
rbt_attainment_weeks  week_start, staff_id, staff_max, booked, available, unfilled, attainment,
                      closed_at, closed_by, correction_of null, correction_reason     -- corrections are new rows, never edits
schedule_archives     id, month, week_start, kind (projected|final), payload jsonb, created_at, created_by
audit_log             table, row_id, action, actor, at, diff jsonb (no client names in diff text fields)
```

### 7.5 Views/functions (not stored)

- `v_week_grid`
- `v_conflicts`, covering:
  - double-booked
  - staff out
  - not working that weekday or block
  - over max
  - home session with a non-home staff member
  - Tricare required but staff not certified
  - expired credential
- `v_coverage` (coverage %, missing by client)
- `v_staff_workload`
- `v_daily_coverage(date)`
- `v_employee_week`
- `v_client_hours_week`
- `v_rbt_attainment_live(week)`
- `v_attendance_monthly(code_set, month)` (days-based plus optionally hours-based)
- `v_repeat_below_goal`
- `v_rows_need_review`
- `v_credential_status`

RLS:
- **staff** see only their own sessions and time off, plus the *display name* of clients in their own sessions (through a security-definer view that respects the name-display setting).
- **scheduler** sees everything except `staff_private`.
- **admin** sees everything.

---

## 8. Import vs compute, and baseline numbers

| Data | Import | Compute in app |
|---|---|---|
| Staff (merge W1 Staff + W3 list), credentials, birthdays (m/d only, since no year exists) | ✓ | status, days left |
| Clients (W2 list) + session slots (W1 Clients rows, AM/PM rows → slots of one client) | ✓ | — |
| Rotation A/B (Master A/B), after fixing positional drift | ✓ (with review list) | — |
| Week tabs 07.13–12.14 → `schedule_weeks` + `sessions` (typed values as-is) | ✓ | coverage, conflicts, hours |
| Schedule Adjustments, second sessions | ✓ | statuses |
| PTO_Unavailable + W3 logs → `staff_attendance` (dedupe same person/date) | ✓ | — |
| W2 logs → `client_attendance` (blank Log Type rows skipped, reported) | ✓ | all reports |
| Holidays (union of W2 + W3) | ✓ | — |
| Counseling (W2/W3 col L/M "Yes" + notes, W1 warning dates) | ✓ (best effort, see Q14) | counts |
| RBT Attainment Log | ✓ as closed snapshots | live week, monthly roll-up |
| Archive_07…12_2026 | ✓ as `schedule_archives` payloads | — |
| Dashboards, Employee_View, Daily Coverage, Weekly Client Hours, Attendance Raw/Detail/Monthly, Team/Employee reports | ✗ | ✓ |

**Reference numbers captured today** (the app will be compared against these in later phases; *expected* differences come from the bugs above):

| Source | Number | Expected app difference |
|---|---|---|
| W2 Monthly Report, Nov 2026 | Team 90.9%, meeting 19, below 7, repeat 0, counseled 0 | repeat ≥ 3 (row-limit bug); counseled from log |
| W3 Monthly KPI, Nov 2026 | Team 94.0%, meeting 14, below 3, repeat 0, counseled 0 | same as above |
| W1 Dashboard, week 11.16 | 32 "active clients", 113 scheduled client-days, 108 filled, 5 missing, coverage 95.6% (shown 96%), 0 conflicts | client count drops (sessions → clients); filled drops by every status-word cell |
| W1 RBT Attainment, week 11.30 | Available 422.00, Booked 308.25, Unfilled 113.75, Attainment 73.0%; Nov saved 1877 / 1259 / 624.25 / 67.1% | none expected if inputs match |

---

## 9. Where the brief and the exports differ (I followed the exports)

- **Blocks:** the brief says AM 8–12, Midday 1–3, PM 3–5. Real sessions use many other times (§1.12). I'll keep the three blocks for display and coverage counts and book real start/end times.
- **Clients tab:** it's one row per *session*, not per client (two rows for AM/PM clients). The schema splits clients from session slots.
- **Staff roles:** only RBT/Float in Staff. W3 has 8 job titles.
- **Log volumes:** ~7k (client) and <5k (staff), not ~10k each.
- **Daily Coverage counts:** they count available staff, not coverage.
- **Counseling log:** there's no working counseling log. The real data is manual "Yes"/notes cells and warning-date columns.
- **Attendance %:** there are two definitions (days vs hours).
- **Employee tracker:** has no time-off *requests*. Requests and approvals are new.
- **Stack:** nothing in the exports argues for a different stack, so I'm keeping Next.js + Supabase + Vercel. One cost note: a HIPAA BAA with both Supabase and Vercel requires paid plans and add-ons. Please confirm the clinic is OK with that before real data goes in (I'll cover this in `SECURITY.md`).

---

## 10. Questions for you

Highest-impact first.

1. **Client attendance %: days or hours?**
   - W2 = days, IN ÷ (IN+OUT), editable goal.
   - W1 = hours, present ÷ counted scheduled hours, fixed 90%.

   Which is official for the monthly report, warnings and "repeat below goal"? My proposal: days-based as the official %, with hours shown alongside.
2. **Is the A/B rotation still in use?** Master B is mostly empty and references 5 former staff. Recent week tabs say Week A. Should I import Master B as-is, or start with one template?
3. **Status words in assignment cells:** please confirm the meaning of each:
   - Client Cancelled vs Client Out vs Scheduled Out
   - No Auth
   - Clinic Closed
   - and whether Float / On Call / Off / PTO / Training are ever typed into a *client's* cell (they appear in the dropdown)

   My plan: client cells can only hold a staff member or a client-side status; staff statuses live in staff time off.
4. **One staff time-off record:** how should the W1 statuses map onto W3 staff codes?
   - Proposed:
     - PTO → Approved Time Off (A, OUT)
     - Sick → Illness/Dr/Note (I, DNC)
     - Called Out → Unexcused (U, OUT)
   - Training / Meeting / Unavailable / Schedule Adjustment have no W3 code. Should I add them as Do Not Count staff codes that block the schedule?
   - Should approved PTO automatically create the attendance entry (so staff time off is never typed twice)?
5. **Tricare:** which clients require a Tricare-certified RBT? There's no client field. Can you give me the list, or should I add a flag that schedulers fill in?
6. **Home sessions:** one client is In-home in W2 but has no location in W1. Which is correct? And is "Can Home?" the only home rule?
7. **Rooms:** week tabs have numbers 1–8 in "Room/Location". Are these room numbers you want tracked, and is there a fixed room list?
8. **Hourly / special-case staff:** one RBT is always "On Call" mornings, their available hours equal their booked hours, and a dated-availability tab exists for them. Should I make "hourly, availability by date" a staff setting (proposed) rather than a hard-coded name?
9. **"Exclude while training":** exclude from what? The RBT picker, attainment, coverage counts? Nothing in the sheets uses it today.
10. **Who is schedulable?** Should BCBAs, Admin, Ops and Facilities be in the staff table (for attendance and credentials) but hidden from scheduling? (Proposed: yes, with a `schedulable` flag.) Do they need app logins?
11. **Credentials:** is LBA required only for BCBAs, and RBT only for RBT/BT roles? I'd like "required" to come from the role instead of typing `n/a`. Should "Missing" be a dashboard flag too?
12. **Clinic closures:** should a closure automatically:
    - (a) block scheduling
    - (b) create "Clinic Closed"/"Holiday" Do Not Count entries for everyone scheduled
    - (c) reduce RBT available hours (today that's a manual fix)

    Also: the holiday lists contain weekend dates and non-holiday "Holiday" codes (road closures). Fine to treat those as one-off closures?
13. **Past-month reports:** the sheets drop discharged clients/staff from past months. OK if the app includes anyone with log rows in that month (my proposal)?
14. **Counseling / warnings:** is client "counseling" a caregiver contact or warning letter, i.e. the same idea as staff verbal/written warnings? I'd like one log with an action type. Should I try to import the existing "Yes"/notes cells, knowing some may be on the wrong row?
15. **Week close:** who closes a week, and when? The log allows edits to saved weeks. I'd make closed weeks immutable, with admin-only *correction* rows that keep the original. OK?
16. **Missing coverage:** should a time-change adjustment still count a blank day as missing? (The sheet says no; I think it should say yes.)
17. **Apps Script:** are there any scripts or macros (Extensions → Apps Script), for example for archiving or new-week creation? The API can't show me those.
18. **Historical import start:** the earliest week tab is 07.13.2026 (older layout, no second sessions). Lists mentions 6.29 and 7.06 tabs that no longer exist. Is 07.13 the right start?
19. **Two staff share a first name** (one left, one hired Nov 20), and two new hires have no Staff row. Please confirm the new hires' scheduling settings (days, blocks, max hours, home, Tricare).
20. **Client names:** W2 uses first name + initial. Do you want full legal names stored (needed for "full name" display), or is first + initial the most the app should ever hold?

---

## 11. Not yet verified (will be done by the Phase 6 import dry-run)

- Row-level profiling of both logs: duplicate (person, date) rows, unknown or retired labels, blank codes on past dates, names not in the lists.
- Every historical week tab cell (only 12.07, 12.14, 07.13 and the templates were read in full).
- The full PTO_Unavailable and Schedule Adjustments history (first and last ~30 rows were read).
