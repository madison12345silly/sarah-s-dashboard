import type { Role } from "@/lib/auth";

export type NavItem = {
  href: string;
  label: string;
  roles: Role[];
  /** Phase that delivers the screen. Phase 1 items are live. */
  phase: number;
  /** One line shown on the placeholder until the screen exists. */
  summary: string;
  /** Has a design preview page instead of a placeholder. */
  preview?: boolean;
};
/** Phases delivered so far: their screens are live. */
export const LIVE_THROUGH = 3;

export type NavGroup = { label: string; items: NavItem[] };

// The dashboard is for the clinic administrator only (owner decision, 2026-12-11).
const A: Role[] = ["admin"];
const M = A;

export const NAV: NavGroup[] = [
  {
    label: "Operations",
    items: [
      { href: "/dashboard", label: "Dashboard", roles: M, phase: 4, summary: "Weekly operations: coverage, conflicts, workload and the setup checklist." },
      { href: "/coverage", label: "Daily coverage", roles: M, phase: 3, summary: "Who is where in each block today, and which sessions have no RBT." },
      { href: "/schedule", label: "Weekly schedule", roles: M, phase: 1, summary: "Build a week from the A/B template and assign RBTs to each session." },
      { href: "/adjustments", label: "Adjustments", roles: M, phase: 3, summary: "One-off changes to this week's schedule." },
      { href: "/time-off", label: "Staff time off", roles: M, phase: 3, summary: "Staff time off and attendance codes, entered by the administrator." },
      { href: "/calendar", label: "Clinic calendar", roles: M, phase: 3, summary: "Holidays and closures. 2026 dates are already loaded." },
    ],
  },
  {
    label: "Attendance",
    items: [
      { href: "/attendance/clients", label: "Client attendance", roles: M, phase: 5, summary: "Daily entry: every scheduled client listed, one tap per code." },
      { href: "/attendance/staff", label: "Staff attendance", roles: M, phase: 5, summary: "Daily staff codes, shared with time off." },
      { href: "/reports", label: "Reports", roles: M, phase: 5, summary: "Monthly goal reports, calendar grids, client hours and RBT attainment." },
      { href: "/import", label: "Import", roles: M, phase: 5, summary: "Upload an attendance export, preview it and fix errors before saving." },
    ],
  },
  {
    label: "People",
    items: [
      { href: "/staff", label: "Staff", roles: M, phase: 1, summary: "" },
      { href: "/clients", label: "Clients", roles: M, phase: 1, summary: "" },
      { href: "/credentials", label: "Credentials", roles: M, phase: 5, summary: "RBT, BLS and LBA expirations: expired and due in 30, 60 and 90 days." },
    ],
  },
  {
    label: "Admin",
    items: [
      { href: "/admin/users", label: "Users", roles: A, phase: 1, summary: "" },
      { href: "/admin/settings", label: "Settings", roles: A, phase: 1, summary: "" },
      { href: "/admin/codes", label: "Attendance codes", roles: A, phase: 5, summary: "Add, rename, retire codes and change their counting rule." },
    ],
  },
];

export function navFor(role: Role): NavGroup[] {
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => i.roles.includes(role)) })).filter((g) => g.items.length);
}

export function findNavItem(href: string): NavItem | undefined {
  return NAV.flatMap((g) => g.items).find((i) => i.href === href);
}

export function homeFor(): string {
  return "/schedule";
}
