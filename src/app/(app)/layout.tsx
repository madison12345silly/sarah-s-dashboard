import { Suspense } from "react";
import Link from "next/link";
import { theme } from "@/theme";
import { getCurrentUser } from "@/lib/auth";
import { navFor } from "@/lib/nav";
import { NavLinks } from "@/components/nav-links";
import { SidebarFrame } from "@/components/sidebar-frame";
import { signOut } from "@/app/actions/auth";

const ROLE_LABEL = { admin: "Admin", scheduler: "Scheduler", staff: "Staff" } as const;

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <SidebarFrame brand={<Brand />}>
        <Suspense fallback={<NavSkeleton />}>
          <SideNav />
        </Suspense>
      </SidebarFrame>
      <main id="main" className="min-w-0 flex-1">
        {children}
      </main>
    </div>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 font-semibold">
      {theme.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={theme.logo} alt="" className="h-7 w-7" />
      ) : (
        <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-sunshine text-lg text-glitter-base [text-shadow:none] shadow-sm">
          {theme.logoMark}
        </span>
      )}
      <span className="font-heading text-lg">{theme.name}</span>
    </Link>
  );
}

async function SideNav() {
  const user = await getCurrentUser();
  return (
    <>
      <NavLinks groups={navFor(user.role)} />
      <div className="border-t border-white/30 px-3 pt-3">
        <p className="truncate font-medium" title={user.email}>
          {user.email}
        </p>
        <p className="text-white/90">{ROLE_LABEL[user.role]}</p>
        <form action={signOut} className="mt-2">
          <button className="font-semibold text-white underline underline-offset-2">Sign out</button>
        </form>
      </div>
    </>
  );
}

function NavSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading menu" className="flex flex-col gap-2 px-3">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="h-5 animate-pulse rounded-full bg-white/20" />
      ))}
    </div>
  );
}
