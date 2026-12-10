"use client";
import { useState, type ReactNode } from "react";

/** Sidebar on desktop; a collapsible menu under the top bar on phones. */
export function SidebarFrame({ brand, children }: { brand: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <aside className="glitter on-glitter md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col ">
      <div className="flex items-center justify-between px-4 py-3 md:py-4">
        {brand}
        <button
          type="button"
          className="rounded-full border-2 border-white/80 px-3 py-1 font-semibold md:hidden"
          aria-expanded={open}
          aria-controls="sidebar-nav"
          onClick={() => setOpen(!open)}
        >
          Menu
        </button>
      </div>
      <div
        id="sidebar-nav"
        // Close the phone menu once a link is chosen.
        onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}
        className={`${open ? "flex" : "hidden"} min-h-0 flex-1 flex-col justify-between gap-6 overflow-y-auto px-2 pb-4 md:flex`}
      >
        {children}
      </div>
    </aside>
  );
}
