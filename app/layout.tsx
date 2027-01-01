import type { Metadata, Viewport } from "next";
// Lexend (friendly, very legible) for titles and big numbers, Figtree for reading,
// JetBrains Mono for plates, times and codes. Bundled, not fetched from Google:
// the Docker build has no access to fonts.googleapis.com.
import "@fontsource-variable/lexend";
import "@fontsource-variable/figtree";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { getLang } from "@/lib/lang";

export const metadata: Metadata = {
  title: "BusTracker",
  description: "Self-hosted school-bus tracking, attendance and parent alerts.",
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f1630" };

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang={await getLang()} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
