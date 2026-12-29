import FleetMap from "@/components/maps/FleetMap";

export const dynamic = "force-dynamic";

export default function MapPage() {
  return (
    <section>
      <div className="bt-page-head bt-in" style={{ marginBottom: 16 }}>
        <div>
          <h1 className="bt-h1">Mapa en vivo</h1>
          <p>Los buses que están reportando y tus colegios. Toca un bus de la lista para ir a él.</p>
        </div>
      </div>
      <FleetMap />
    </section>
  );
}
