/* Alerts with the page closed (Web Push). The phone's browser gives us an address at
   its maker's push service (Google, Mozilla, Apple or Microsoft); the message is
   encrypted for that browser before it leaves this server, so the push service sees
   that something was sent, not what it says. Needs https: browsers refuse without it. */

import * as webpush from "web-push";
import { APP_URL, db } from "@/lib/app/core";

type Keys = { publicKey: string; privateKey: string };
let cached: Keys | null = null;

/** This server's push identity: made once, kept in the database (so backups carry it). */
export async function vapid(): Promise<Keys> {
  if (cached) return cached;
  const read = async () => (await db().from("server_secret").select("value").eq("name", "vapid").maybeSingle()).data?.value as Keys | undefined;
  let k = await read();
  if (!k) {
    await db().from("server_secret").upsert({ name: "vapid", value: webpush.generateVAPIDKeys() }, { onConflict: "name", ignoreDuplicates: true });
    k = await read();
  }
  if (!k) throw new Error("No push keys");
  return (cached = k);
}

const SERVICES = ["fcm.googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com"];
/** Only the browsers' own push services: a parent can't make this server call other addresses. */
export function pushHostOk(endpoint: string, extra = process.env.PUSH_TEST_HOST): boolean {
  try {
    const u = new URL(endpoint);
    if (extra && u.host === extra) return true;
    return u.protocol === "https:" && !u.port && !u.username && SERVICES.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch { return false; }
}

export interface PushItem { guardian_id: string; title: string; body: string; tag: string; urgent: boolean }

/** Send to every signed-in browser of these guardians. Never throws, never holds up the driver. */
export async function pushAll(items: PushItem[]) {
  try {
    if (!items.length) return;
    const ids = [...new Set(items.map((i) => i.guardian_id))];
    // One account may stand behind several guardian rows: its browsers count for all of them.
    const { data: gs } = await db().from("guardian").select("id, auth_user_id").in("id", ids);
    const users = [...new Set((gs ?? []).map((g) => g.auth_user_id).filter(Boolean))];
    if (!users.length) return;
    const { data: all } = await db().from("guardian").select("id, auth_user_id").in("auth_user_id", users).eq("status", "active");
    const userOf = new Map((all ?? []).map((g) => [g.id, g.auth_user_id as string]));
    const { data: subs } = await db().from("web_push").select("id, endpoint, p256dh, auth, device:device_id!inner(guardian_id, revoked)")
      .in("device.guardian_id", [...userOf.keys()]).eq("device.revoked", false);
    if (!subs?.length) return;
    const keys = await vapid();
    const subject = APP_URL.startsWith("https://") ? APP_URL : "https://github.com/mnavas/bustracker";
    const seen = new Set<string>();
    await Promise.allSettled(items.flatMap((it) => subs
      .filter((s) => userOf.get((s.device as unknown as { guardian_id: string }).guardian_id) === userOf.get(it.guardian_id))
      .filter((s) => { const k = `${s.id}|${it.tag}|${it.title}`; if (seen.has(k)) return false; seen.add(k); return true; })
      .map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ title: it.title, body: it.body, tag: it.tag }),
            { vapidDetails: { subject, ...keys }, TTL: it.urgent ? 4 * 3600 : 600, urgency: "high", timeout: 8000 });
          await db().from("web_push").update({ last_ok_at: new Date().toISOString() }).eq("id", s.id);
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          // The browser cancelled it (page data cleared, permission removed)
          if (code === 404 || code === 410) await db().from("web_push").delete().eq("id", s.id);
          else console.error("push:", code ?? (e as Error).message);
        }
      })));
  } catch (e) { console.error("push:", (e as Error).message); }
}
