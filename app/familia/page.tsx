import { getTx } from "@/lib/lang";
import type { Metadata } from "next";
import { LangProvider } from "@/components/lang";
import { getLang } from "@/lib/lang";
import FamilyApp from "@/components/family/FamilyApp";

export async function generateMetadata(): Promise<Metadata> {
  const tx = await getTx();
  return {
  title: tx("Bus escolar · BusTracker", "School bus · BusTracker"),
  manifest: tx("/familia.webmanifest", "/familia.en.webmanifest"),
  appleWebApp: { capable: true, title: tx("Bus escolar", "School bus"), statusBarStyle: "black-translucent" },
  icons: { icon: "/favicon.svg", apple: "/icon-192.png" },
  description: tx("Sigue el bus escolar de tus hijos: dónde va, cuándo llega y avisos al subir y bajar.", "Follow your children's school bus: where it is, when it arrives, and alerts when they get on and off."),
};
}

/** The parent page: the invite link opens here, and it does everything the parent app does. */
export default async function FamiliaPage() {
  return <LangProvider lang={await getLang()}><FamilyApp /></LangProvider>;
}
