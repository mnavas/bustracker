import { Icon, type IconName } from "@/components/brand";

export default function Placeholder({
  title,
  version,
  intro,
  features,
}: {
  title: string;
  version: string;
  intro: string;
  features: { icon: IconName; title: string; text: string }[];
}) {
  return (
    <section>
      <div className="bt-page-head bt-in">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <h1 className="bt-h1">{title}</h1>
            <span className="bt-chip yellow">Coming in {version}</span>
          </div>
          <p>{intro}</p>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 14 }}>
        {features.map((f, i) => (
          <div key={f.title} className={`bt-card bt-card-pad bt-in bt-in-${Math.min(i + 1, 5)}`} style={{ borderStyle: "dashed" }}>
            <span className="bt-tile yellow"><Icon name={f.icon} size={19} /></span>
            <div style={{ fontWeight: 700, marginTop: 12 }}>{f.title}</div>
            <div className="bt-muted" style={{ fontSize: 13.5, marginTop: 4, lineHeight: 1.5 }}>{f.text}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
