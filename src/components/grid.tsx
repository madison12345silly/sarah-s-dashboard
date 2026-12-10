"use client";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Wraps a semantic <table> and makes its cells keyboard-navigable like a spreadsheet:
 * Tab enters the grid once, arrow keys / Home / End / PageUp / PageDown move, Enter opens the row's link.
 * Header row and first column stay put while scrolling (see the sticky classes on th/td).
 */
export function Grid({ label, children, maxHeight = "calc(100vh - 12rem)" }: { label: string; children: ReactNode; maxHeight?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cells = ref.current?.querySelectorAll<HTMLElement>("th, td");
    cells?.forEach((c, i) => c.setAttribute("tabindex", i === 0 ? "0" : "-1"));
  }, [children]);

  function onKeyDown(e: React.KeyboardEvent) {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") return; // let form controls keep their keys
    const cell = (e.target as HTMLElement).closest<HTMLElement>("th, td");
    if (!cell || !ref.current) return;
    const rows = [...ref.current.querySelectorAll("tr")];
    const r = rows.indexOf(cell.parentElement as HTMLTableRowElement);
    const c = [...cell.parentElement!.children].indexOf(cell);
    let nr = r,
      nc = c;
    switch (e.key) {
      case "ArrowDown": nr++; break;
      case "ArrowUp": nr--; break;
      case "ArrowRight": nc++; break;
      case "ArrowLeft": nc--; break;
      case "Home": nc = 0; if (e.ctrlKey) nr = 0; break;
      case "End": nc = Infinity; if (e.ctrlKey) nr = rows.length - 1; break;
      case "PageDown": nr += 10; break;
      case "PageUp": nr -= 10; break;
      case "Enter": {
        if (tag === "A" || tag === "BUTTON") return;
        const inner = cell.querySelector<HTMLElement>("button");
        if (inner) { e.preventDefault(); inner.click(); return; }
        const link = cell.parentElement!.querySelector<HTMLAnchorElement>("a[href]");
        if (link) { e.preventDefault(); link.click(); }
        return;
      }
      default: return;
    }
    e.preventDefault();
    nr = Math.max(0, Math.min(rows.length - 1, nr));
    const rowCells = rows[nr].children;
    const target = rowCells[Math.max(0, Math.min(rowCells.length - 1, nc))] as HTMLElement;
    cell.setAttribute("tabindex", "-1");
    target.setAttribute("tabindex", "0");
    target.focus();
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  return (
    <div
      ref={ref}
      role="region"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="overflow-auto rounded-lg border border-line bg-surface"
      style={{ maxHeight }}
    >
      {children}
    </div>
  );
}
