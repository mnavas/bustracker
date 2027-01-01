// A whole school day through the server, on a TEST install (it wipes every child, route and run!):
//   node tests/e2e/api.mjs /path/to/test-install
// The admin of that install must be owner@example.com / prueba-1234, without email (SMTP) set up.
// Alerts to closed phones are checked too when the app container has PUSH_TEST_HOST=<ip>:9443
// and NODE_TLS_REJECT_UNAUTHORIZED=0 (see docs in tests/e2e/README.md).
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'

const dir = process.argv[2]
const env = Object.fromEntries(readFileSync(`${dir}/.env`, 'utf8').split('\n').filter(l => /^[A-Z_]+=./.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
if (env.ADMIN_EMAIL !== 'owner@example.com') throw new Error('This is not a test install: refusing to touch it.')
const W = `http://localhost:${env.WEB_PORT}`, U = `http://localhost:${env.API_PORT}`
const J = { 'Content-Type': 'application/json' }
let n = 0
const ok = (cond, name) => { assert.ok(cond, name); n++; console.log('✓', name) }
const sql = q => execFileSync('docker', ['compose', 'exec', '-T', 'db', 'psql', '-qtAX', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'], { cwd: dir, input: q }).toString().trim()
const svc = { apikey: env.SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SERVICE_ROLE_KEY}`, ...J }

// ── A clean company: one route every day, three children, two families, a companion ──
sql(`truncate school, student, guardian, driver, bus, monitor, route, run, device, pairing_code, guardian_invite, absence, school_calendar, notification, incident, web_push, bus_position, route_point, geofence_event cascade;
update company set timezone='America/Guayaquil', contact='0999999999', quiet_hours_start=null, quiet_hours_end=null, arrival_dwell_s=15, trail_retention_days=30,
  notify_on_approach=true, notify_on_board=true, notify_on_drop=true, notify_on_run_start=true;`)
for (const u of (await (await fetch(`${U}/auth/v1/admin/users`, { headers: svc })).json()).users.filter(u => u.email !== 'owner@example.com')) await fetch(`${U}/auth/v1/admin/users/${u.id}`, { method: 'DELETE', headers: svc })
const id = Object.fromEntries(['school', 'other', 'luis', 'eva', 'bus', 'rosa', 'ana', 'bruno', 'carla', 'diego', 'maria', 'jorge', 'route', 'route2'].map(k => [k, crypto.randomUUID()]))
const pt = (lng, lat) => `ST_SetSRID(ST_MakePoint(${lng},${lat}),4326)::geography`
const ALL = "'{0,1,2,3,4,5,6}'"
sql(`insert into school (id,name,geog) values ('${id.school}','Escuela Sol',${pt(-79.89, -2.18)}),('${id.other}','Escuela Luna',null);
insert into driver (id,name,phone) values ('${id.luis}','Luis Mora','0991112233'),('${id.eva}','Eva Paz','0990000000');
insert into monitor (id,name) values ('${id.rosa}','Rosa León');
insert into bus (id,plate) values ('${id.bus}','PBX-4521');
insert into student (id,name,school_id,grade,home_geog,care_notes) values ('${id.ana}','Ana Pérez','${id.school}','2do',${pt(-79.90, -2.17)},null),('${id.bruno}','Bruno Vera','${id.school}','3ro',${pt(-79.908, -2.165)},null),
 ('${id.carla}','Carla Ríos','${id.school}','5to',${pt(-79.915, -2.158)},'Alergia al maní'),('${id.diego}','Diego Paz','${id.other}','1ro',${pt(-79.95, -2.1)},null);
insert into guardian (id,name,email,phone) values ('${id.maria}','María Pérez','maria@example.com','0991'),('${id.jorge}','Jorge Vera','jorge@example.com','0992');
insert into student_guardian (student_id,guardian_id,is_primary,notify) values ('${id.ana}','${id.maria}',true,true),('${id.carla}','${id.maria}',true,true),('${id.bruno}','${id.jorge}',true,true);
insert into route (id,name,school_id,direction,default_bus_id,default_driver_id,default_monitor_id) values ('${id.route}','Ruta Norte','${id.school}','round','${id.bus}','${id.luis}','${id.rosa}'),('${id.route2}','Ruta Sur','${id.other}','round',null,'${id.eva}',null);
insert into route_schedule (route_id,days_of_week,am_departure_time,pm_departure_time) values ('${id.route}',${ALL},'06:45','13:15'),('${id.route2}',${ALL},'06:45','13:15');
insert into route_stop (route_id,student_id,leg,seq,days_of_week) values ${[['carla', 1], ['ana', 2], ['bruno', 3]].map(([k, i]) => `('${id.route}','${id[k]}','to_school',${i},${ALL}),('${id.route}','${id[k]}','from_school',${4 - i},${ALL})`).join(',')},('${id.route2}','${id.diego}','to_school',1,${ALL});
insert into pairing_code (code,driver_id,bus_id,expires_at) values ('DRVA-1111','${id.luis}','${id.bus}',now()+interval '15 min'),('DRVB-2222','${id.eva}',null,now()+interval '15 min'),('VIEJ-0000','${id.luis}',null,now()-interval '1 min');
insert into pairing_code (code,monitor_id,expires_at) values ('ACMP-3333','${id.rosa}',now()+interval '15 min');
insert into guardian_invite (code,guardian_id,expires_at) values ('INVM-4444','${id.maria}',now()+interval '1 day'),('INVJ-5555','${id.jorge}',now()+interval '1 day');`)

const call = async (path, body, token) => { const r = await fetch(W + path, { method: body ? 'POST' : 'GET', headers: { ...J, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => null) } }

// ── Joining ──
ok((await call('/api/pair', { code: 'VIEJ-0000' })).status >= 400, 'an expired code is refused')
ok((await call('/api/pair', { code: 'ACMP-3333' })).status >= 400, "a companion's code does not open the driver's app")
ok((await call('/api/companion/pair', { code: 'DRVA-1111' })).status >= 400, "a driver's code does not open the companion's page")
const both = await Promise.all([1, 2, 3].map(() => call('/api/pair', { code: 'drva1111', device: 'Pixel' })))
ok(both.filter(r => r.status === 200).length === 1, 'three phones with one code: only one gets in')
const luis = both.find(r => r.status === 200).body.token
const eva = (await call('/api/pair', { code: 'DRVB-2222' })).body.token
const rosa = (await call('/api/companion/pair', { code: 'ACMP-3333' })).body.token
const maria = (await call('/api/family/join', { code: 'INVM-4444', password: 'clave-segura-1' })).body.token
const jorge = (await call('/api/family/join', { code: 'INVJ-5555', password: 'clave-segura-2' })).body.token
ok(luis && eva && rosa && maria && jorge, 'driver, companion and two families are connected')
const D = (run, body, t = luis) => call(`/api/driver/runs/${run}`, body, t), C = (a, body, t = rosa) => call(`/api/companion/${a}`, body, t), F = (a, body, t = maria) => call(`/api/family/${a}`, body, t)
const alerts = async (t = maria) => (await F('alerts', null, t)).body.alerts
const child = async (k, t = maria) => (await F('home', null, t)).body.children.find(c => c.name === k)
const stop = (r, k) => r.body.run.stops.find(s => s.student_id === id[k])
const fixes = (lng, lat, secs = 20, ago = 0) => { const t = Date.now() - ago - secs * 1000; return Array.from({ length: secs / 5 + 1 }, (_, i) => ({ lat, lng, at: t + i * 5000, accuracy: 8, speed: 0 })) }

// ── Closed doors ──
const rest = (path, token = env.ANON_KEY, o = {}) => fetch(`${U}${path}`, { headers: { apikey: env.ANON_KEY, Authorization: `Bearer ${token}`, ...J }, ...o })
const parentJwt = (await (await fetch(`${U}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: env.ANON_KEY, ...J }, body: JSON.stringify({ email: 'maria@example.com', password: 'clave-segura-1' }) })).json()).access_token
ok(!!parentJwt, '(the parent account signs in to the database service)')
for (const [who, t] of [['a stranger', env.ANON_KEY], ['a parent', parentJwt]]) {
  let open = []
  for (const table of ['student', 'student_geo', 'guardian', 'device', 'run', 'run_stop', 'bus_position', 'incident', 'notification', 'company', 'pairing_code', 'guardian_invite', 'web_push', 'server_secret', 'school_calendar', 'absence', 'route_point']) { const r = await rest(`/rest/v1/${table}?select=*`, t); const b = await r.json(); if (r.ok && b.length) open.push(table) }
  ok(open.length === 0, `${who} reads no table directly ${open}`)
  ok(!(await rest('/rest/v1/rpc/run_trail', t, { method: 'POST', body: JSON.stringify({ p_run: id.route }) })).ok, `${who} can't ask for a bus's trail`)
  const up = await rest('/storage/v1/object/media/x.html', t, { method: 'POST', body: '"x"' }), ls = await rest('/storage/v1/object/list/media', t, { method: 'POST', body: '{"prefix":""}' })
  ok(!up.ok && !(await ls.json())?.length, `${who} can't upload or list files`)
}
ok([(await fetch(`${W}/dashboard/reports/csv`)).status, (await fetch(`${W}/dashboard/students`, { redirect: 'manual' })).status].every(s => s === 401 || s === 307), 'the dashboard and its CSV ask for the office account')
ok((await F('home', null, luis)).status === 401 && (await C('me', null, maria)).status === 401 && (await call('/api/driver/me', null, rosa)).status === 401, 'one kind of phone cannot act as another')
ok((await F(`live?student_id=${id.bruno}`)).status >= 400 && (await F('confirm', { student_id: id.bruno, run_id: id.route, arrived: true })).status >= 400, "a parent can't see or answer for another family's child")
ok((await F('login', { email: 'mari_@example.com', password: 'clave-segura-1' }, null)).status >= 400, 'an underscore in an email is not a wildcard')
let last; for (let i = 0; i < 12; i++) last = await F('login', { email: 'jorge@example.com', password: 'mala' + i }, null)
ok(last.body.error?.code === 'too_many' || JSON.stringify(last.body).includes('Demasiados'), 'password guessing is stopped')

// ── Morning ──
await F('absence', { student_id: id.carla, date: sql("select (now() at time zone 'America/Guayaquil')::date"), shift: 'am', reason: 'sick' })
ok((await call('/api/driver/runs', { route_id: id.route, leg: 'to_school' }, eva)).status >= 400, "another driver can't start this route")
const starts = await Promise.all([1, 2].map(() => call('/api/driver/runs', { route_id: id.route, leg: 'to_school' }, luis)))
const am = starts[0].body.run.id
ok(starts.every(r => r.body.run?.id === am && r.body.run.stops.length === starts[0].body.run.stops.length && r.body.run.stops.length), 'Start pressed twice makes one run, and both phones get the whole list')
ok(stop(starts[0], 'carla').status === 'absent', 'the child whose family gave notice is off the list')
ok((await D(am, null, eva)).status === 404 || (await D(am, null, eva)).status >= 400, "another driver can't open this run")

// The stop: near, then at the door
await D(am, { action: 'positions', points: [{ lat: -2.1735, lng: -79.9, at: Date.now(), accuracy: 9, speed: 6 }] })
ok((await alerts()).some(a => a.title === 'El bus está cerca'), 'the family hears that the bus is near')
let r = await D(am, { action: 'positions', points: [{ lat: -2.17, lng: -79.9, at: Date.now() - 20000, accuracy: 900 }, { lat: -2.17, lng: -79.9, at: Date.now(), accuracy: 900 }] })
ok(stop(r, 'ana').status !== 'onboard', 'a position that may be 900 m off marks nobody')
r = await D(am, { action: 'positions', points: fixes(-79.9, -2.17) })
ok(stop(r, 'ana').status === 'onboard' && stop(r, 'ana').marked_by === 'gps', 'the GPS notes that the bus stopped at the door')
let a = await alerts()
ok(a.some(x => x.title === 'El bus paró en tu casa') && !a.some(x => x.title === 'Ana subió al bus'), '…and the family is told exactly that, not that the child got on')
r = await C('mark', { run_id: am, student_id: id.ana, do: 'board', at: Date.now() })
ok(stop(r, 'ana').marked_by === 'monitor' && (await alerts()).some(x => x.title === 'Ana subió al bus'), 'the companion confirms: now "Ana subió al bus"')
await C('mark', { run_id: am, student_id: id.ana, do: 'board' }); await D(am, { action: 'stop', student_id: id.ana, do: 'done' })
ok((await alerts()).filter(x => x.title === 'Ana subió al bus').length === 1, 'the same tap from two people alerts once')
ok((await C('mark', { run_id: am, student_id: id.diego, do: 'board' })).status >= 400, "a child from another route can't be marked")
await D(am, { action: 'incident', kind: 'traffic_delay', note: 'Vía cerrada' }); await D(am, { action: 'incident', kind: 'traffic_delay', note: 'Vía cerrada' })
ok(sql(`select count(*) from incident where run_id='${am}'`) === '1', 'a notice sent twice counts once')
await D(am, { action: 'incident', kind: 'medical', note: 'Ana tuvo una crisis de asma' })
ok(!JSON.stringify([await alerts(), await alerts(jorge)]).includes('asma') && sql("select count(*) from incident where note like '%asma%'") === '1', "one child's health goes to the office, not to every family")
await D(am, { action: 'end' }); await D(am, { action: 'end' })
ok((await alerts()).filter(x => x.title === 'Ana llegó al colegio').length === 1, 'arrival at school: one alert')
ok((await alerts(jorge)).some(x => x.title === 'No registramos a Bruno en el bus'), 'the child nobody marked: the family is told')
ok(sql(`select count(*) from incident where run_id='${am}' and note like '%Bruno Vera%' and note not like '%Ana%'`) === '1', '…and the office, by name')

// ── Afternoon ──
r = await call('/api/driver/runs', { route_id: id.route, leg: 'from_school' }, luis)
const pm = r.body.run.id
ok(r.body.run.status === 'boarding', 'the afternoon starts at the school gate')
await D(pm, { action: 'positions', points: fixes(-79.908, -2.165) })
ok(stop(await D(pm), 'bruno').status === 'pending', 'before leaving, the GPS marks nobody')
r = await C('board', { run_id: pm, present: [id.ana, id.bruno, id.carla] })
ok(r.body.run.status === 'active' && r.body.run.stops.every(s => s.status === 'onboard' && s.marked_by === 'monitor'), 'the companion counts everyone on')
r = await D(pm, { action: 'positions', points: fixes(-79.908, -2.165) })
ok(stop(r, 'bruno').status === 'dropped' && stop(r, 'bruno').marked_by === 'gps', 'the bus stopped at Bruno\'s home')
ok((await child('Bruno Vera', jorge)) && JSON.stringify(await child('Bruno Vera', jorge)).includes('"confirmed":false'), 'his family sees that nobody has confirmed it')
r = await F(`live?student_id=${id.bruno}`, undefined, jorge)
ok(r.body.runs[0]?.stop.status === 'dropped' && r.body.runs[0].stop.confirmed === false, '…on the live map too')
await F('confirm', { student_id: id.bruno, run_id: pm, arrived: false }, jorge)
ok(stop(await D(pm), 'bruno').status === 'onboard' && sql(`select count(*) from incident where note like '%Bruno Vera NO ha llegado%'`) === '1', '"not home": back on the bus list and the office is told to call')
r = await D(pm, { action: 'positions', points: fixes(-79.908, -2.165) })
ok(stop(r, 'bruno').status === 'onboard', '…and the GPS does not overrule the family')
// A dead zone: the tap arrives later, with the time it was made
const made = Date.now() - 40 * 60000
r = await C('mark', { run_id: pm, student_id: id.ana, do: 'done', at: made })
ok(Math.abs(new Date(stop(r, 'ana').dropped_at) - made) < 1000 && stop(r, 'ana').marked_by === 'monitor', 'a tap without signal keeps its own time')
r = await C('mark', { run_id: pm, student_id: id.ana, do: 'done', at: Date.now() + 9e7 })
ok(new Date(stop(r, 'ana').dropped_at) <= new Date(), 'a time in the future is not believed')
await D(pm, { action: 'stop', student_id: id.carla, do: 'no_show' })
ok((await alerts()).some(x => x.title === 'Entrega pendiente de Carla'), "couldn't leave her at home: the family knows")
await D(pm, { action: 'end' })
ok((await alerts()).some(x => x.title === 'Confirma que Carla llegó a casa') && (await alerts(jorge)).some(x => x.title === 'Confirma que Bruno llegó a casa'), 'the run ends: both families are asked to check')
ok(sql(`select note from incident where run_id='${pm}' and note like 'Recorrido terminado%'`).match(/Bruno Vera/) && sql(`select note from incident where run_id='${pm}' and note like 'Recorrido terminado%'`).match(/Carla Ríos/), '…and the office has both names')
await F('confirm', { student_id: id.carla, run_id: pm, arrived: true }); await F('confirm', { student_id: id.bruno, run_id: pm, arrived: true }, jorge)
ok(sql(`select count(*) from run_stop where run_id='${pm}' and status='dropped' and marked_by<>'gps'`) === '3', 'the families answer: three children home, each seen by a person')
ok((await C('mark', { run_id: pm, student_id: id.ana, do: 'undo' })).status >= 400, 'an ended run is not rewritten')

// ── Every family turned alerts off ──
await F('notify', { student_id: id.ana, on: false })
sql(`delete from notification; delete from run where id='${am}'`)
r = await call('/api/driver/runs', { route_id: id.route, leg: 'to_school' }, luis)
await D(r.body.run.id, { action: 'stop', student_id: id.ana, do: 'no_show' })
a = await alerts()
ok(a.some(x => x.title.includes('Ana')) && !a.some(x => x.student_id === id.ana && x.title === 'El bus salió'), 'alerts off: silence, except when a child may not be where they should')

// ── Days without service ──
sql(`insert into school_calendar (school_id,service_date,is_service,reason) values (null,(now() at time zone 'America/Guayaquil')::date,false,'Feriado')`)
let day = await call('/api/driver/me', null, luis)
const legs = JSON.stringify(day.body)
ok(legs.includes(r.body.run.id), 'a run on the road stays on the phone even if today becomes a holiday')
sql(`delete from run`)
day = await C('me')
ok(day.body.runs.length === 0, 'on a holiday nothing is listed')
sql('delete from school_calendar')

// ── A whole trip with only the companion's page: no driver app ──
ok((await C('start', { route_id: id.route2, leg: 'to_school' })).status >= 400, "a companion can't start another route")
r = await C('start', { route_id: id.route, leg: 'from_school' })
const solo = r.body.run.id
ok((await call('/api/driver/runs', { route_id: id.route, leg: 'from_school' }, luis)).body.run.id === solo, 'the companion starts the run; the driver joins the same one')
await C('board', { run_id: solo, present: [id.ana, id.carla] })
await C('mark', { run_id: solo, student_id: id.ana, do: 'done' })
r = await C('end', { run_id: solo }); await C('end', { run_id: solo })
ok(r.body.run.status === 'completed' && sql(`select count(*) from incident where run_id='${solo}' and note like '%Carla Ríos%' and note not like '%Ana%'`) === '1', '…and ends it: the child nobody saw get off is named to the office, once')

// ── The day the office blocks a phone ──
sql(`update device set revoked=true where driver_id='${id.luis}'`)
ok((await call('/api/driver/me', null, luis)).status === 401, 'a blocked phone is out at once')
await C('logout', {})
ok((await C('me')).status === 401, 'the companion signs out')
ok((await F('push_on', { endpoint: 'https://169.254.169.254/latest', p256dh: 'A'.repeat(87), auth: 'A'.repeat(22) })).status >= 400, "a parent can't point the server at another address")

// Each phone reads its own language; no header (the apps before 1.3.0) means Spanish
const wrong = async (h) => (await (await fetch(W + '/api/family/login', { method: 'POST', headers: { ...J, 'X-Forwarded-For': '10.9.9.' + (h ? h.length : 1), ...(h ? { 'Accept-Language': h } : {}) }, body: JSON.stringify({ email: 'nobody@example.com', password: 'wrong-one' }) })).json()).message
ok(/Wrong email/.test(await wrong('en-US')) && /^Correo/.test(await wrong('pt-BR')) && /^Correo/.test(await wrong('')), 'errors are in the language of the phone')
console.log(`\n${n} checks passed`)
