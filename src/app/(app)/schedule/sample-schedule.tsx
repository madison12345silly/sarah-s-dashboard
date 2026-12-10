"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Grid } from "@/components/grid";
import { td, tdFirst, th, thFirst } from "@/components/grid-styles";
import { useConfetti } from "@/components/confetti";
import { cellKey, evaluateWeek, type Assignment, type Out, type Session } from "@/lib/schedule/coverage";
import { time12 } from "@/lib/format";

// Made-up people for the design preview. No real clinic data.
const STAFF = [
  { id: "rowan", name: "Rowan" }, { id: "kai", name: "Kai" }, { id: "lena", name: "Lena" },
  { id: "mira", name: "Mira" }, { id: "noah", name: "Noah" }, { id: "priya", name: "Priya (Float)" },
];
const name = (id: string) => STAFF.find((s) => s.id === id)?.name ?? id;
const BLOCKS = [
  { label: "AM · 8–12", sessions: [
    { id: "avery", client: "Avery L.", start: "08:00", end: "12:00", weekdays: [1, 2, 3, 4, 5] },
    { id: "blake", client: "Blake J.", start: "08:00", end: "12:00", weekdays: [1, 2, 3, 4, 5], home: true },
    { id: "casey", client: "Casey M.", start: "08:00", end: "11:00", weekdays: [1, 3, 5] },
  ] },
  { label: "Midday · 1–3", sessions: [
    { id: "dev", client: "Dev R.", start: "13:00", end: "15:00", weekdays: [1, 2, 3, 4, 5] },
    { id: "emery", client: "Emery S.", start: "13:00", end: "15:00", weekdays: [1, 2, 3, 4] },
  ] },
  { label: "PM · 3–5", sessions: [
    { id: "finn", client: "Finn T.", start: "15:00", end: "17:00", weekdays: [1, 2, 3, 4, 5] },
    { id: "gray", client: "Gray W.", start: "15:00", end: "17:00", weekdays: [2, 3, 4] },
  ] },
];
const SESSIONS: Session[] = BLOCKS.flatMap((b) => b.sessions);
const OUTS: Out[] = [{ staffId: "lena", weekday: 3, reason: "PTO" }, { staffId: "noah", weekday: 5, reason: "Training" }];
const DAYS = ["Mon 12/14", "Tue 12/15", "Wed 12/16", "Thu 12/17", "Fri 12/18"];

const START: Assignment = (() => {
  const a: Assignment = {};
  const plan: Record<string, string[]> = {
    avery: ["kai", "rowan", "rowan", "rowan", "rowan"],
    blake: ["kai", "kai", "kai", "kai", "kai"],
    casey: ["mira", "", "mira", "", ""],
    dev: ["lena", "lena", "lena", "lena", "lena"],
    emery: ["noah", "noah", "noah", "noah", ""],
    finn: ["mira", "mira", "", "mira", "mira"],
    gray: ["", "rowan", "rowan", "rowan", ""],
  };
  for (const [s, days] of Object.entries(plan)) days.forEach((st, i) => (a[cellKey(s, i + 1)] = st || null));
  return a;
})();

export function SampleSchedule() {
  const [assign, setAssign] = useState<Assignment>(START);
  const [editing, setEditing] = useState<string | null>(null);
  const week = useMemo(() => evaluateWeek(SESSIONS, assign, OUTS, name), [assign]);
  const fire = useConfetti();
  const celebrated = useRef(false);
  const pct = Math.round(week.coverage * 100);

  useEffect(() => {
    if (week.coverage === 1 && !celebrated.current) { celebrated.current = true; fire(); }
    if (week.coverage < 1) celebrated.current = false;
  }, [week.coverage, fire]);

  return (
    <div className="flex flex-col gap-4">
      {/* Problems first: the most visible thing on the screen. */}
      <section aria-label="Week status" aria-live="polite" className={`flex flex-wrap items-center gap-x-8 gap-y-3 rounded-lg border-2 bg-surface px-5 py-4 ${week.coverage === 1 ? "border-ok" : "border-danger"}`}>
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-muted">Coverage</p>
          <p className={`font-heading text-4xl font-semibold num ${week.coverage === 1 ? "text-ok" : "text-ink"}`}>{pct}%</p>
          <p className="text-muted num">{week.covered} of {week.scheduled} sessions</p>
        </div>
        {week.coverage === 1 ? (
          <p className="font-heading text-xl font-semibold text-ok">✓ Every session is covered. Nice work! 🎉</p>
        ) : (
          <ul className="flex flex-wrap gap-3">
            <li className="status-missing rounded-md px-3 py-2 font-bold num">⚠ {week.missing} missing coverage</li>
            <li className="status-conflict rounded-md px-3 py-2 font-bold num">⚡ {week.conflicts} conflicts</li>
            <li className="text-muted self-center">Click a flagged cell to pick an RBT.</li>
          </ul>
        )}
        <button type="button" onClick={() => { setAssign(START); setEditing(null); }} className="ml-auto rounded-full border border-field px-4 py-1.5 font-semibold hover:bg-canvas">
          Reset sample
        </button>
      </section>

      <section aria-label="Staff out this week" className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">Out this week:</span>
        {OUTS.map((o) => (
          <span key={o.staffId} className="status-out rounded-md px-2.5 py-1 font-semibold">⊘ {name(o.staffId)} · {DAYS[o.weekday - 1].split(" ")[0]} · {o.reason}</span>
        ))}
      </section>

      <Grid label="Week of December 14 (sample)" maxHeight="none">
        <table className="w-full border-separate border-spacing-0">
          <caption className="sr-only">Sample weekly schedule. Rows are client sessions, columns are weekdays. Arrow keys move between cells; Enter changes the RBT.</caption>
          <thead>
            <tr>
              <th scope="col" className={thFirst}>Client · session</th>
              {DAYS.map((d) => <th key={d} scope="col" className={`${th} min-w-36`}>{d}</th>)}
            </tr>
          </thead>
          {BLOCKS.map((b) => (
            <tbody key={b.label}>
              <tr>
                <th colSpan={6} scope="colgroup" className="sticky left-0 border-b border-line bg-accent-soft px-3 py-1.5 text-left font-heading text-sm font-semibold text-link">{b.label}</th>
              </tr>
              {b.sessions.map((s) => (
                <tr key={s.id}>
                  <th scope="row" className={`${tdFirst} text-left`}>
                    {s.client}
                    <span className="block text-xs font-normal text-muted num">{time12(s.start)}–{time12(s.end)}{"home" in s && s.home ? " · 🏠 Home" : ""}</span>
                  </th>
                  {[1, 2, 3, 4, 5].map((d) => {
                    const key = cellKey(s.id, d);
                    const c = week.cells.get(key)!;
                    if (c.kind === "off") return <td key={d} className={`${td} text-muted`}><span className="sr-only">Not scheduled</span><span aria-hidden>—</span></td>;
                    const out = OUTS.filter((o) => o.weekday === d).map((o) => o.staffId);
                    const look = c.kind === "missing" ? "status-missing" : c.kind === "conflict" ? "status-conflict" : "";
                    return (
                      <td key={d} className={`${td} ${look}`}>
                        {editing === key ? (
                          <select
                            autoFocus
                            aria-label={`RBT for ${s.client} on ${DAYS[d - 1]}`}
                            className="w-full rounded-md border border-field bg-surface px-2 py-1 text-ink"
                            value={assign[key] ?? ""}
                            onChange={(e) => { setAssign({ ...assign, [key]: e.target.value || null }); setEditing(null); }}
                            onBlur={() => setEditing(null)}
                            onKeyDown={(e) => e.key === "Escape" && setEditing(null)}
                          >
                            <option value="">No RBT</option>
                            {STAFF.filter((st) => !out.includes(st.id)).map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
                          </select>
                        ) : (
                          <button type="button" tabIndex={-1} onClick={() => setEditing(key)} className="w-full text-left">
                            {c.kind === "covered" && <span>{name(c.staffId)}</span>}
                            {c.kind === "missing" && <span className="font-bold">⚠ No RBT</span>}
                            {c.kind === "conflict" && (
                              <span className="flex flex-col">
                                <span className="font-bold">⚡ {name(assign[key]!)}</span>
                                <span className="text-xs font-semibold">{c.detail.replace(/^\S+ /, "")}</span>
                              </span>
                            )}
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </Grid>
    </div>
  );
}
