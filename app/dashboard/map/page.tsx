import { officeTx } from "@/lib/lang";
import FleetMap from "@/components/maps/FleetMap";

export const dynamic = "force-dynamic";

export default async function MapPage() {
  const tx = await officeTx();
  return (
    <section>
      <div className="bt-page-head bt-in" style={{ marginBottom: 16 }}>
        <div>
          <h1 className="bt-h1">{tx("Mapa en vivo", "Live map")}</h1>
          <p>{tx("Los buses que están reportando y tus colegios. Toca un bus de la lista para ir a él.", "The buses reporting now, and your schools. Tap a bus in the list to go to it.")}</p>
        </div>
      </div>
      <FleetMap />
    </section>
  );
}
