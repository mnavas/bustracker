# Changelog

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
