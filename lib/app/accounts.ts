/* Parent accounts. The office invites a parent (code / QR / link); the parent picks
   a password; the email is verified with a 6-digit code (when the server can send
   email); then each phone or browser gets its own revocable device token. The
   account itself lives in the auth service, marked role "guardian" — never admin. */

import { getTx } from "@/lib/lang";
import nodemailer from "nodemailer";
import { createClient } from "@supabase/supabase-js";
import { allow, forgive } from "@/lib/app/limit";
import { company, db, firstName, issueDevice, maskEmail, sha256, sixDigits } from "@/lib/app/core";

export const mailReady = () => !!process.env.SMTP_HOST;

export class AccountError extends Error {
  constructor(public code: "invalid" | "expired" | "wrong_password" | "too_many" | "not_allowed" | "server" | "unverified", message: string) { super(message); }
}

type GuardianRow = { id: string; name: string; email: string | null; auth_user_id: string | null; email_verified_at: string | null; status: string };
const G_COLS = "id, name, email, auth_user_id, email_verified_at, status";

// ── Email ──────────────────────────────────────────────────────────────────

const h = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function send(to: string, subject: string, title: string, lines: string[], code: string) {
  const tx = await getTx();
  const port = Number(process.env.SMTP_PORT || 587);
  const t = nodemailer.createTransport({
    host: process.env.SMTP_HOST, port, secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  const c = await company();
  const from = process.env.SMTP_ADMIN_EMAIL || process.env.SMTP_USER || "no-reply@bustracker.local";
  const html = `<!doctype html><html lang="${tx("es", "en")}"><body style="margin:0;background:#f5f3ee;font-family:Helvetica,Arial,sans-serif;color:#141a2b">
  <div style="max-width:460px;margin:0 auto;padding:28px 18px">
    <div style="background:#0f1630;border-radius:16px 16px 0 0;padding:18px 22px;color:#e8ebf5;font-weight:700;font-size:16px">${h(c.name)}<div style="height:6px;background:#f6b900;border-radius:3px;margin-top:14px;width:64px"></div></div>
    <div style="background:#fff;border-radius:0 0 16px 16px;padding:24px 22px">
      <h1 style="font-size:20px;margin:0 0 10px">${h(title)}</h1>
      ${lines.map((l) => `<p style="font-size:15px;line-height:1.5;margin:0 0 10px">${h(l)}</p>`).join("")}
      <div style="font-family:Menlo,monospace;font-size:34px;letter-spacing:8px;font-weight:700;background:#fff1c2;border-radius:12px;padding:14px;text-align:center;margin:16px 0">${code}</div>
      <p style="font-size:13px;color:#66708a;margin:0">${tx("El código vale 20 minutos. Si no lo pediste, ignora este correo.", "The code is valid for 20 minutes. If you didn't ask for it, ignore this email.")}</p>
    </div>
  </div></body></html>`;
  await t.sendMail({
    from: { name: process.env.SMTP_SENDER_NAME || c.name, address: from }, to, subject,
    text: tx(`${title}\n\n${lines.join("\n")}\n\nCódigo: ${code}\n\nEl código vale 20 minutos.`, `${title}\n\n${lines.join("\n")}\n\nCode: ${code}\n\nThe code is valid for 20 minutes.`), html,
  });
}

async function sendCode(g: GuardianRow, purpose: "verify" | "reset") {
  const tx = await getTx();
  if (!g.email) throw new AccountError("invalid", tx("Este familiar no tiene correo registrado. Pide a la empresa que lo agregue.", "This family member has no email on record. Ask the company to add it."));
  // Each code allows 5 guesses, so the number of codes has to be limited too.
  if (!allow(`code:${g.id}`, 5, 3600_000)) throw new AccountError("too_many", tx("Ya pediste varios códigos. Espera una hora o llama a la empresa.", "You already asked for several codes. Wait an hour or call the company."));
  const code = sixDigits();
  await db().from("email_code").update({ used_at: new Date().toISOString() }).eq("guardian_id", g.id).eq("purpose", purpose).is("used_at", null);
  await db().from("email_code").insert({ guardian_id: g.id, purpose, code_hash: sha256(`${g.id}:${code}`) });
  try {
    await send(
      g.email,
      purpose === "verify" ? tx(`Tu código: ${code}`, `Your code: ${code}`) : tx(`Código para tu nueva contraseña: ${code}`, `Code for your new password: ${code}`),
      purpose === "verify" ? tx(`Hola, ${firstName(g.name)}`, `Hello, ${firstName(g.name)}`) : tx("Nueva contraseña", "New password"),
      purpose === "verify" ? [tx("Escribe este código para confirmar tu correo y ver el bus de tus hijos:", "Type this code to confirm your email and see your children's bus:")] : [tx("Escribe este código para elegir una nueva contraseña:", "Type this code to choose a new password:")],
      code,
    );
  } catch {
    throw new AccountError("server", tx("No pudimos enviar el correo. Inténtalo en unos minutos o avisa a la empresa.", "We couldn't send the email. Try in a few minutes or tell the company."));
  }
}

async function checkCode(g: GuardianRow, purpose: "verify" | "reset", code: string) {
  const tx = await getTx();
  const { data: row } = await db().from("email_code")
    .select("id, code_hash, attempts, expires_at")
    .eq("guardian_id", g.id).eq("purpose", purpose).is("used_at", null)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!row || new Date(row.expires_at).getTime() < Date.now()) throw new AccountError("expired", tx("El código venció. Pide uno nuevo.", "The code expired. Ask for a new one."));
  if (row.attempts >= 5) throw new AccountError("too_many", tx("Demasiados intentos. Pide un código nuevo.", "Too many attempts. Ask for a new code."));
  if (row.code_hash !== sha256(`${g.id}:${String(code).replace(/\D/g, "")}`)) {
    await db().from("email_code").update({ attempts: row.attempts + 1 }).eq("id", row.id);
    throw new AccountError("invalid", tx("Ese código no coincide. Revisa el correo más reciente.", "That code doesn't match. Check the most recent email."));
  }
  await db().from("email_code").update({ used_at: new Date().toISOString() }).eq("id", row.id);
}

// ── Invites ────────────────────────────────────────────────────────────────

async function inviteRow(code: string) {
  const tx = await getTx();
  const { data: inv } = await db().from("guardian_invite").select("id, guardian_id, expires_at, used_at").eq("code", code).maybeSingle();
  if (!inv) throw new AccountError("invalid", tx("Ese código de invitación no existe. Revisa que esté bien escrito.", "That invitation code doesn't exist. Check that it's typed correctly."));
  if (inv.used_at || new Date(inv.expires_at).getTime() < Date.now()) throw new AccountError("expired", tx("Esta invitación ya se usó o venció. Pide una nueva a la empresa.", "This invitation was already used or has expired. Ask the company for a new one."));
  const { data: g } = await db().from("guardian").select(G_COLS).eq("id", inv.guardian_id).single();
  if (!g || g.status !== "active") throw new AccountError("not_allowed", tx("Esta invitación ya no es válida. Pide una nueva a la empresa.", "This invitation is no longer valid. Ask the company for a new one."));
  return { inv, g: g as GuardianRow };
}

/** What the sign-up screen shows: company, the parent's name, masked email, children's first names. */
export async function inviteInfo(code: string) {
  const { g } = await inviteRow(code);
  const { data: kids } = await db().from("student_guardian").select("student:student_id(name, status)").eq("guardian_id", g.id);
  const names = (kids ?? []).map((k) => k.student as unknown as { name: string; status: string } | null).filter((s) => s?.status === "active").map((s) => firstName(s!.name));
  const c = await company();
  return {
    company: c.name, name: g.name, email: maskEmail(g.email), children: names,
    has_account: !!g.auth_user_id && !!g.email_verified_at, email_check: mailReady(),
  };
}

/** All guardian rows that share this email (the same parent under several children). */
async function sameParent(email: string) {
  // ilike ignores capitals, but % _ and \\ are wildcards in it: escaped, or "mari_@…" would find María.
  const { data } = await db().from("guardian").select(G_COLS).ilike("email", email.trim().replace(/[\\%_]/g, "\\$&"));
  return (data ?? []) as GuardianRow[];
}

async function linkAccount(g: GuardianRow, userId: string, verified: boolean) {
  const rows = g.email ? await sameParent(g.email) : [g];
  const patch: Record<string, string> = { auth_user_id: userId };
  if (verified) patch.email_verified_at = new Date().toISOString();
  await db().from("guardian").update(patch).in("id", rows.map((r) => r.id));
}

/** Create the account, or set a new password on it (an invite proves who you are). */
async function setPassword(g: GuardianRow, password: string) {
  const tx = await getTx();
  if (password.length < 8) throw new AccountError("invalid", tx("La contraseña necesita al menos 8 caracteres.", "The password needs at least 8 characters."));
  const auth = db().auth.admin;
  const existing = g.auth_user_id ?? (g.email ? (await sameParent(g.email)).find((r) => r.auth_user_id)?.auth_user_id : null) ?? null;
  if (existing) {
    const { error } = await auth.updateUserById(existing, { password });
    if (!error) return existing;
  }
  const { data, error } = await auth.createUser({ email: g.email!, password, email_confirm: true, app_metadata: { role: "guardian" } });
  if (error || !data.user) {
    throw new AccountError("not_allowed", /registered|exists/i.test(error?.message ?? "")
      ? tx("Ese correo ya tiene otra cuenta en este servidor. Pide a la empresa que revise tu correo.", "That email already has another account on this server. Ask the company to check your email.")
      : tx("No pudimos crear la cuenta. Inténtalo de nuevo.", "We couldn't create the account. Try again."));
  }
  return data.user.id;
}

const verifiedAny = async (email: string | null) => !!email && (await sameParent(email)).some((r) => r.email_verified_at && r.auth_user_id);

async function finish(g: GuardianRow, label: string | null) {
  const { token } = await issueDevice({ kind: "guardian", guardian_id: g.id, label });
  return { token, name: g.name };
}

/* A new password for an account that already exists waits here until the emailed code
   proves who is asking (20 minutes, like the code). Lost on a restart: they start again. */
const waiting = new Map<string, { password: string; until: number }>();

/** Step 1 of joining: choose a password. Returns a token, or asks for the emailed code. */
export async function join(code: string, password: string, label: string | null) {
  const tx = await getTx();
  const { inv, g } = await inviteRow(code);
  if (!g.email) throw new AccountError("invalid", tx("Este familiar no tiene correo registrado. Pide a la empresa que lo agregue.", "This family member has no email on record. Ask the company to add it."));
  if (password.length < 8) throw new AccountError("invalid", tx("La contraseña necesita al menos 8 caracteres.", "The password needs at least 8 characters."));
  // An invitation someone else got hold of must not change the password of a working account.
  if (mailReady() && (await verifiedAny(g.email))) {
    const owner = (await sameParent(g.email)).find((r) => r.auth_user_id && r.email_verified_at)!;
    if (!g.auth_user_id) await db().from("guardian").update({ auth_user_id: owner.auth_user_id }).eq("id", g.id);
    for (const [k, v] of waiting) if (v.until < Date.now()) waiting.delete(k);
    waiting.set(inv.id, { password, until: Date.now() + 20 * 60_000 });
    await sendCode({ ...g, auth_user_id: owner.auth_user_id }, "verify");
    return { step: "verify" as const, email: maskEmail(g.email) };
  }
  const userId = await setPassword(g, password);
  if (mailReady()) {
    await linkAccount(g, userId, false);
    await sendCode(g, "verify");
    return { step: "verify" as const, email: maskEmail(g.email) };
  }
  await linkAccount(g, userId, true);
  await db().from("guardian_invite").update({ used_at: new Date().toISOString() }).eq("id", inv.id);
  return { step: "done" as const, ...(await finish(g, label)) };
}

async function guardianByEmail(email: string) {
  const rows = (await sameParent(email)).filter((r) => r.status === "active");
  return rows.find((r) => r.auth_user_id) ?? rows[0] ?? null;
}

/** Step 2: the emailed code (after joining, or after signing in unverified). */
export async function verify(input: { invite?: string; email?: string; code: string }, label: string | null) {
  const tx = await getTx();
  let g: GuardianRow | null = null;
  let inviteId: string | null = null;
  if (input.invite) {
    const r = await inviteRow(input.invite);
    g = r.g; inviteId = r.inv.id;
  } else if (input.email) g = await guardianByEmail(input.email);
  if (!g?.auth_user_id) throw new AccountError("invalid", tx("No encontramos esa cuenta. Empieza desde la invitación.", "We couldn't find that account. Start from the invitation."));
  await checkCode(g, "verify", input.code);
  if (inviteId && waiting.has(inviteId)) {
    await setPassword(g, waiting.get(inviteId)!.password);
    waiting.delete(inviteId);
  }
  await linkAccount(g, g.auth_user_id, true);
  if (inviteId) await db().from("guardian_invite").update({ used_at: new Date().toISOString() }).eq("id", inviteId);
  return finish(g, label);
}

export async function resend(input: { invite?: string; email?: string }) {
  const g = input.invite ? (await inviteRow(input.invite)).g : input.email ? await guardianByEmail(input.email) : null;
  if (g?.auth_user_id && mailReady()) await sendCode(g, "verify");
}

/** Sign in on another phone or browser. */
export async function login(email: string, password: string, label: string | null) {
  const tx = await getTx();
  const key = `login:${email.trim().toLowerCase()}`;
  if (!allow(key, 10, 15 * 60_000)) throw new AccountError("too_many", tx("Demasiados intentos. Espera 15 minutos o usa “Olvidé mi contraseña”.", "Too many attempts. Wait 15 minutes or use “I forgot my password”."));
  const url = process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error || !data.user) throw new AccountError("wrong_password", tx("Correo o contraseña incorrectos.", "Wrong email or password."));
  forgive(key);
  const { data: rows } = await db().from("guardian").select(G_COLS).eq("auth_user_id", data.user.id).eq("status", "active");
  const g = (rows ?? [])[0] as GuardianRow | undefined;
  if (!g) throw new AccountError("not_allowed", tx("Esta cuenta no tiene estudiantes asignados. Pide a la empresa que revise.", "This account has no students assigned. Ask the company to check."));
  if (!(rows ?? []).some((r) => r.email_verified_at)) {
    if (!mailReady()) {
      await linkAccount(g, data.user.id, true);
    } else {
      await sendCode(g, "verify");
      throw new AccountError("unverified", tx("Falta confirmar tu correo: te enviamos un código.", "Your email still has to be confirmed: we sent you a code."));
    }
  }
  return finish(g, label);
}

export async function forgot(email: string) {
  const tx = await getTx();
  if (!mailReady()) throw new AccountError("not_allowed", tx("Este servidor no envía correos. Pide a la empresa una invitación nueva: con ella eliges otra contraseña.", "This server doesn't send emails. Ask the company for a new invitation: with it you choose another password."));
  const g = await guardianByEmail(email);
  if (g?.auth_user_id) await sendCode(g, "reset");
  // Same answer either way: don't reveal which emails exist.
}

export async function reset(email: string, code: string, password: string, label: string | null) {
  const tx = await getTx();
  const g = await guardianByEmail(email);
  if (!g?.auth_user_id) throw new AccountError("invalid", tx("Ese código no coincide. Revisa el correo más reciente.", "That code doesn't match. Check the most recent email."));
  await checkCode(g, "reset", code);
  await setPassword(g, password);
  await linkAccount(g, g.auth_user_id, true);
  return finish(g, label);
}
