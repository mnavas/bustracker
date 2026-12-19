import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

/** GET /api/fleet/positions — bus positions + schools for the dashboard map (admin session). */
export async function GET() {
  try {
    await requireUser();
  } catch {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const supa = createAdminClient();
  const [pos, schools, names, company] = await Promise.all([
    supa.rpc("bus_positions"),
    supa.from("school_geo").select("id, lat, lng"),
    supa.from("school").select("id, name"),
    supa.from("company").select("position_stale_s").maybeSingle(),
  ]);
  if (pos.error) return NextResponse.json({ error: pos.error.message }, { status: 500 });
  const nameOf = new Map((names.data ?? []).map((s) => [s.id, s.name]));
  return NextResponse.json({
    positions: pos.data ?? [],
    staleSeconds: company.data?.position_stale_s ?? 120,
    schools: (schools.data ?? []).map((s) => ({ ...s, name: nameOf.get(s.id) ?? "School" })),
  });
}
