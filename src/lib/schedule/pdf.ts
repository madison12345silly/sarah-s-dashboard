// Printable week schedule as a PDF: one table for the whole team, or one page per RBT.
// Pure (no database, no Node-only APIs) so it runs on any host and can be tested.
// Clients appear only by code; RBTs by display name.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { BLOCKS, STATUS_LABELS, bookedHours, minutes, type SessionInfo, type StaffInfo } from "./rules";
import type { GridRow } from "./model";

export type PdfWeek = { title: string; subtitle: string; days: string[]; printed: string };
export type PdfMode = { kind: "team" } | { kind: "staff"; staffIds: string[] };

const W = 792, H = 612, M = 36; // US Letter, landscape, half-inch margins
const INK = rgb(0.12, 0.1, 0.14), MUTED = rgb(0.38, 0.36, 0.42), LINE = rgb(0.78, 0.76, 0.8);
const BAND = rgb(0.95, 0.93, 0.96), ALERT = rgb(0.65, 0.07, 0.15);

/** Standard PDF fonts cover Latin-1 only: keep that, map curly quotes and dashes, strip other accents. */
export const pdfSafe = (s: string) =>
  s.normalize("NFC").replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-").replace(/[^\x20-\x7e\xa0-\xff]/g, (c) => c.normalize("NFKD").replace(/[^\x20-\x7e]/g, "") || "?");

function fit(text: string, font: PDFFont, size: number, max: number) {
  let t = pdfSafe(text);
  if (font.widthOfTextAtSize(t, size) <= max) return t;
  while (t.length > 1 && font.widthOfTextAtSize(t + "...", size) > max) t = t.slice(0, -1);
  return t + "...";
}

const time12 = (t: string) => {
  const m = minutes(t), h = Math.floor(m / 60) % 24, mm = String(m % 60).padStart(2, "0");
  return `${((h + 11) % 12) + 1}:${mm}${h < 12 ? "a" : "p"}`;
};
const range = (a: string, b: string) => `${time12(a)}-${time12(b)}`;
const hours = (n: number) => `${Math.round(n * 100) / 100} h`;

type Fonts = { reg: PDFFont; bold: PDFFont; ital: PDFFont };

class Writer {
  page!: PDFPage;
  y = 0;
  pages: PDFPage[] = [];
  constructor(private doc: PDFDocument, private f: Fonts, private week: PdfWeek) {}
  newPage(heading: string, sub: string) {
    this.page = this.doc.addPage([W, H]);
    this.pages.push(this.page);
    this.text(heading, M, H - M - 14, 16, this.f.bold);
    this.text(sub, M, H - M - 30, 10, this.f.reg, MUTED);
    this.y = H - M - 46;
  }
  text(t: string, x: number, y: number, size: number, font: PDFFont, color = INK) {
    this.page.drawText(pdfSafe(t), { x, y, size, font, color });
  }
  rect(x: number, y: number, w: number, h: number, fill?: ReturnType<typeof rgb>) {
    this.page.drawRectangle({ x, y, width: w, height: h, color: fill, borderColor: LINE, borderWidth: 0.5 });
  }
  footers() {
    const n = this.pages.length;
    this.pages.forEach((p, i) => {
      const left = pdfSafe(`Confidential: for clinic staff only. Printed ${this.week.printed}.`);
      p.drawText(left, { x: M, y: M - 18, size: 8, font: this.f.reg, color: MUTED });
      const right = `Page ${i + 1} of ${n}`;
      p.drawText(right, { x: W - M - this.f.reg.widthOfTextAtSize(right, 8), y: M - 18, size: 8, font: this.f.reg, color: MUTED });
    });
  }
}

function teamPages(w: Writer, f: Fonts, week: PdfWeek, rows: GridRow[], staff: Map<string, StaffInfo>) {
  const firstW = 150, dayW = (W - 2 * M - firstW) / 5, headH = 20, rowH = 28, bandH = 18;
  const all = rows.flatMap((r) => r.cells.filter((c) => c).map((c) => c!.session));
  const needed = all.filter((s) => !s.status).length, missing = all.filter((s) => !s.status && !s.staffId).length;
  const summary = `${week.subtitle} · ${needed} sessions need an RBT · ${missing ? `${missing} still unassigned` : "all assigned"}`;

  const header = () => {
    w.newPage(week.title, summary);
    w.y -= headH;
    w.rect(M, w.y, firstW, headH, BAND);
    w.text("Client / session", M + 5, w.y + 6, 9, f.bold);
    week.days.forEach((d, i) => {
      const x = M + firstW + i * dayW;
      w.rect(x, w.y, dayW, headH, BAND);
      w.text(d, x + 5, w.y + 6, 9, f.bold);
    });
  };
  header();
  for (const block of BLOCKS) {
    const inBlock = rows.filter((r) => r.block === block.key);
    if (!inBlock.length) continue;
    if (w.y - bandH - rowH < M) header();
    w.y -= bandH;
    w.rect(M, w.y, W - 2 * M, bandH, BAND);
    w.text(`${block.label} sessions`, M + 5, w.y + 5, 9, f.bold, MUTED);
    for (const r of inBlock) {
      if (w.y - rowH < M) header();
      w.y -= rowH;
      w.rect(M, w.y, firstW, rowH);
      w.text(fit(r.client, f.bold, 10, firstW - 10), M + 5, w.y + 15, 10, f.bold);
      const meta = [r.label, range(r.start, r.end), r.home ? "home" : ""].filter(Boolean).join(" · ");
      w.text(fit(meta, f.reg, 8, firstW - 10), M + 5, w.y + 5, 8, f.reg, MUTED);
      r.cells.forEach((c, i) => {
        const x = M + firstW + i * dayW, max = dayW - 10;
        w.rect(x, w.y, dayW, rowH);
        if (!c) return w.text("-", x + 5, w.y + 11, 9, f.reg, LINE);
        const s = c.session;
        if (s.status) w.text(fit(STATUS_LABELS[s.status] ?? s.status, f.ital, 9, max), x + 5, w.y + 15, 9, f.ital, MUTED);
        else if (!s.staffId) w.text("NEEDS RBT", x + 5, w.y + 15, 9, f.bold, ALERT);
        else w.text(fit(staff.get(s.staffId)?.name ?? "Former staff", f.reg, 10, max), x + 5, w.y + 15, 10, f.reg);
        if (s.start !== r.start || s.end !== r.end) w.text(range(s.start, s.end), x + 5, w.y + 5, 8, f.reg, MUTED);
      });
    }
  }
}

function staffPages(w: Writer, f: Fonts, week: PdfWeek, rows: GridRow[], staff: Map<string, StaffInfo>, ids: string[]) {
  const cols = [{ t: "Day", w: 130 }, { t: "Time", w: 130 }, { t: "Client", w: 120 }, { t: "Session", w: 160 }, { t: "Location", w: W - 2 * M - 540 }];
  const rowH = 20;
  const mine = (id: string) =>
    rows.flatMap((r) => r.cells.map((c, i) => (c && c.session.staffId === id && !c.session.status ? { r, s: c.session, day: i } : null)))
      .filter((x): x is { r: GridRow; s: SessionInfo; day: number } => !!x)
      .sort((a, b) => a.day - b.day || a.s.start.localeCompare(b.s.start));
  const booked = bookedHours(rows.flatMap((r) => r.cells.filter((c) => c).map((c) => c!.session)));
  for (const id of ids) {
    const person = staff.get(id);
    if (!person) continue;
    const list = mine(id);
    const head = () => {
      w.newPage(`${person.name}: ${week.title}`, `${week.subtitle} · ${list.length} ${list.length === 1 ? "session" : "sessions"} · ${hours(booked.get(id) ?? 0)}`);
      w.y -= rowH;
      let x = M;
      for (const c of cols) { w.rect(x, w.y, c.w, rowH, BAND); w.text(c.t, x + 5, w.y + 6, 9, f.bold); x += c.w; }
    };
    head();
    if (!list.length) { w.y -= rowH; w.text("No sessions this week.", M + 5, w.y + 6, 10, f.ital, MUTED); continue; }
    let lastDay = -1;
    for (const { r, s, day } of list) {
      if (w.y - rowH < M) { head(); lastDay = -1; }
      w.y -= rowH;
      const cells = [day === lastDay ? "" : week.days[day], range(s.start, s.end), r.client, r.label, s.location === "home" ? "Home" : "Clinic"];
      lastDay = day;
      let x = M;
      cells.forEach((t, i) => {
        w.rect(x, w.y, cols[i].w, rowH);
        const font = i === 0 || i === 2 ? f.bold : f.reg;
        w.text(fit(t, font, 10, cols[i].w - 10), x + 5, w.y + 6, 10, font);
        x += cols[i].w;
      });
    }
  }
}

export async function buildSchedulePdf(week: PdfWeek, rows: GridRow[], staffList: StaffInfo[], mode: PdfMode): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(pdfSafe(week.title));
  doc.setCreator("Sarah's Dashboard");
  const f = { reg: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold), ital: await doc.embedFont(StandardFonts.HelveticaOblique) };
  const staff = new Map(staffList.map((s) => [s.id, s]));
  const w = new Writer(doc, f, week);
  if (mode.kind === "team") teamPages(w, f, week, rows, staff);
  else staffPages(w, f, week, rows, staff, mode.staffIds);
  if (!w.pages.length) w.newPage(week.title, "No RBTs have sessions this week.");
  w.footers();
  return doc.save();
}

/** RBTs with at least one session this week, by name. */
export function staffInWeek(rows: GridRow[], staffList: StaffInfo[]) {
  const ids = new Set(rows.flatMap((r) => r.cells.map((c) => (c && !c.session.status ? c.session.staffId : null))).filter(Boolean));
  return staffList.filter((s) => ids.has(s.id)).sort((a, b) => a.name.localeCompare(b.name));
}
