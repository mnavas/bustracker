import { officeTx } from "@/lib/lang";
import { DAY_SHORT } from "@/lib/format";

/** Weekday checkboxes as pills (Mon first). Submits `name` once per ticked day (0=Sun..6=Sat). */
export default async function DayPicker({ name = "days", value, allowed }: { name?: string; value: number[]; allowed?: number[] }) {
  const tx = await officeTx();
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {order
        .filter((d) => !allowed || allowed.includes(d))
        .map((d) => (
          <label key={d} className="bt-check-pill bt-day">
            <input type="checkbox" name={name} value={d} defaultChecked={value.includes(d)} />
            {DAY_SHORT(tx)[d]}
          </label>
        ))}
    </div>
  );
}
