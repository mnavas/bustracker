import type { Tx } from "@/lib/i18n";
/* A class list pasted from Excel or Google Sheets, or a CSV: rows to children and
   their guardian. Pure: tested in tests/unit. */

export interface RosterRow {
  line: number; student: string; grade: string | null; address: string | null; lat: number | null; lng: number | null; care: string | null;
  guardian: string | null; phone: string | null; email: string | null; problems: string[];
  /** Already higher up in this list. */
  twice: boolean;
}
type Key = Exclude<keyof RosterRow, "line" | "problems" | "twice" | "lat" | "lng"> | "surname" | "coords" | "latitude" | "longitude";

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const HEADERS: [Key, RegExp][] = [
  ["guardian", /representante|familiar|tutor|padre|madre|acudiente|apoderado|guardian|parent/],
  ["phone", /telefono|celular|movil|whatsapp|contacto|phone|mobile|cell|contact/], ["email", /correo|email|e mail|mail/],
  ["coords", /coordenada|ubicacion|gps|mapa|coordinate|location/], ["latitude", /^lat/], ["longitude", /^(lng|lon)/],
  ["address", /direccion|domicilio|sector|barrio|address/], ["care", /alergia|salud|cuidado|medic|observacion|nota|allerg|health|care|notes?$/],
  ["grade", /grado|curso|nivel|ano|paralelo|grade|class|year/], ["surname", /^(apellidos?|surname|last name|family name)$/], ["student", /estudiante|alumno|nino|nombre|student|pupil|name/],
];
export const COLUMNS = (tx: Tx) => tx("Estudiante, Grado, Dirección, Coordenadas, Cuidados, Representante, Teléfono, Correo", "Student, Grade, Address, Coordinates, Care notes, Guardian, Phone, Email");

/** Splits text into cells: tabs (pasted from a sheet), semicolons or commas, with quotes. */
export function cells(text: string): string[][] {
  const head = text.slice(0, (text.indexOf("\n") + 1 || text.length + 1) - 1);
  const sep = head.includes("\t") ? "\t" : head.split(";").length > head.split(",").length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"' && cur === "") q = true;
    else if (c === sep) { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  row.push(cur); rows.push(row);
  return rows.map((r) => r.map((x) => x.replace(/\s+/g, " ").trim())).filter((r) => r.some(Boolean));
}

/** "-2.17, -79.9", with a decimal point, or a Google Maps link holding them. */
export function coordinates(v: string): { lat: number; lng: number } | null {
  const m = v.match(/(-?\d{1,2}\.\d{3,})\s*[,; ]\s*(-?\d{1,3}\.\d{3,})/);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? { lat, lng } : null;
}

export function parseRoster(tx: Tx, text: string): { rows: RosterRow[]; error: string | null } {
  const all = cells(text.replace(/^\ufeff/, ""));
  if (all.length < 2) return { rows: [], error: tx("Pega también la fila de títulos y al menos un estudiante.", "Paste the header row too, and at least one student.") };
  const col = new Map<Key, number>();
  all[0].forEach((h, i) => {
    const p = plain(h);
    const k = HEADERS.find(([key, re]) => !col.has(key) && re.test(p))?.[0];
    if (k) col.set(k, i);
  });
  if (!col.has("student")) return { rows: [], error: tx("No encuentro la columna con el nombre del estudiante. Ponle de título “Estudiante”.", "I can't find the column with the student's name. Title it “Student”.") };
  if (all.length > 501) return { rows: [], error: tx("Son más de 500 filas. Impórtalas por partes.", "That's more than 500 rows. Import them in parts.") };
  const seen = new Set<string>();
  const rows = all.slice(1).map((r, i): RosterRow => {
    const get = (k: Key) => (col.has(k) ? r[col.get(k)!] || null : null);
    const problems: string[] = [];
    let twice = false;
    const student = [get("student"), get("surname")].filter(Boolean).join(" ").slice(0, 120);
    if (!student) problems.push(tx("falta el nombre", "the name is missing"));
    else if (seen.has(plain(student))) { problems.push(tx("repetido en la lista", "repeated in the list")); twice = true; }
    seen.add(plain(student));
    const raw = get("coords") ?? (get("latitude") && get("longitude") ? `${get("latitude")}, ${get("longitude")}` : null);
    const at = raw ? coordinates(raw) : null;
    if (raw && !at) problems.push(tx("no entiendo las coordenadas", "the coordinates can't be read"));
    let email = get("email")?.toLowerCase() ?? null;
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { problems.push(tx("el correo no parece correcto", "the email doesn't look right")); email = null; }
    const guardian = get("guardian");
    if (!guardian && (email || get("phone"))) problems.push(tx("falta el nombre del representante", "the guardian's name is missing"));
    return { line: i + 2, student, grade: get("grade"), address: get("address"), lat: at?.lat ?? null, lng: at?.lng ?? null, care: get("care"), guardian, phone: get("phone"), email, problems, twice };
  });
  return { rows, error: null };
}
/** Rows that can't go in at all; other problems only drop the bad cell. */
export const blocked = (r: RosterRow) => !r.student || r.twice;
export const sameName = (a: string, b: string) => plain(a) === plain(b);
