# The phone API

What the driver app, the parent app, the families' page (`/familia`) and the companion's page
(`/acompanante`) call on a
BusTracker server. Everything is JSON over HTTP(S) on the dashboard's address and port. Version
`apiVersion: 1`.

## Rules

- **Who is calling.** Phones send `Authorization: Bearer <token>`. The server stores only a
  SHA-256 hash of each token, in the `device` table. Driver tokens come from `POST /api/pair`;
  parent tokens from the account calls below. Signing out (`revoked = true`) takes effect on the
  phone's next call.
- **What a token can see.** A driver token sees only the runs of that driver's routes (or of the
  bus the phone was linked to) for today, and the students on those runs. A parent token sees
  only the students linked to that parent's email, and a bus only while it runs one of their
  students' routes that day.
- **Language:** send `Accept-Language`. Spanish and Portuguese get Spanish, any other language English, and no
  header Spanish (the apps before 1.3.0). Alerts are written in the language of the family's newest phone.
- **Errors** are `{ "error": code, "message": "plain words for the user" }`. The apps show the
  message as is.

| `error` | HTTP | Meaning |
|---|---|---|
| `unauthorized` | 401 | No token, or the phone was signed out |
| `invalid` | 400 | A field is missing or wrong |
| `not_found` | 404 | Not there, or not yours |
| `expired` | 410 | A one-time code that was used or ran out |
| `exists` | 409 | Already done |
| `unverified` | 403 | The parent's email still needs its code (one was just sent) |
| `wrong_password` | 401 | Email or password wrong |
| `too_many` | 429 | Too many tries or codes: wait, or ask for a new one |
| `not_allowed` | 403 | Not possible here (for example, no email set up) |
| `server` | 500 | Something failed on the server |

- **CORS** is open on `/api/pair`, `/api/health`, `/api/driver/*`, `/api/family/*` and `/api/companion/*`, so web
  builds of the apps can call them.
- `GET /api/health` answers `{ ok: true, app: "bustracker" }` when the server is up.

---

## Driver

### `POST /api/pair`
`{ code: "K7Q2-M9XD", device?: "Pixel 7" }` → `{ app: "bustracker", apiVersion, token, company,
driver: { name }, bus: { plate } | null }`

Links the phone with the one-time code from Buses & staff → Drivers (15 minutes, once). Signs out
the driver's other phones.

### `GET /api/driver/me`
→ `{ company: { name, contact, timezone }, settings: { arrival_radius_m, position_stale_s },
driver: { name }, bus, date, runs: [...] }`

Today's runs of the driver's routes: route, leg (`to_school` or `from_school`), departure time,
number of students, and the run's status if it has started.

### `POST /api/driver/runs`
`{ route_id, leg }` → `{ run }`

Starts today's run of that leg, or returns it if it is already going. Morning runs start
`active`; going-home runs start `boarding` until the driver confirms who got on.
Students with an absence for that day and leg start as `absent`.

### `GET /api/driver/runs/:id`
→ `{ run }` with its stops in order: student (name, care notes, home address and position), status,
times, and `marked_by`: `driver`, `monitor` (the companion), `guardian` (the family), or `gps`, which
means only that the bus stopped there.

### `POST /api/driver/runs/:id`
Every answer is `{ run }`, updated, so the phone just redraws.

| `action` | Body | Does |
|---|---|---|
| `positions` | `points: [{ lat, lng, at, speed?, heading?, accuracy? }]` | Stores the trail and the bus position, then checks the next stops: *near home*, then *arrived* (`at` is epoch ms; `speed` m/s). Up to 500 points per call; old points sent late are fine. |
| `board` | `present: [student_id]` | Going home: those students are on the bus; the rest are no-shows. Run becomes `active`. |
| `stop` | `student_id, do: "done" \| "board" \| "no_show" \| "skip" \| "undo", at?` | The driver marks a student. `done` over a `gps` mark confirms it and keeps its time. `at` (epoch ms, up to 12 h ago) is when the tap was made. |
| `incident` | `kind, note?, lat?, lng?` | Kinds: `breakdown`, `accident`, `traffic_delay`, `road_closure`, `medical`, `other`. The office and the families on the bus are told. The same notice within 3 minutes counts once. For `medical` the note goes only to the office. |
| `end` | | Ends the run. Going to school, families of confirmed students get *llegó al colegio*; the rest are told that nobody confirmed. Going home, the families of students not seen getting off (still on the bus, or `no_show`/`skip` after boarding) get *Confirma que … llegó a casa*, and the office an incident with the names. |

**Near and arrived.** The bus is *near* a student's home when it is within the company's
approach distance or ETA (Settings → Near home; default 800 m or 5 minutes), for the next
unmarked stop only. It has *arrived* when it stays within the arrival radius (default 60 m) for
the arrival time (default 15 s), counted from the points' own timestamps. Each fires once per
stop. A person's mark always wins over the GPS, and points less accurate than 150 m are ignored.

---

## Companion

The adult who rides with the students. Token from `POST /api/companion/pair { code }` (a one-time code
from Buses y personal → Acompañantes). They see today's runs of the routes they are set on.

| Call | Body | Does |
|---|---|---|
| `GET /api/companion/me` | | `{ company, name, date, runs }` |
| `GET /api/companion/run?id=` | | `{ run }`, as the driver sees it |
| `POST /api/companion/start` | `{ route_id, leg }` | Starts today's run, or joins the one the driver started |
| `POST /api/companion/mark` | `{ run_id, student_id, do: "board" \| "done" \| "no_show" \| "undo", at? }` | As the driver's `stop` |
| `POST /api/companion/board` | `{ run_id, present }` | As the driver's `board` |
| `POST /api/companion/incident` | `{ run_id, kind, note? }` | As the driver's |
| `POST /api/companion/end` | `{ run_id }` | As the driver's `end` |
| `POST /api/companion/logout` | | |

---

## Parent: account

All `POST` bodies may include `device` (a label shown on the dashboard).

| Call | Body | Answer |
|---|---|---|
| `GET /api/family/info` | | `{ app, apiVersion, company, contact, email_check }`: `email_check` is true when the server sends emails |
| `GET /api/family/invite?code=` | | `{ company, name, email (masked), children: [first names], has_account, email_check }` |
| `POST /api/family/join` | `{ code, password }` | `{ step: "verify", email }` when a code was emailed, else `{ step: "done", token, name }` |
| `POST /api/family/verify` | `{ invite \| email, code }` | `{ step: "done", token, name }` |
| `POST /api/family/resend` | `{ invite \| email }` | `{ sent: true }` |
| `POST /api/family/login` | `{ email, password }` | `{ step: "done", token, name }`, or `unverified` (a code was emailed: then `verify` with `email`) |
| `POST /api/family/forgot` | `{ email }` | `{ sent: true }`, whether or not the email exists |
| `POST /api/family/reset` | `{ email, code, password }` | `{ step: "done", token, name }` |
| `POST /api/family/logout` | | `{ ok: true }` |

Passwords need at least 8 characters. Email codes have 6 digits, last 20 minutes, and allow 5
tries. Joining with an invitation sets the password: a parent who forgot it and has no email set
up can be sent a new invitation.

## Parent: every day

| Call | Answer |
|---|---|
| `GET /api/family/home` | `{ company, parent: { name, phone, email }, today, last_alert_at, children: [...] }`. Each child: `id, name, photo_url, school, notify`, `legs` (today's rides: route, leg, time, run status, the child's stop status, times, `absent`, and `confirmed`: a person said so, not only the GPS; since 0.3.0), `status: { kind, label }` (one line for the card), `absences` today, `watch_runs`. |
| `GET /api/family/live?student_id=` | `{ stale_after_s, runs: [...] }`, only runs going now: plate, driver's name, `bus: { lat, lng, updated_at, fresh }`, `riding`, the student's `stop` (status, `confirmed`, times, home position), `eta_min` and `distance_m` (while waiting and the position is fresh), the school's position |
| `GET /api/family/alerts[?after=]` | `{ alerts: [{ id, kind, title, body, student_id, run_id, created_at }] }`, newest first, last 50 |
| `GET /api/family/history?student_id=` | `{ history: [...] }` for the last 31 days (each with `run_status`, since 0.2.1) and `plan` (the weekly rides) |
| `GET /api/family/absences?student_id=` | `{ absences }` from today on |

| `POST` | Body | Answer |
|---|---|---|
| `/api/family/absence` | `{ student_id, date, shift: "am" \| "pm" \| "both", reason?: "sick" \| "travel" \| "other", note? }` | `{ absences }`. Today's runs that already started update at once. |
| `/api/family/absence_cancel` | `{ id }` | `{ absences }` |
| `/api/family/profile` | `{ name?, phone? }` | the `home` answer |
| `/api/family/notify` | `{ student_id, on }` | the `home` answer |
| `/api/family/confirm` | `{ student_id, run_id, arrived }` | the `home` answer. "Did they get home?", for today's going-home run. `false` tells the office at once. |
| `/api/family/push_on`, `push_off` | a browser's push subscription: `{ endpoint, p256dh, auth }` | `{ on }`. `GET push_key` gives the server's public key. |

`status.kind` is one of `near`, `coming`, `onboard`, `boarding`, `home`, `missed`, `absent`,
`school`, `later`, `none`. Alert `kind` is one of `run_started`, `bus_approaching`,
`child_boarded`, `child_dropped`, `child_missed`, `run_delayed` (traffic, closed road), `incident`, `absence_ack` (more are reserved).
