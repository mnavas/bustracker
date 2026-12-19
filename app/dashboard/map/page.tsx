import FleetMap from "@/components/maps/FleetMap";

export const dynamic = "force-dynamic";

export default function MapPage() {
  return (
    <section>
      <div className="bt-page-head bt-in" style={{ marginBottom: 16 }}>
        <div>
          <h1 className="bt-h1">Live map</h1>
          <p>Every bus that&apos;s reporting, and your schools. Click a bus in the list to jump to it.</p>
        </div>
      </div>
      <FleetMap />
    </section>
  );
}
