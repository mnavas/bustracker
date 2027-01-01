import test from "node:test";
import assert from "node:assert/strict";
import { addDays, cell, confirmedShare, csv, day, lateBy, outcome, tally, type StopRow } from "../lib/reports";
import { blocked, cells, coordinates, parseRoster } from "../lib/roster";
import { makeTx, langFrom } from "../lib/i18n";
import { allow, forgive } from "../lib/app/limit";

const tx = makeTx("es");
const stop = (p: Partial<StopRow>): StopRow => ({ status: "pending", marked_by: null, boarded_at: null, dropped_at: null, ...p });

test("only a person's mark counts as confirmed", () => {
  assert.equal(outcome("from_school", "completed", stop({ status: "dropped", marked_by: "gps", boarded_at: "x" })), "gps");
  for (const by of ["driver", "monitor", "guardian"]) assert.equal(outcome("from_school", "completed", stop({ status: "dropped", marked_by: by })), "confirmed");
  assert.equal(outcome("to_school", "completed", stop({ status: "onboard", marked_by: "gps" })), "gps");
});

test("a child who got on and never got off is open, whatever the last tap said", () => {
  for (const status of ["onboard", "no_show", "skipped"]) assert.equal(outcome("from_school", "completed", stop({ status, marked_by: "driver", boarded_at: "x" })), "open", status);
  assert.equal(outcome("from_school", "active", stop({ status: "onboard", marked_by: "driver", boarded_at: "x" })), "waiting");
  assert.equal(outcome("from_school", "completed", stop({ status: "no_show", marked_by: "driver" })), "missed");
  assert.equal(outcome("to_school", "completed", stop({})), "open");
  assert.equal(outcome("to_school", "completed", stop({ status: "absent", marked_by: "guardian" })), "absent");
});

test("totals and share", () => {
  const t = tally("to_school", "completed", [stop({ status: "onboard", marked_by: "driver" }), stop({ status: "onboard", marked_by: "gps" }), stop({}), stop({ status: "absent" })]);
  assert.deepEqual([t.confirmed, t.gps, t.open, t.absent], [1, 1, 1, 1]);
  assert.equal(confirmedShare(t), 33);
  assert.equal(confirmedShare(tally("to_school", "completed", [])), null);
});

test("late in the company's time zone", () => {
  assert.equal(lateBy("2026-12-28T11:52:00Z", "06:45", "America/Guayaquil"), 7);
  assert.equal(lateBy("2026-12-28T11:40:00Z", "06:45:00", "America/Guayaquil"), -5);
  assert.equal(lateBy(null, "06:45", "America/Guayaquil"), null);
});

test("dates", () => {
  assert.equal(day("2026-02-30"), null);
  assert.equal(day("2026-02-28"), "2026-02-28");
  assert.equal(day("x"), null);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("CSV cells can't become formulas or break the row", () => {
  assert.equal(cell("=1+1"), "'=1+1");
  assert.equal(cell("@x"), "'@x");
  assert.equal(cell('Pérez; "Ana"'), '"Pérez; ""Ana"""');
  assert.ok(csv([["a", null]]).startsWith("\ufeffa;\r\n"));
});

test("a list pasted from Excel", () => {
  const { rows, error } = parseRoster(tx, "Apellidos\tNombres\tCurso\tDirección domiciliaria\tUbicación\tRepresentante\tCelular\tCorreo electrónico\nPérez\tAna\t2do\tKennedy\t-2.1700, -79.9000\tMaría Pérez\t0991234567\tMARIA@example.com\n\nVera\tBruno\t3ro\t\tcasa azul\t\t099\tno-es-correo\nPerez\tANA\t\t\t\t\t\t\n");
  assert.equal(error, null);
  assert.equal(rows.length, 3);
  assert.deepEqual([rows[0].student, rows[0].grade, rows[0].lat, rows[0].lng, rows[0].guardian, rows[0].phone, rows[0].email], ["Ana Pérez", "2do", -2.17, -79.9, "María Pérez", "0991234567", "maria@example.com"]);
  assert.equal(rows[1].problems.length, 3);
  assert.equal(blocked(rows[1]), false);
  assert.equal(blocked(rows[2]), true);
});

test("CSV with quotes, semicolons, and no headers", () => {
  assert.deepEqual(cells('a;b\n"x;1";"di ""no"""'), [["a", "b"], ["x;1", 'di "no"']]);
  assert.deepEqual(cells("a,b\r\n1,2"), [["a", "b"], ["1", "2"]]);
  assert.match(parseRoster(tx, "Ana\t2do\nBruno\t3ro").error!, /Estudiante/);
  assert.match(parseRoster(tx, "Estudiante").error!, /títulos/);
});

test("coordinates", () => {
  assert.deepEqual(coordinates("https://www.google.com/maps/@-2.1701,-79.9002,17z"), { lat: -2.1701, lng: -79.9002 });
  assert.equal(coordinates("-95.1234, -79.9000"), null);
  assert.equal(coordinates("sin dato"), null);
});

test("ten tries, then wait", () => {
  for (let i = 0; i < 10; i++) assert.ok(allow("k", 10, 1000, i));
  assert.equal(allow("k", 10, 1000, 20), false);
  assert.ok(allow("k", 10, 1000, 2000));
  forgive("k");
  assert.ok(allow("k", 1, 1000, 2001));
});

test("the language: the phone's, and Spanish when it doesn't say", () => {
  assert.equal(langFrom(null), null);
  assert.equal(langFrom("es-EC,es;q=0.9,en;q=0.8"), "es");
  assert.equal(langFrom("en-US,en;q=0.9,es;q=0.8"), "en");
  assert.equal(langFrom("de-DE,de;q=0.9,en;q=0.8"), "en");
  assert.equal(langFrom("fr"), "en");
  assert.equal(langFrom("pt-BR,pt;q=0.9"), "es");
  assert.equal(makeTx("en")("Guardar", "Save"), "Save");
});

test("a list with English titles", () => {
  const { rows, error } = parseRoster(makeTx("en"), "Student\tGrade\tAddress\tCoordinates\tGuardian\tPhone\tEmail\nAna Pérez\t9\tOak St\t-2.1700, -79.9000\tMaría\t099\tm@example.com\nAna Pérez\t9\t\t\t\t\t");
  assert.equal(error, null);
  assert.deepEqual([rows[0].student, rows[0].grade, rows[0].address, rows[0].lat, rows[0].guardian, rows[0].phone, rows[0].email], ["Ana Pérez", "9", "Oak St", -2.17, "María", "099", "m@example.com"]);
  assert.equal(blocked(rows[1]), true);
  assert.deepEqual(rows[1].problems, ["repeated in the list"]);
});
