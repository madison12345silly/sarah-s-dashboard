// Brand settings. Colors, radius and textures feed CSS variables in the root layout.
//
// Rules this theme keeps (see docs/brief.md → Design):
// - Brand colors decorate the frame (sidebar, header, illustrations, buttons). Work surfaces stay white/pale blush with dark text.
// - Status colors are never brand colors, and every status also has an icon + label and its own pattern,
//   so a problem never blends into the pinks.
// - Text pairs meet WCAG AA (checked): white on button 5.3:1, links 6.0:1, white on glitter base 6.8:1,
//   muted text 6.3:1 on blush, field borders 4.1:1.
export const theme = {
  name: "Sarah's Dashboard",
  /** Path under /public, e.g. "/logo.svg". When null, the mark below is shown in a tile. */
  logo: null as string | null,
  logoMark: "☀",
  /** Seamless textures in /public/theme (regenerate with scripts/theme/make-glitter.py). */
  textures: { glitter: "/theme/glitter.png", sparkles: "/theme/sparkles.png" },
  colors: {
    // Brand
    hotPink: "#ff2d95",
    bubblegum: "#ffb3d9",
    sunshine: "#ffd60a",
    tangerine: "#ff8c1a",
    pool: "#22b8e6",
    lime: "#9be22d",
    // Interactive (darker pinks so white text and links pass AA)
    accent: "#d1007a",        // buttons
    accentHover: "#ad0065",
    link: "#c2006f",          // links, focus ring, current item text
    accentSoft: "#ffe3f1",    // selected rows, hovered rows
    glitterBase: "#b3005f",   // under the glitter texture (white text on top)
    // Work surfaces
    canvas: "#fff6fa",        // pale blush page background
    surface: "#ffffff",
    line: "#f6dceb",
    lineStrong: "#ecc3da",
    field: "#9a7189",         // input and checkbox borders
    ink: "#2a1b2e",
    muted: "#6e5566",
    // Status: meaning only, never decoration, never pink.
    danger: "#b42318",        // missing coverage, conflicts, errors (red + stripes + ⚠)
    dangerSoft: "#fff1ef",
    out: "#3d4a5c",           // staff who are out (slate + hatch)
    outSoft: "#eef1f5",
    warn: "#8a4b00",          // expiring soon, needs review (dark amber)
    warnSoft: "#fff4d6",
    ok: "#067647",            // saved, met goal (green + ✓)
    okSoft: "#e9f9ef",
  },
  radius: { sm: "0.5rem", md: "0.875rem", lg: "1.25rem" },
} as const;

export function themeCssVariables(): string {
  const kebab = (k: string) => k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());
  return [
    ...Object.entries(theme.colors).map(([k, v]) => `--c-${kebab(k)}:${v};`),
    ...Object.entries(theme.radius).map(([k, v]) => `--radius-${k}:${v};`),
    `--tex-glitter:url(${theme.textures.glitter});`,
    `--tex-sparkles:url(${theme.textures.sparkles});`,
  ].join("");
}
