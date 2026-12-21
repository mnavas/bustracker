export const dynamic = "force-dynamic";

/** GET /api/health — the container health check and start.js poll this. */
export function GET() {
  return Response.json({ ok: true, app: "bustracker" });
}
