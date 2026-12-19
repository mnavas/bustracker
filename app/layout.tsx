import type { Metadata } from "next";
import { Figtree, JetBrains_Mono, Lexend } from "next/font/google";
import "./globals.css";

// Lexend (friendly, very legible) for titles and big numbers, Figtree for reading,
// JetBrains Mono for plates, times and codes.
const lexend = Lexend({ subsets: ["latin"], variable: "--font-lexend" });
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "BusTracker",
  description: "Self-hosted school-bus tracking, attendance and parent alerts.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${lexend.variable} ${figtree.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
