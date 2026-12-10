import type { ReactNode } from "react";
import Link from "next/link";
import { SummerScene } from "@/components/summer";

export function PageHeader({ title, description, actions, back }: { title: string; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="glitter on-glitter px-4 py-5 md:px-6">
      {back && (
        <Link href={back.href} className="mb-1 inline-block font-semibold text-white underline-offset-2 hover:underline">
          ← {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          {description && <p className="mt-0.5 text-white/95">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function ButtonLink({ href, children, variant = "primary" }: { href: string; children: ReactNode; variant?: "primary" | "secondary" | "light" }) {
  return (
    <Link href={href} className={buttonClass(variant)}>
      {children}
    </Link>
  );
}

export function buttonClass(variant: "primary" | "secondary" | "danger" | "light" = "primary") {
  const base = "inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-60";
  if (variant === "secondary") return `${base} border border-field bg-surface text-ink hover:bg-canvas`;
  if (variant === "light") return `${base} btn-shimmer bg-white text-link [text-shadow:none] shadow-sm hover:bg-bubblegum/40`;
  if (variant === "danger") return `${base} border border-danger bg-surface text-danger hover:bg-danger-soft`;
  return `${base} btn-shimmer bg-accent text-white shadow-sm hover:bg-accent-hover`;
}

/** Empty states say what to do next, in one line. */
export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-6 rounded-lg border-2 border-dashed border-line-strong bg-surface p-6">
      <SummerScene />
      <div className="flex flex-col items-start gap-3">
        <p className="font-medium">{children}</p>
        {action}
      </div>
    </div>
  );
}

export function ErrorNotice({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded-md border border-danger bg-danger-soft px-3 py-2 text-danger">
      <span className="font-semibold">Error: </span>
      {children}
    </div>
  );
}

export function TableSkeleton({ rows = 8, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading" className="overflow-hidden rounded-lg border border-line bg-surface">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex gap-4 border-b border-line px-3 py-2.5 last:border-0">
          {Array.from({ length: cols }, (_, c) => (
            <div key={c} className="h-4 flex-1 animate-pulse rounded bg-canvas" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "ok" | "warn" | "danger" | "accent"; children: ReactNode }) {
  const tones = {
    neutral: "border-line-strong text-muted",
    ok: "border-ok/40 bg-ok-soft text-ok",
    warn: "border-warn/40 bg-warn-soft text-warn",
    danger: "border-danger/40 bg-danger-soft text-danger",
    accent: "border-link/30 bg-accent-soft text-link",
  };
  return <span className={`inline-flex items-center rounded-full border px-2 py-px text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}
