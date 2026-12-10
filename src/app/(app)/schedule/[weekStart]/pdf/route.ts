import { requireRole } from "@/lib/auth";
import { loadWeek } from "@/lib/data/schedule";
import { clinicTimeZone } from "@/lib/env";
import { dayHeader, isIsoDate, isoWeekday, longDate, weekDates } from "@/lib/schedule/dates";
import { buildSchedulePdf, staffInWeek, type PdfMode } from "@/lib/schedule/pdf";

// GET /schedule/<monday>/pdf               whole team, one table
// GET /schedule/<monday>/pdf?staff=all     one page per RBT with sessions that week
// GET /schedule/<monday>/pdf?staff=<id>    one RBT
export async function GET(request: Request, { params }: RouteContext<"/schedule/[weekStart]/pdf">) {
  const { weekStart } = await params;
  if (!isIsoDate(weekStart) || isoWeekday(weekStart) !== 1) return new Response("Not found", { status: 404 });
  await requireRole("admin");
  let data: Awaited<ReturnType<typeof loadWeek>>;
  try {
    data = await loadWeek(weekStart);
  } catch {
    return new Response("This week couldn't be loaded. Try again.", { status: 503 });
  }
  if (!data) return new Response("This week hasn't been started yet.", { status: 404 });

  const who = new URL(request.url).searchParams.get("staff") ?? "";
  let mode: PdfMode = { kind: "team" };
  let suffix = "team";
  if (who === "all") {
    mode = { kind: "staff", staffIds: staffInWeek(data.rows, data.staff).map((s) => s.id) };
    suffix = "by-rbt";
  } else if (who) {
    const person = data.staff.find((s) => s.id === who);
    if (!person) return new Response("That RBT wasn't found.", { status: 404 });
    mode = { kind: "staff", staffIds: [person.id] };
    suffix = person.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "rbt";
  }

  const printed = new Date().toLocaleDateString("en-US", { timeZone: clinicTimeZone, month: "long", day: "numeric", year: "numeric" });
  const pdf = await buildSchedulePdf(
    {
      title: `Week of ${longDate(weekStart)}`,
      subtitle: data.week.template?.name ?? "Weekly schedule",
      days: weekDates(weekStart).map(dayHeader),
      printed,
    },
    data.rows,
    data.staff,
    mode,
  );
  return new Response(pdf as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="schedule-${weekStart}-${suffix}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
