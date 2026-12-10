import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { findNavItem, LIVE_THROUGH } from "@/lib/nav";
import { PageHeader } from "@/components/ui";
import { SummerScene } from "@/components/summer";

// Every nav section that a later phase delivers lands here, so no link is ever a dead end.
export default function SectionPlaceholder({ params }: PageProps<"/[...section]">) {
  return (
    <Suspense fallback={<p className="p-6 text-muted">Loading…</p>}>
      <Placeholder params={params} />
    </Suspense>
  );
}

async function Placeholder({ params }: { params: PageProps<"/[...section]">["params"] }) {
  const { section } = await params;
  const item = findNavItem("/" + section.join("/"));
  if (!item || item.phase <= LIVE_THROUGH) notFound();
  await requireRole(...item.roles);
  return (
    <>
      <PageHeader title={item.label} description={item.summary} />
      <div className="p-4 md:p-6">
        <div className="flex max-w-2xl flex-wrap items-center gap-6 rounded-lg border-2 border-dashed border-line-strong bg-surface p-6">
          <SummerScene />
          <div>
            <p className="font-heading text-lg font-semibold">Coming in Phase {item.phase}</p>
            <p className="mt-1 text-muted">This section is planned and already has its place in the menu.</p>
          </div>
        </div>
      </div>
    </>
  );
}
