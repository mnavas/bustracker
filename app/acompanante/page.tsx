import { getTx } from "@/lib/lang";
import type { Metadata } from "next";
import { LangProvider } from "@/components/lang";
import { getLang } from "@/lib/lang";
import CompanionApp from "@/components/companion/CompanionApp";

export async function generateMetadata(): Promise<Metadata> {
  const tx = await getTx();
  return {
  title: tx("Acompañante · BusTracker", "Companion · BusTracker"),
  description: tx("La lista del recorrido: quién sube y quién baja del bus.", "The run's list: who gets on and off the bus."),
  robots: { index: false },
};
}

/** For the adult who rides with the children. A page, not an app: nothing to install. */
export default async function CompanionPage() {
  return <LangProvider lang={await getLang()}><CompanionApp /></LangProvider>;
}
