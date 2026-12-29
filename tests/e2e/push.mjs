// Alerts with the page closed: this script plays the browser's push service and the browser.
// Run it after api.mjs on the same test install, whose app container needs
//   PUSH_TEST_HOST=<docker gateway ip>:9443 and NODE_TLS_REJECT_UNAUTHORIZED=0 (test only).
//   node tests/e2e/push.mjs /path/to/test-install <docker gateway ip>
import { readFileSync, mkdtempSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:https'
import { tmpdir } from 'node:os'
import crypto from 'node:crypto'
import assert from 'node:assert/strict'
import ece from 'http_ece'

const [, , dir, gw] = process.argv
const env = Object.fromEntries(readFileSync(`${dir}/.env`, 'utf8').split('\n').filter(l => /^[A-Z_]+=./.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]))
if (env.ADMIN_EMAIL !== 'owner@example.com') throw new Error('This is not a test install: refusing to touch it.')
const W = `http://localhost:${env.WEB_PORT}`
const sql = q => execFileSync('docker', ['compose', 'exec', '-T', 'db', 'psql', '-qtAX', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'], { cwd: dir, input: q }).toString().trim()
const call = async (path, body, token) => (await fetch(W + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) })).json()

const t = mkdtempSync(`${tmpdir()}/push-`)
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${t}/k`, '-out', `${t}/c`, '-days', '1', '-subj', `/CN=${gw}`], { stdio: 'ignore' })
const got = []
let answer = 201
const srv = createServer({ key: readFileSync(`${t}/k`), cert: readFileSync(`${t}/c`) }, (req, res) => { const b = []; req.on('data', d => b.push(d)); req.on('end', () => { got.push({ h: req.headers, b: Buffer.concat(b) }); res.writeHead(answer).end() }) })
await new Promise(r => srv.listen(9443, '0.0.0.0', r))

const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys()
const auth = crypto.randomBytes(16)
const code = 'DRVP-7777', maria = sql("select id from guardian where name='María Pérez'"), luis = sql("select id from driver where name='Luis Mora'"), route = sql("select id from route where name='Ruta Norte'"), ana = sql("select id from student where name='Ana Pérez'")
sql(`delete from run; delete from absence; update student_guardian set notify=true; insert into pairing_code (code,driver_id,expires_at) values ('${code}','${luis}',now()+interval '5 min');`)
const driver = (await call('/api/pair', { code })).token
const mom = (await call('/api/family/login', { email: 'maria@example.com', password: 'clave-segura-1' })).token
assert.ok(driver && mom && maria)
const { key } = await call('/api/family/push_key', null, mom)
const on = await call('/api/family/push_on', { endpoint: `https://${gw}:9443/x`, p256dh: ecdh.getPublicKey('base64url'), auth: auth.toString('base64url') }, mom)
assert.equal(on.on, true, JSON.stringify(on))
const run = (await call('/api/driver/runs', { route_id: route, leg: 'to_school' }, driver)).run
await call(`/api/driver/runs/${run.id}`, { action: 'stop', student_id: ana, do: 'done' }, driver)
await new Promise(r => setTimeout(r, 2500))
const read = m => JSON.parse(ece.decrypt(m.b, { version: 'aes128gcm', privateKey: ecdh, authSecret: auth.toString('base64url') }))
const titles = got.map(m => read(m).title)
assert.ok(titles.includes('Ana subió al bus'), titles.join())
assert.ok(got.every(m => m.h.authorization.includes(`k=${key}`)) && !got.some(m => m.b.includes('Ana')))
console.log('✓ a closed phone gets', titles.join(' · '), '(encrypted on the way)')
answer = 410
await call(`/api/driver/runs/${run.id}`, { action: 'stop', student_id: ana, do: 'no_show' }, driver)
await new Promise(r => setTimeout(r, 2500))
assert.equal(sql('select count(*) from web_push'), '0')
console.log('✓ a browser that cancelled is forgotten')
srv.close()
