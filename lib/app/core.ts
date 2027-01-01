/* Shared plumbing for the phone-app API (/api/pair, /api/driver/*, /api/companion/*,
   /api/family/*).
   The apps never talk to the database: they send a device token, the server checks
   it and answers with only what that phone may see (docs/privacy-and-safety.md). */

import crypto from "crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { askedLang, getTx } from "@/lib/lang";

export const API_VERSION = 1;

/** Errors the apps turn into plain sentences (docs/app-api.md). */
export type ErrorCode =
  | "unauthorized" | "invalid" | "not_found" | "expired" | "exists"
  | "unverified" | "wrong_password" | "too_many" | "not_allowed" | "server";

const STATUS: Record<ErrorCode, number> = {
  unauthorized: 401, invalid: 400, not_found: 404, expired: 410, exists: 409,
  unverified: 403, wrong_password: 401, too_many: 429, not_allowed: 403, server: 500,
};

export function fail(code: ErrorCode, message: string) {
  return NextResponse.json({ error: code, message }, { status: STATUS[code] });
}
export const ok = (data: object) => NextResponse.json(data);

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

export const db = () => createAdminClient();

export const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const newToken = () => crypto.randomBytes(24).toString("hex");

/** Short code people can type (K7Q2-M9XD): no look-alike characters. */
export function shortCode(): string {
  const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const raw = Array.from(crypto.randomBytes(8), (b) => A[b % A.length]).join("");
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}
/** Typed codes arrive in any case, with or without the dash. */
export function normalizeCode(v: unknown): string | null {
  const t = String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-Z0-9]{8}$/.test(t) ? `${t.slice(0, 4)}-${t.slice(4)}` : null;
}
export const sixDigits = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");

/** The address phones use, for QR codes and invite links. */
export const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");

// ── Devices ────────────────────────────────────────────────────────────────

export interface DriverDevice { id: string; kind: "driver"; driver_id: string; bus_id: string | null }
export interface MonitorDevice { id: string; kind: "monitor"; monitor_id: string }
export interface GuardianDevice { id: string; kind: "guardian"; guardian_id: string; auth_user_id: string; guardian_ids: string[] }

async function deviceFrom(req: Request) {
  const m = (req.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const { data } = await db()
    .from("device")
    .select("id, kind, driver_id, guardian_id, monitor_id, bus_id, revoked, lang")
    .eq("token_hash", sha256(m[1].trim()))
    .maybeSingle();
  if (!data || data.revoked) return null;
  const lang = await askedLang();   // alerts go out in the language this phone reads
  void db().from("device").update({ last_seen_at: new Date().toISOString(), ...(lang ? { lang } : {}) }).eq("id", data.id).then(() => {});
  return data;
}

export async function driverDevice(req: Request): Promise<DriverDevice | null> {
  const d = await deviceFrom(req);
  if (!d || d.kind !== "driver" || !d.driver_id) return null;
  const { data: drv } = await db().from("driver").select("status").eq("id", d.driver_id).maybeSingle();
  if (!drv || drv.status !== "active") return null;
  return { id: d.id, kind: "driver", driver_id: d.driver_id, bus_id: d.bus_id };
}

/** The companion's phone: the adult who rides with the children. */
export async function monitorDevice(req: Request): Promise<MonitorDevice | null> {
  const d = await deviceFrom(req);
  if (!d || d.kind !== "monitor" || !d.monitor_id) return null;
  const { data: m } = await db().from("monitor").select("status").eq("id", d.monitor_id).maybeSingle();
  return m?.status === "active" ? { id: d.id, kind: "monitor", monitor_id: d.monitor_id } : null;
}

/**
 * A parent's phone. One account may stand behind several guardian rows (the same
 * parent added under two children before 0.2), so the scope is every guardian row
 * with this account.
 */
export async function guardianDevice(req: Request): Promise<GuardianDevice | null> {
  const d = await deviceFrom(req);
  if (!d || d.kind !== "guardian" || !d.guardian_id) return null;
  const { data: g } = await db().from("guardian").select("auth_user_id, status").eq("id", d.guardian_id).maybeSingle();
  if (!g?.auth_user_id || g.status !== "active") return null;
  const { data: rows } = await db().from("guardian").select("id").eq("auth_user_id", g.auth_user_id).eq("status", "active");
  return { id: d.id, kind: "guardian", guardian_id: d.guardian_id, auth_user_id: g.auth_user_id, guardian_ids: (rows ?? []).map((r) => r.id) };
}

export async function issueDevice(row: { kind: "driver" | "guardian" | "monitor"; driver_id?: string; monitor_id?: string; bus_id?: string | null; guardian_id?: string; label?: string | null }) {
  const token = newToken();
  const { data, error } = await db().from("device").insert({ ...row, token_hash: sha256(token) }).select("id").single();
  if (error) throw new Error(error.message);
  return { token, deviceId: data.id as string };
}

// ── Company & time ─────────────────────────────────────────────────────────

export interface Company {
  name: string; contact: string | null; timezone: string;
  approach_radius_m: number; approach_eta_min: number; arrival_radius_m: number;
  arrival_dwell_s: number; position_stale_s: number;
  notify_on_approach: boolean; notify_on_board: boolean; notify_on_drop: boolean; notify_on_run_start: boolean;
  quiet_hours_start: string | null; quiet_hours_end: string | null;
}

/** Days without service, by school: the reason, or null when the bus runs. */
export async function noService(date: string) {
  const tx = await getTx();
  const { data } = await db().from("school_calendar").select("school_id, reason").eq("service_date", date).eq("is_service", false);
  return (schoolId: string): string | null => {
    const d = (data ?? []).find((x) => x.school_id === null || x.school_id === schoolId);
    return d ? d.reason || tx("Sin servicio", "No service") : null;
  };
}

export async function company(): Promise<Company> {
  const { data } = await db().from("company").select("*").limit(1).maybeSingle();
  return {
    name: "BusTracker", contact: null, timezone: "America/Guayaquil",
    approach_radius_m: 800, approach_eta_min: 5, arrival_radius_m: 60, arrival_dwell_s: 15, position_stale_s: 120,
    notify_on_approach: true, notify_on_board: true, notify_on_drop: true, notify_on_run_start: true,
    quiet_hours_start: null, quiet_hours_end: null,
    ...(data ?? {}),
  } as Company;
}

/** Date (YYYY-MM-DD), weekday (0=Sun) and "HH:MM" in the company's time zone. */
export function localNow(tz: string, at = new Date()) {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  const wd = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(at);
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
  return { date, dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(wd), hm };
}

/** Weekday of a YYYY-MM-DD date. */
export const dowOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

// ── Geometry ───────────────────────────────────────────────────────────────

export function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const wkt = (p: { lat: number; lng: number }) => `SRID=4326;POINT(${p.lng} ${p.lat})`;
export const validPoint = (lat: unknown, lng: unknown) =>
  typeof lat === "number" && typeof lng === "number" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

/** Lat/lng for many rows of a *_geo view, by id. */
export async function coords(view: "student_geo" | "school_geo" | "route_stop_geo" | "run_stop_geo", ids: string[]) {
  const out = new Map<string, { lat: number; lng: number }>();
  if (ids.length === 0) return out;
  const { data } = await db().from(view).select("id, lat, lng").in("id", ids);
  for (const r of data ?? []) out.set(r.id, { lat: r.lat, lng: r.lng });
  return out;
}

export const firstName = (n: string) => n.trim().split(/\s+/)[0];
export function maskEmail(e: string | null) {
  if (!e) return null;
  const [u, d] = e.split("@");
  return `${u.slice(0, 2)}${"•".repeat(Math.max(1, Math.min(6, u.length - 2)))}@${d}`;
}
