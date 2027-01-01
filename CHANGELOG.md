# Changelog

## 0.4.0 — 2027-01-01 · Two languages

Run `./bustracker update`. Your data stays, and your dashboard stays in Spanish until you change it in **Ajustes**.

- **BusTracker in English too:** the dashboard, the companion's page, the families' page, emails and alerts. Each
  phone uses its own language, with a button to change it; each family's alerts arrive in the language of their
  phone. The office chooses its own in **Ajustes → Idioma**. The public page has an English version.
- **"Estudiantes" instead of "niños"** everywhere: the bus also carries middle and high school students.
- The Excel import understands English column titles.
- **Driver app 1.3.0 and family app 1.3.0**, in both languages. Older ones keep working, in Spanish.
- **The phone apps can be downloaded from inside BusTracker:** the page a driver's code opens, the families'
  page (sign-in, invitation and account), and a line beside the driver's code in the office.
  **Ajustes** has a card with both apps and a QR to scan.
- **Maps showed "403 Access blocked"** instead of streets, since 0.3.0. OpenStreetMap needs to know which site
  asks: now it gets the server's address, and nothing else of the link.
- **Driver app 1.2.2: update if you have 1.2.1.** With the phone locked, the bus stood still on the map until the app was opened.
- The alert switches on the families' account page are drawn whole again.

## 0.3.0 — 2026-12-28 · Seen by a person

**Update if you run an earlier version: it closes doors that were open.** Run `./bustracker backup`,
then `./bustracker update`. Phone apps already installed keep working.

### Security
- **The database admin (port 3001) answered to the whole network without a password**, with every
  child's name and home. Now it answers only on the server itself.
- A signed-in parent could replace files, and anyone could list them. Only the office can now.
- An email with `_` or `%` could match another family's account when signing in or resetting a password.
- Password guessing is slowed, on the families' page and on the dashboard.
- A notice about a child feeling unwell sent its note to every family on the bus. Only the office reads it now.
- Next.js and the other parts updated: no known vulnerabilities in what runs.

### The GPS no longer speaks for a person
- When the bus stops at a home, the family hears **El bus paró en tu casa**. **Ana subió al bus** and
  **Ana llegó a casa** are sent only when a person says so.
- The families' page asks **¿Ana ya está en casa?** *No ha llegado* shows the office's phone and tells the office.
- Ending a run names everyone in doubt: children marked by the GPS alone, never marked, or who couldn't
  be left at home. Before, only those still "on the bus" were.
- Safety alerts reach someone in the family even if all of them turned alerts off.

### New
- **The companion's page** (`/acompanante`): the list of children in any phone browser. It works through
  dead zones, and can start and end a run without the driver app.
- **Alerts with the page closed** on `/familia`, when the server has HTTPS.
- **`./bustracker https <domain>`**: certificate, renewal, and the other ports closed.
- **Hoy** refreshes itself: runs that haven't left, children in doubt, notices to settle, reopen a run.
- **Reportes** and a printable **Registro** of each run, and a file for Excel. The page was empty until now.
- **Días sin bus**: holidays, for all schools or one.
- **Importar de Excel**: paste a class list.
- The dashboard is in Spanish, with a [guide in Spanish](docs/guia.md).

### Fixed
- **`restore` said it worked and changed nothing** on a server with data. It is new: database and files in
  one file, all or nothing, with a copy of what you had. `backup` saves the files too.
- The bus's trail was never deleted, though Settings said so. It is now, after the days you choose.
- Runs nobody ended stayed open forever. The system closes them and names who was left open.
- New installs came with an invented child and school. They start empty, and the update removes them if you
  never used them.
- Pressing Start twice, or sending the same notice twice, no longer makes two.

## 0.2.1 — 2026-12-25 · Nobody left unaccounted for

Safety fixes for the end of a run. Update with `./bustracker update`.

- **Going home, a child never marked off the bus is never shown as fine.** If a run ended
  with a child still *on the bus*, the parent saw **Llegó al colegio** (wrong leg) or
  *Subió · rumbo a casa*. Now it says **Entrega sin confirmar · llama a la oficina**, in red,
  in the app, on `/familia` and in the history.
- **Ending such a run tells people:** the family gets *Confirma que Bruno llegó a casa* with
  the office's phone number, and **Today** shows an incident naming the children, so the
  office can call.
- **Going to school, families hear "llegó al colegio"** when the driver ends the run at the
  school. Before, the last alert of the morning was *subió al bus*.
- `/familia`: when something is wrong, a red **Llamar a la oficina** button on the child's card.
- Phone API: history items carry `run_status`.

## 0.2.0 — 2026-12-20 · The phones

### New
- **Drivers' phones.** Buses & staff → Drivers → **Link a driver's phone** shows a one-time QR
  (15 minutes, once) to scan in the driver app, or a code to type. Each driver's row shows when
  the phone was last seen and a **Sign out** button.
- **Runs from the driver app:** start the run; going to school, the bus stopping at a house marks
  the child **on the bus**, and going home, **home**, from GPS alone. The driver can mark
  **didn't come out**, skip a stop, undo, and send a **notice** (traffic, closed road, breakdown,
  a child unwell). Going home starts with a **who got on** checklist at school. Positions and taps
  made without signal are sent when it returns.
- **Parents' invitations:** on each guardian, **Invite to the app…** emails the invitation or
  shows a QR. The parent chooses a password and, with email set up, confirms a 6-digit code. One
  account per email covers all their children. Chips show **Has the app**, **Invited** or
  **No app yet**; **Sign out all their phones** ends their sessions.
- **For parents, in the app or a browser** (`/familia`, the same invitation link): each child's
  status today, the **bus live on a map with the minutes to the door** (only during their child's
  run), alerts, **absences** (the driver's list updates at once), a month of history, alert
  settings per child, and their name and phone.
- **Alerts:** run started, bus near home, on the bus, home, didn't come out, the driver's notices,
  absence received. They reach parents while the app or page is open (push notifications come
  later). Settings' alert switches and quiet hours apply.
- **Today** shows each run live: its status, each child's state, and the driver's notices.
- **Email for parents:** the install asks for it (step 5), and `./bustracker set-email` adds or
  changes it later. Parents can reset a forgotten password with an emailed code.
- **The phone API** for the apps and the parent page: [docs/app-api.md](docs/app-api.md). New
  guide: `docs/phones.md` (now [docs/guia.md](docs/guia.md)).

### Changed
- **Ports:** the install takes the next free port when 3000, 8000, 3001 or 8443 is in use, saves
  them in `.env`, and the startup links show them.
- The image builds with `npm ci`, has a health check, and no longer copies `.env` or other secrets
  in.

### Fixed
- The install's "not ready" check failed on every install (it called the API without its key).
- Supabase Studio couldn't open tables (its metadata service was missing).
- `add-admin` called the API on the wrong address when the public one differs.

### Upgrading from 0.1.0
Run `./bustracker update`. It applies the new database changes (0014), fills in the new `.env`
settings (ports, network address) and rebuilds. To let parents confirm their email and receive
invitations, run `./bustracker set-email`.

## 0.1.0 — 2026-12-19 · The company dashboard ("Morning route")

### New
- **A look of its own.** Deep navy with school-bus yellow, the bus's stripe along the sidebar and
  sign-in page, Lexend for titles, JetBrains Mono for plates and times. Works on phones.
- **Sign-in page** that shows what BusTracker does: a route card with children being picked up, and
  the "bus is 3 minutes away" message parents get. Clear messages for a wrong password or an account
  that isn't an admin.
- **Overview:** buses on a run, runs today, children riding, what needs attention, and a
  "Get the buses rolling" setup checklist.
- **Schools:** add and edit, with a pin placed on a map.
- **Buses & staff:** buses, drivers and monitors in tabs; set each bus's usual driver on its row;
  suspend and reactivate.
- **Students:** search, a **Needs attention** filter (no home pin or no guardian), and a page per
  child with the home pin, care notes, guardians (main contact, gets alerts, can pick up) and the
  routes they ride. Home addresses are never sent to an outside map service.
- **Routes:** create a route (to school, home, or both ways; days; times; bus, driver, monitor),
  add children per leg and per day, order them with Earlier / Later, and see each leg as numbered
  pins on a map.
- **Today:** every run of any weekday with its time, bus, driver, monitor and children in order.
- **Live map:** buses on a run, parked or with no signal, plus your schools, refreshing every few
  seconds.
- **Settings:** company, alerts to parents, "near home" distances, privacy; with a warning when the
  server address is one phones can't open.
- `./bustracker start` and `update` print a "this computer" and an "on your network" link;
  `./bustracker hostname` shows them any time.

### Fixed
- **Any signed-in account could read every child's data** (names, homes, care notes) through the
  API. Full access now requires the admin mark (migration 0013), and public sign-up is off.
- **Signing in did nothing** on a real install: the server looked for the session under the wrong
  cookie name when its internal and public addresses differ.
- **Live updates never connected** (wrong realtime route in the gateway config).
- Startup links showed `127.0.1.1` instead of the network address.

### Upgrading from 0.0.0
Run `./bustracker update`. It now patches `docker/kong.yml` and applies the new database changes
(0011–0013), which are safe to run again. You may need to sign in again once.
