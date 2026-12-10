"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Grid } from "@/components/grid";
import { td, tdFirst, th, thFirst } from "@/components/grid-styles";
import { useConfetti } from "@/components/confetti";
import { time12 } from "@/lib/format";
import { BLOCKS, evaluate, pickerOptions, STATUS_LABELS, type SessionInfo, type StaffInfo, type StaffOut } from "@/lib/schedule/rules";
import type { GridRow } from "@/lib/schedule/model";
import type { SaveResult } from "./actions";

type Props = {
  label: string;
  days: string[]; // five column headers
  rows: GridRow[];
  staff: StaffInfo[];
  /** Week mode offers statuses (client cancelled, …); rotation mode doesn't. */
  allowStatuses: boolean;
  readOnly?: boolean;
  /** Staff time off for these days (blocking codes only). */
  outs?: StaffOut[];
  save: (cellId: string, value: string) => Promise<SaveResult>;
};

const valueOf = (s: SessionInfo) => (s.status ? `status:${s.status}` : s.staffId ?? "");

const NO_OUTS: StaffOut[] = [];

export function ScheduleGrid({ label, days, rows, staff, allowStatuses, readOnly, outs = NO_OUTS, save }: Props) {
  // Local copy of every session so problems update the moment a cell changes.
  const [sessions, setSessions] = useState(() => new Map(rows.flatMap((r) => r.cells.filter((c) => c !== null).map((c) => [c!.id, c!.session]))));
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [, startTransition] = useTransition();
  const all = useMemo(() => [...sessions.values()], [sessions]);
  const staffById = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);
  const result = useMemo(() => evaluate(all, staffById, outs), [all, staffById, outs]);
  const fire = useConfetti();
  const celebrated = useRef(false);
  const perfect = result.needed > 0 && result.missing === 0 && result.conflicts === 0;
  const pct = Math.round(result.coverage * 100);

  useEffect(() => {
    if (perfect && !celebrated.current) { celebrated.current = true; fire(); }
    if (!perfect) celebrated.current = false;
  }, [perfect, fire]);

  const nameOf = (id: string) => staffById.get(id)?.name ?? "Unknown RBT";

  function commit(cellId: string, value: string) {
    setEditing(null);
    const before = sessions.get(cellId)!;
    if (valueOf(before) === value) return;
    const next: SessionInfo = value.startsWith("status:")
      ? { ...before, staffId: null, status: value.slice(7) }
      : { ...before, staffId: value || null, status: null };
    setSessions((m) => new Map(m).set(cellId, next));
    setSaving((s) => new Set(s).add(cellId));
    startTransition(async () => {
      const r = await save(cellId, value);
      setSaving((s) => { const n = new Set(s); n.delete(cellId); return n; });
      if (r.ok) setMessage({ tone: "ok", text: "Saved" });
      else {
        setSessions((m) => new Map(m).set(cellId, before)); // put it back
        setMessage({ tone: "error", text: r.message });
      }
    });
  }

  const blocks = BLOCKS.map((b) => ({ ...b, rows: rows.filter((r) => r.block === b.key) })).filter((b) => b.rows.length);
  const hoursRows = [...result.hours.entries()].map(([id, h]) => ({ id, name: nameOf(id), h, max: staffById.get(id)?.maxWeeklyHours ?? null })).sort((a, b) => b.h - a.h);

  return (
    <div className="flex flex-col gap-4">
      {/* Problems first: the most visible thing on the screen. */}
      <section aria-label="Schedule status" aria-live="polite" className={`flex flex-wrap items-center gap-x-8 gap-y-3 rounded-lg border-2 bg-surface px-5 py-4 ${perfect ? "border-ok" : "border-danger"}`}>
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-muted">Coverage</p>
          <p className={`font-heading text-4xl font-semibold num ${perfect ? "text-ok" : "text-ink"}`}>{pct}%</p>
          <p className="text-muted num">{result.assigned} of {result.needed} sessions have an RBT</p>
        </div>
        {perfect ? (
          <p className="font-heading text-xl font-semibold text-ok">✓ Every session is covered, no conflicts. 🎉</p>
        ) : (
          <ul className="flex flex-wrap gap-3">
            <li className="status-missing rounded-md px-3 py-2 font-bold num">⚠ {result.missing} missing coverage</li>
            <li className="status-conflict rounded-md px-3 py-2 font-bold num">⚡ {result.conflicts} conflict{result.conflicts === 1 ? "" : "s"}</li>
            {!readOnly && <li className="self-center text-muted">Click a flagged cell to pick an RBT.</li>}
          </ul>
        )}
        <p role="status" className={`ml-auto min-h-6 font-semibold ${message?.tone === "error" ? "text-danger" : "text-ok"}`}>
          {saving.size ? "Saving…" : message ? (message.tone === "ok" ? `✓ ${message.text}` : `⚠ ${message.text}`) : ""}
        </p>
      </section>

      {!rows.length ? null : (
        <Grid label={label} maxHeight="calc(100vh - 6rem)">
          <table className="w-full border-separate border-spacing-0">
            <caption className="sr-only">
              {label}. Rows are client sessions grouped by block, columns are weekdays. Arrow keys move between cells; Enter changes the RBT.
            </caption>
            <thead>
              <tr>
                <th scope="col" className={thFirst}>Client · session</th>
                {days.map((d) => <th key={d} scope="col" className={`${th} min-w-40`}>{d}</th>)}
              </tr>
            </thead>
            {blocks.map((b) => (
              <tbody key={b.key}>
                <tr>
                  <th colSpan={6} scope="colgroup" className="sticky left-0 border-b border-line bg-accent-soft px-3 py-1.5 text-left font-heading text-sm font-semibold text-link">
                    {b.label} <span className="font-body font-normal text-muted num">· {b.rows.length} session{b.rows.length === 1 ? "" : "s"}</span>
                  </th>
                </tr>
                {b.rows.map((r) => (
                  <tr key={r.key}>
                    <th scope="row" className={`${tdFirst} text-left`}>
                      {r.client}{r.label && <span className="ml-1 font-normal text-muted">{r.label}</span>}
                      <span className="block text-xs font-normal text-muted num">{time12(r.start)}–{time12(r.end)}{r.home ? " · 🏠 Home" : ""}</span>
                    </th>
                    {r.cells.map((cell, i) => {
                      if (!cell) return <td key={i} className={`${td} text-muted`}><span className="sr-only">Not scheduled</span><span aria-hidden>—</span></td>;
                      const s = sessions.get(cell.id)!;
                      const state = result.cells.get(cell.id)!;
                      const look = state.kind === "missing" ? "status-missing" : state.kind === "conflict" ? "status-conflict" : state.kind === "status" ? "bg-canvas" : "";
                      const timeNote = s.start !== r.start || s.end !== r.end ? `${time12(s.start)}–${time12(s.end)}` : null;
                      const where = `${r.client}${r.label ? " " + r.label : ""} on ${days[i]}`;
                      return (
                        <td key={i} className={`${td} ${look} align-top`}>
                          {editing === cell.id ? (
                            <CellPicker
                              session={s}
                              sessions={all}
                              staff={staff}
                              outs={outs}
                              allowStatuses={allowStatuses}
                              label={`RBT for ${where}`}
                              nameOf={nameOf}
                              onCommit={(v) => commit(cell.id, v)}
                              onCancel={() => setEditing(null)}
                            />
                          ) : (
                            <button
                              type="button"
                              tabIndex={-1}
                              disabled={readOnly}
                              onClick={() => setEditing(cell.id)}
                              aria-label={`${where}: ${describe(state, nameOf)}${readOnly ? "" : ". Change"}`}
                              className="w-full text-left disabled:cursor-default"
                            >
                              {state.kind === "covered" && <span>{nameOf(state.staffId)}</span>}
                              {state.kind === "missing" && <span className="font-bold">⚠ No RBT</span>}
                              {state.kind === "status" && <span className="italic text-muted">{STATUS_LABELS[state.status]}</span>}
                              {state.kind === "conflict" && (
                                <span className="flex flex-col">
                                  <span className="font-bold">⚡ {nameOf(state.staffId)}</span>
                                  {state.reasons.map((x) => <span key={x.code} className="text-xs font-semibold">{x.text.replace(nameOf(state.staffId) + " ", "")}</span>)}
                                </span>
                              )}
                              {timeNote && <span className="block text-xs text-muted num">{timeNote}</span>}
                              {saving.has(cell.id) && <span className="block text-xs text-muted">Saving…</span>}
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
      )}

      {hoursRows.length > 0 && (
        <details className="rounded-lg border border-line bg-surface">
          <summary className="cursor-pointer px-4 py-2.5 font-semibold">RBT hours this week ({hoursRows.length} RBTs)</summary>
          <table className="w-full border-separate border-spacing-0">
            <thead>
              <tr>
                <th scope="col" className={th}>RBT</th>
                <th scope="col" className={`${th} text-right`}>Booked</th>
                <th scope="col" className={`${th} text-right`}>Max</th>
                <th scope="col" className={th}><span className="sr-only">Status</span></th>
              </tr>
            </thead>
            <tbody>
              {hoursRows.map((h) => (
                <tr key={h.id}>
                  <td className={td}>{h.name}</td>
                  <td className={`${td} text-right num`}>{round(h.h)}</td>
                  <td className={`${td} text-right num`}>{h.max ?? ""}</td>
                  <td className={td}>{h.max != null && h.h > h.max ? <span className="font-bold text-danger">⚡ Over max</span> : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}

const round = (n: number) => (Math.round(n * 100) / 100).toString();

function describe(state: ReturnType<typeof evaluate>["cells"] extends Map<string, infer C> ? C : never, nameOf: (id: string) => string) {
  if (state.kind === "covered") return nameOf(state.staffId);
  if (state.kind === "missing") return "no RBT, missing coverage";
  if (state.kind === "status") return STATUS_LABELS[state.status];
  return `${nameOf(state.staffId)}, conflict: ${state.reasons.map((r) => r.text).join("; ")}`;
}

/**
 * The cell's dropdown. Mouse picks save at once. Keyboard changes (arrow keys change a closed select's
 * value in some browsers) wait for Enter or leaving the cell, so arrowing through names doesn't save each one.
 */
function CellPicker({
  session, sessions, staff, outs, allowStatuses, label, nameOf, onCommit, onCancel,
}: {
  session: SessionInfo; sessions: SessionInfo[]; staff: StaffInfo[]; outs: StaffOut[]; allowStatuses: boolean; label: string;
  nameOf: (id: string) => string; onCommit: (v: string) => void; onCancel: () => void;
}) {
  const original = valueOf(session);
  const [value, setValue] = useState(original);
  const viaKeys = useRef(false);
  const done = useRef(false); // commit or cancel once; unmounting fires blur too
  const finish = (v: string | null) => {
    if (done.current) return;
    done.current = true;
    if (v === null || v === original) onCancel();
    else onCommit(v);
  };
  const { eligible, unavailable } = useMemo(() => pickerOptions(session, sessions, staff, outs), [session, sessions, staff, outs]);
  const current = session.staffId;
  const currentListed = !current || eligible.some((e) => e.staff.id === current) || unavailable.some((u) => u.staff.id === current);
  const hrs = (h: number) => (h ? ` · ${round(h)} h` : "");

  return (
    <select
      autoFocus
      aria-label={label}
      className="w-full rounded-md border border-field bg-surface px-2 py-1 text-ink"
      value={value}
      onKeyDown={(e) => {
        if (e.key === "Escape") { e.preventDefault(); finish(null); }
        else if (e.key === "Enter") { e.preventDefault(); finish(value); }
        else if (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End" || e.key.length === 1) viaKeys.current = true;
      }}
      onPointerDown={() => (viaKeys.current = false)}
      onChange={(e) => {
        setValue(e.target.value);
        if (!viaKeys.current) finish(e.target.value);
      }}
      onBlur={() => finish(value)}
    >
      <option value="">No RBT (missing)</option>
      {current && !currentListed && <option value={current}>{nameOf(current)} (no longer schedulable)</option>}
      {eligible.length > 0 && (
        <optgroup label="Available">
          {eligible.map((e) => <option key={e.staff.id} value={e.staff.id}>{e.staff.name}{hrs(e.hours)}</option>)}
        </optgroup>
      )}
      {unavailable.length > 0 && (
        <optgroup label="Not available">
          {unavailable.map((u) => (
            // The current RBT stays selectable so the cell can show them; everyone else unavailable can't be picked.
            <option key={u.staff.id} value={u.staff.id} disabled={u.staff.id !== current}>
              {u.staff.name}: {u.reasons[0].text.replace(u.staff.name + " ", "")}
            </option>
          ))}
        </optgroup>
      )}
      {allowStatuses && (
        <optgroup label="No RBT needed">
          {Object.entries(STATUS_LABELS).map(([k, l]) => <option key={k} value={`status:${k}`}>{l}</option>)}
        </optgroup>
      )}
    </select>
  );
}
