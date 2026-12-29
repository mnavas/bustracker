import type { Metadata } from "next";
import CompanionApp from "@/components/companion/CompanionApp";

export const metadata: Metadata = {
  title: "Acompañante · BusTracker",
  description: "La lista del recorrido: quién sube y quién baja del bus.",
  robots: { index: false },
};

/** For the adult who rides with the children. A page, not an app: nothing to install. */
export default function CompanionPage() {
  return <CompanionApp />;
}
