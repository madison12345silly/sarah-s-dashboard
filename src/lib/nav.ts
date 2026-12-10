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
export type NavGroup = { label: string; items: NavItem[] };

const M: Role[] = ["admin", "scheduler"];
const A: Role[] = ["admin"];
const S: Role[] = ["staff"];

export const NAV: NavGroup[] = [
  {
    label: "My work",
    items: [
      { href: "/my-schedule", label: "My schedule", roles: S, phase: 4, summary: "Your sessions for the week, readable on a phone." },
      { href: "/my-time-off", label: "My time off", roles: S, phase: 3, summary: "Your time off and requests, with a form to ask for more." },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/dashboard", label: "Dashboard", roles: M, phase: 4, summary: "Weekly operations: coverage, conflicts, workload and the setup checklist." },
      { href: "/coverage", label: "Daily coverage", roles: M, phase: 3, summary: "Who is where in each block today, and which sessions have no RBT." },
      { href: "/schedule", label: "Weekly schedule", roles: M, phase: 2, preview: true, summary: "Build a week from the A/B template and assign RBTs to each session." },
      { href: "/adjustments", label: "Adjustments", roles: M, phase: 3, summary: "One-off changes to this week's schedule." },
      { href: "/time-off", label: "Staff time off", roles: M, phase: 3, summary: "Time off, requests to approve, and staff attendance codes." },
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

export function homeFor(role: Role): string {
  return role === "staff" ? "/my-schedule" : "/staff";
}
