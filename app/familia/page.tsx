import type { Metadata } from "next";
import FamilyApp from "@/components/family/FamilyApp";

export const metadata: Metadata = {
  title: "Bus escolar · BusTracker",
  manifest: "/familia.webmanifest",
  appleWebApp: { capable: true, title: "Bus escolar", statusBarStyle: "black-translucent" },
  icons: { icon: "/favicon.svg", apple: "/icon-192.png" },
  description: "Sigue el bus escolar de tus hijos: dónde va, cuándo llega y avisos al subir y bajar.",
};

/** The parent page: the invite link opens here, and it does everything the parent app does. */
export default function FamiliaPage() {
  return <FamilyApp />;
}
