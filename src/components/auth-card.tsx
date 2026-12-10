import type { ReactNode } from "react";
import { theme } from "@/theme";
import { BeachBall, Popsicle, Sun } from "@/components/summer";

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden px-4">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <Sun className="absolute -left-6 -top-6 h-40 w-40 sm:left-[8%] sm:top-[8%] sm:h-52 sm:w-52" />
        <Popsicle flavor="pink" className="absolute bottom-[6%] left-[6%] hidden h-44 w-auto -rotate-12 sm:block" />
        <Popsicle flavor="lime" className="absolute right-[10%] top-[12%] hidden h-36 w-auto rotate-12 md:block" />
        <BeachBall className="absolute -bottom-4 -right-4 h-32 w-32 sm:bottom-[8%] sm:right-[8%] sm:h-40 sm:w-40" />
      </div>
      <div className="relative w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2 font-heading text-xl font-semibold">
          <span aria-hidden className="grid h-9 w-9 place-items-center rounded-lg bg-sunshine text-xl text-glitter-base">
            {theme.logoMark}
          </span>
          {theme.name}
        </div>
        <div className="rounded-lg border border-line bg-surface p-6 shadow-[0_8px_30px_rgb(209_0_122_/_0.12)]">
          <h1 className="mb-4 text-2xl font-semibold">{title}</h1>
          {children}
        </div>
      </div>
    </main>
  );
}
