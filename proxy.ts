import { NextResponse, type NextRequest } from "next/server";

/**
 * CORS for the phone-app API. The apps send a Bearer device token (never cookies),
 * so any origin may call these routes. Native apps don't need this; their web
 * builds (used for testing) do. Dashboard routes such as /api/fleet are not
 * listed and stay same-origin.
 */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400",
};

export function proxy(req: NextRequest) {
  if (req.method === "OPTIONS") return new NextResponse(null, { status: 204, headers: CORS });
  const res = NextResponse.next();
  for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
  return res;
}

export const config = {
  matcher: ["/api/pair", "/api/health", "/api/driver/:path*", "/api/family/:path*", "/api/companion/:path*"],
};
