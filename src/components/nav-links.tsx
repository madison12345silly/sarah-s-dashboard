"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LIVE_THROUGH, type NavGroup } from "@/lib/nav";

export function NavLinks({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-5">
      {groups.map((g) => (
        <div key={g.label}>
          <h2 className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wide text-white/90">{g.label}</h2>
          <ul className="flex flex-col">
            {g.items.map((i) => {
              const current = path === i.href || path.startsWith(i.href + "/");
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    aria-current={current ? "page" : undefined}
                    className={`flex items-center justify-between rounded-full px-3 py-1.5 ${
                      current ? "bg-white font-bold text-link [text-shadow:none] shadow-sm" : "text-white hover:bg-white/15"
                    }`}
                  >
                    <span>{i.label}</span>
                    {i.phase > LIVE_THROUGH && <span title={i.preview ? "Design preview" : undefined} className={`text-[11px] ${current ? "text-muted" : "text-white/85"}`}>{i.preview ? "Preview" : `Phase ${i.phase}`}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
