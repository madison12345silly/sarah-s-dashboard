import type { Metadata } from "next";
import localFont from "next/font/local";
import { theme, themeCssVariables } from "@/theme";
import "./globals.css";

// Fonts are bundled locally (no request to Google). Body: Nunito, rounded and easy to read all day.
// Headings: Fredoka, playful and rounded (proportional digits, so it is never used in tables).
const bodyFont = localFont({
  src: "../../node_modules/@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2",
  weight: "200 1000",
  variable: "--font-body",
  display: "swap",
});
const displayFont = localFont({
  src: "../../node_modules/@fontsource-variable/fredoka/files/fredoka-latin-wght-normal.woff2",
  weight: "300 700",
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: theme.name, template: `%s · ${theme.name}` },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bodyFont.variable} ${displayFont.variable} h-full antialiased`}>
      <head>
        <style>{`:root{${themeCssVariables()}}`}</style>
      </head>
      <body className="min-h-full text-sm">{children}</body>
    </html>
  );
}
