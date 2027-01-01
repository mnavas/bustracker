import { getTx } from "@/lib/lang";
import type { Tx } from "@/lib/i18n";
import { API_VERSION, body, company, db, fail, guardianDevice, localNow, normalizeCode, ok, type GuardianDevice } from "@/lib/app/core";
import { AccountError, forgot, inviteInfo, join, login, mailReady, resend, reset, verify } from "@/lib/app/accounts";
import { childDay, children, history, live, mayView, plan } from "@/lib/app/family";
import { alert } from "@/lib/app/notify";
import { pushHostOk, vapid } from "@/lib/app/push";
import { familyConfirm } from "@/lib/app/runs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * The parent API, used by the parent app and the /familia page (docs/app-api.md).
 *
 *   GET  invite?code=          sign-up screen data          POST join     { code, password }
 *   POST verify  { invite | email, code }                   POST resend   { invite | email }
 *   POST login   { email, password }                        POST forgot   { email }
 *   POST reset   { email, code, password }                  POST logout
 *   GET  home                  company, parent, children with today's status
 *   GET  live?student_id=      the bus on the child's running routes (+ ETA when riding)
 *   GET  alerts?after=         the alert feed                GET  history?student_id=
 *   GET  absences?student_id=  POST absence { student_id, date, shift, reason?, note? }
 *   POST confirm { student_id, run_id, arrived }   "did they get home?"
 *   GET  push_key              POST push_on { endpoint, p256dh, auth }   POST push_off { endpoint }
 *   POST absence_cancel { id } POST profile { name?, phone? }  POST notify { student_id, on }
 */

type Ctx = { params: Promise<{ action: string }> };

const label = (tx: Tx, b: Record<string, unknown>, req: Request) =>
  (typeof b.device === "string" && b.device.trim() ? b.device : (req.headers.get("user-agent") ?? "").includes("Mozilla") ? tx("Navegador", "Browser") : tx("Teléfono", "Phone")).slice(0, 60);

function accountFail(tx: Tx, e: unknown) {
  if (e instanceof AccountError) return fail(e.code, e.message);
  console.error(e);
  return fail("server", tx("Algo falló en el servidor. Inténtalo de nuevo.", "Something failed on the server. Try again."));
}

export async function GET(req: Request, ctx: Ctx) {
  const tx = await getTx();
  const { action } = await ctx.params;
  const url = new URL(req.url);

  if (action === "invite") {
    const code = normalizeCode(url.searchParams.get("code"));
    if (!code) return fail("invalid", tx("El código de invitación tiene 8 letras y números.", "The invitation code has 8 letters and numbers."));
    try { return ok({ app: "bustracker", apiVersion: API_VERSION, ...(await inviteInfo(code)) }); } catch (e) { return accountFail(tx, e); }
  }
  if (action === "info") {
    const c = await company();
    return ok({ app: "bustracker", apiVersion: API_VERSION, company: c.name, contact: c.contact, email_check: mailReady() });
  }

  const dev = await guardianDevice(req);
  if (!dev) return fail("unauthorized", tx("Tu sesión terminó. Vuelve a entrar.", "Your session ended. Sign in again."));
  const sid = url.searchParams.get("student_id") ?? "";
  const needChild = async () => (sid && (await mayView(dev.guardian_ids, sid)) ? null : fail("not_found", tx("No encontramos a ese estudiante en tu cuenta.", "We couldn't find that student in your account.")));

  switch (action) {
    case "home": return ok(await home(dev));
    case "push_key": return ok({ key: (await vapid()).publicKey });
    case "live": return (await needChild()) ?? ok(await live(sid));
    case "history": return (await needChild()) ?? ok({ history: await history(sid), plan: await plan(sid) });
    case "absences": {
      const denied = await needChild();
      if (denied) return denied;
      const c = await company();
      const { data } = await db().from("absence").select("id, service_date, shift, reason, note, created_at")
        .eq("student_id", sid).gte("service_date", localNow(c.timezone).date).order("service_date");
      return ok({ absences: data ?? [] });
    }
    case "alerts": {
      const after = url.searchParams.get("after");
      let q = db().from("notification").select("id, kind, title, body, student_id, run_id, created_at")
        .in("guardian_id", dev.guardian_ids).order("created_at", { ascending: false }).limit(50);
      if (after) q = q.gt("created_at", after);
      const { data } = await q;
      // The same alert may exist once per guardian row of this parent: show it once.
      const seen = new Set<string>();
      const alerts = (data ?? []).filter((a) => {
        const k = `${a.kind}|${a.student_id}|${a.run_id}|${a.title}|${a.created_at.slice(0, 19)}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      return ok({ alerts });
    }
  }
  return fail("not_found", tx("No existe.", "Not found."));
}

async function home(dev: GuardianDevice) {
  const c = await company();
  const supa = db();
  const [{ data: g }, kids] = await Promise.all([
    supa.from("guardian").select("name, phone, email").eq("id", dev.guardian_id).single(),
    children(dev.guardian_ids),
  ]);
  const days = await Promise.all(kids.map((k) => childDay(k.id, c)));
  const { data: last } = await supa.from("notification").select("created_at").in("guardian_id", dev.guardian_ids).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return {
    app: "bustracker", apiVersion: API_VERSION,
    company: { name: c.name, contact: c.contact },
    parent: g,
    today: localNow(c.timezone).date,
    last_alert_at: last?.created_at ?? null,
    children: kids.map((k, i) => ({ ...k, ...days[i] })),
  };
}

export async function POST(req: Request, ctx: Ctx) {
  const tx = await getTx();
  const { action } = await ctx.params;
  const b = await body<Record<string, unknown>>(req);
  const str = (k: string) => (typeof b[k] === "string" ? (b[k] as string).trim() : "");

  try {
    switch (action) {
      case "join": {
        const code = normalizeCode(b.code);
        if (!code) return fail("invalid", tx("El código de invitación tiene 8 letras y números.", "The invitation code has 8 letters and numbers."));
        return ok(await join(code, String(b.password ?? ""), label(tx, b, req)));
      }
      case "verify": {
        const r = await verify({ invite: normalizeCode(b.invite) ?? undefined, email: str("email") || undefined, code: str("code") }, label(tx, b, req));
        return ok({ step: "done", ...r });
      }
      case "resend":
        await resend({ invite: normalizeCode(b.invite) ?? undefined, email: str("email") || undefined });
        return ok({ sent: true });
      case "login":
        if (!str("email") || !b.password) return fail("invalid", tx("Escribe tu correo y tu contraseña.", "Type your email and your password."));
        return ok({ step: "done", ...(await login(str("email"), String(b.password), label(tx, b, req))) });
      case "forgot":
        if (!str("email")) return fail("invalid", tx("Escribe tu correo.", "Type your email."));
        await forgot(str("email"));
        return ok({ sent: true });
      case "reset":
        return ok({ step: "done", ...(await reset(str("email"), str("code"), String(b.password ?? ""), label(tx, b, req))) });
    }
  } catch (e) {
    return accountFail(tx, e);
  }

  const dev = await guardianDevice(req);
  if (!dev) return fail("unauthorized", tx("Tu sesión terminó. Vuelve a entrar.", "Your session ended. Sign in again."));
  const supa = db();

  switch (action) {
    case "logout":
      await supa.from("web_push").delete().eq("device_id", dev.id);
      await supa.from("device").update({ revoked: true }).eq("id", dev.id);
      return ok({ ok: true });

    case "confirm": {
      const sid = str("student_id");
      if (!(await mayView(dev.guardian_ids, sid))) return fail("not_found", tx("No encontramos a ese estudiante en tu cuenta.", "We couldn't find that student in your account."));
      if (typeof b.arrived !== "boolean") return fail("invalid", tx("Falta la respuesta.", "The answer is missing."));
      if (!(await familyConfirm(str("run_id"), sid, b.arrived, await company()))) return fail("invalid", tx("Ese viaje ya no se puede confirmar.", "That trip can no longer be confirmed."));
      return ok(await home(dev));
    }

    case "push_on": {
      const row = { device_id: dev.id, endpoint: str("endpoint").slice(0, 1000), p256dh: str("p256dh"), auth: str("auth") };
      if (!pushHostOk(row.endpoint) || !/^[\w-]{80,100}=*$/.test(row.p256dh) || !/^[\w-]{16,40}=*$/.test(row.auth)) return fail("invalid", tx("Este navegador no permite avisos.", "This browser doesn't allow alerts."));
      const { error } = await supa.from("web_push").upsert(row, { onConflict: "endpoint" });
      return error ? fail("server", tx("No pudimos activar los avisos. Inténtalo de nuevo.", "We couldn't turn on the alerts. Try again.")) : ok({ on: true });
    }
    case "push_off":
      await supa.from("web_push").delete().eq("device_id", dev.id);
      return ok({ on: false });

    case "profile": {
      const patch: Record<string, string | null> = {};
      if (typeof b.name === "string" && b.name.trim()) patch.name = b.name.trim().slice(0, 80);
      if (typeof b.phone === "string") patch.phone = b.phone.trim().slice(0, 30) || null;
      if (Object.keys(patch).length) await supa.from("guardian").update(patch).in("id", dev.guardian_ids);
      return ok(await home(dev));
    }

    case "notify": {
      const sid = str("student_id");
      if (!(await mayView(dev.guardian_ids, sid))) return fail("not_found", tx("No encontramos a ese estudiante en tu cuenta.", "We couldn't find that student in your account."));
      await supa.from("student_guardian").update({ notify: !!b.on }).eq("student_id", sid).in("guardian_id", dev.guardian_ids);
      return ok(await home(dev));
    }

    case "absence": {
      const sid = str("student_id");
      if (!(await mayView(dev.guardian_ids, sid))) return fail("not_found", tx("No encontramos a ese estudiante en tu cuenta.", "We couldn't find that student in your account."));
      const c = await company();
      const today = localNow(c.timezone).date;
      const date = /^\d{4}-\d{2}-\d{2}$/.test(str("date")) ? str("date") : today;
      if (date < today) return fail("invalid", tx("Solo puedes avisar para hoy o días que vienen.", "You can only tell us about today or days to come."));
      if (date > new Date(Date.now() + 60 * 86400_000).toISOString().slice(0, 10)) return fail("invalid", tx("Avisa con máximo dos meses de anticipación.", "Tell us two months ahead at most."));
      const shift = ["am", "pm", "both"].includes(str("shift")) ? str("shift") : "both";
      const reason = ["sick", "travel", "other"].includes(str("reason")) ? str("reason") : null;
      // Already running legs on that day are too late for the roster; still recorded for the office.
      const { data: dup } = await supa.from("absence").select("id").eq("student_id", sid).eq("service_date", date).eq("shift", shift).maybeSingle();
      if (!dup) {
        const { data: abs, error } = await supa.from("absence").insert({
          student_id: sid, service_date: date, shift, reason, note: str("note").slice(0, 300) || null, reported_by_guardian_id: dev.guardian_id,
        }).select("id").single();
        if (error) return fail("server", tx("No pudimos guardar el aviso. Inténtalo de nuevo.", "We couldn't save the notice. Try again."));
        if (date === today) await applyAbsenceToday(sid, shift, abs.id, today);
        const when = date === today ? tx("hoy", "today") : new Intl.DateTimeFormat(tx("es-EC", "en-US"), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
        const part = shift === "am" ? tx("la ida", "going to school") : shift === "pm" ? tx("el regreso", "going home") : tx("todo el día", "all day");
        await alert("absence_ack", {
          studentIds: [sid], only: dev.guardian_ids,
          text: (n) => ({ title: tx("Aviso recibido", "Notice received"), body: tx(`${n} no viaja ${when} (${part}). El conductor ya lo sabe.`, `${n} isn't riding ${when} (${part}). The driver already knows.`) }),
        });
      }
      const { data } = await supa.from("absence").select("id, service_date, shift, reason, note, created_at").eq("student_id", sid).gte("service_date", today).order("service_date");
      return ok({ absences: data ?? [] });
    }

    case "absence_cancel": {
      const { data: a } = await supa.from("absence").select("id, student_id, service_date, shift").eq("id", str("id")).maybeSingle();
      if (!a || !(await mayView(dev.guardian_ids, a.student_id))) return fail("not_found", tx("Ese aviso ya no existe.", "That notice no longer exists."));
      const c = await company();
      const today = localNow(c.timezone).date;
      // Back on the list only where the bus is still going
      const { data: open } = await supa.from("run").select("id").eq("service_date", a.service_date).in("status", ["planned", "boarding", "active"]);
      if (open?.length) await supa.from("run_stop").update({ status: "pending", exception_id: null, marked_by: null }).eq("exception_id", a.id).eq("status", "absent").in("run_id", open.map((r) => r.id));
      await supa.from("absence").delete().eq("id", a.id);
      const { data } = await supa.from("absence").select("id, service_date, shift, reason, note, created_at").eq("student_id", a.student_id).gte("service_date", today).order("service_date");
      return ok({ absences: data ?? [] });
    }
  }
  return fail("not_found", tx("No existe.", "Not found."));
}

/** Today's runs that already started: take the child off the driver's list now. */
async function applyAbsenceToday(studentId: string, shift: string, absenceId: string, today: string) {
  const supa = db();
  const legs = shift === "am" ? ["to_school"] : shift === "pm" ? ["from_school"] : ["to_school", "from_school"];
  const { data: runs } = await supa.from("run").select("id").eq("service_date", today).in("leg", legs).in("status", ["planned", "boarding", "active"]);
  if (!runs?.length) return;
  await supa.from("run_stop").update({ status: "absent", exception_id: absenceId, marked_by: "guardian" })
    .eq("student_id", studentId).in("run_id", runs.map((r) => r.id)).in("status", ["pending", "approaching"]);
}

