# BusTracker

**Self-hosted school-bus tracking and attendance platform. One installation = one school-transport company.**

A school-transport company clones this repository, starts Docker, and immediately has its own server
to register its buses, routes, students and guardians, run the daily pickups and drop-offs, and give
every parent live visibility of the bus carrying their child. Drivers and parents use two dedicated
mobile apps that sync to *that company's* server — and parents can do everything from a phone
browser too, without installing anything.

> **Open server, free to self-host.** This server platform is MIT licensed — run it yourself at no
> cost. The companion driver and parent apps are not included in this repository.

![Live map](docs/screenshots/map.webp)

---

## The three pieces

| Piece | What it is | Who runs it |
|---|---|---|
| **Server** | Docker Compose stack: web dashboard + database + realtime + push + API | The transport company (self-hosted) |
| **Driver app** | Mobile app — start/end a run, follow the ordered home-by-home route, auto-log boardings, report incidents | Each driver |
| **Parent app** | Mobile app — track the assigned bus live, get "bus approaching / child on board / child dropped off" alerts, report absences | Each parent/tutor |
| **Parent page** | The same for parents in any phone browser, from the same invitation link | Parents without the app |

A driver's phone links to a company's server by scanning a **QR code**; a parent joins from an
**invitation** (QR or email) — no app-store account linking, no central cloud. Each install is an
island; each company owns its children's data.

---

## The model: door-to-door, driven by distance to home

BusTracker is built for **door-to-door** school transport — the bus visits each child's home in turn.
A child's **home is the stop**, and the bus's **distance to that home** is what drives everything:

- As the bus gets near a child's home, the parent is alerted that it is **approaching**.
- When the bus reaches the home, the child's **pickup** (morning) or **drop-off** (afternoon) is
  recorded automatically and the parent is notified.

No scanning, no badges, no manual roll-call.

---

## What the company gets

- **Live fleet monitoring** — every active run on a map, each bus's position and last-update time.
- **Parent peace of mind** — each parent can live-track the bus on *their* child's routes, with a
  live ETA to the child's stop on days they ride, plus alerts on approach, boarding, and drop-off.
- **Automatic attendance** — who was picked up and dropped off, when and where, recorded per run.
- **Absence reporting** — parents flag "not riding today" in advance; the driver's list updates.
- **Accountability** — on-time performance, run history with the bus's route trail, incident log.

---

## A look around

| | |
|---|---|
| ![Sign in](docs/screenshots/login.webp) **Sign in.** Only admin accounts open the dashboard; there's no public sign-up. | ![Overview](docs/screenshots/overview.webp) **Overview.** The day at a glance, what needs attention, and a setup checklist. |
| ![A route](docs/screenshots/route.webp) **A route.** Each leg's pick-up order, set with arrows and drawn as numbered pins on the map. | ![Today](docs/screenshots/today.webp) **Today.** Every run of any weekday, with its bus, driver and children in order. |
| ![Students](docs/screenshots/students.webp) **Students.** Who still needs a home pin or a guardian. | ![A student](docs/screenshots/student.webp) **A student.** Home pin placed by hand (addresses never leave your server), guardians and the routes they ride. |

<p align="center">
  <img src="docs/screenshots/app-driver-run.webp" alt="Driver app: the next house, with a care note" width="220">
  <img src="docs/screenshots/app-parent-live.webp" alt="Parent app: the bus a minute from home, on a map" width="220">
  <img src="docs/screenshots/parent-browser.webp" alt="Parent page in a phone browser: the bus is near home" width="220">
</p>
<p align="center"><sub><b>Driver app</b>: the next house, care notes, one-tap navigation · <b>Parent app</b>: the bus live and the minutes to the door · <b>Parent page</b>: the same, in any browser</sub></p>

---

## Documentation

| Guide | For |
|---|---|
| [Installation & First-Time Setup](docs/install.md) | Standing up your server and configuring your company |
| [Daily Use](docs/daily-use.md) | Running the day: fleet map, live runs, attendance, incidents |
| [Routes, Students & Guardians](docs/routes-students-guardians.md) | Buses, drivers, students, homes, routes, QR pairing |
| [Phones: drivers and parents](docs/phones.md) | Linking drivers' phones, inviting parents, what each sees, alerts |
| [The phone API](docs/app-api.md) | What the apps and the parent page call on your server |
| [Administration & Maintenance](docs/admin.md) | Backups, updates, push/SMTP setup, troubleshooting, CLI |

---

## Status

**v0.2.0 — the phones.** Drivers link their phone by QR and run their routes with automatic
pick-ups and drop-offs; parents join from an invitation and follow the bus live, get alerts, report
absences and see history, in the app or a browser. Built on v0.1.0's dashboard. See
[CHANGELOG.md](CHANGELOG.md).

Next: push notifications (alerts with the app closed), then reports.

---

## License

The server platform (this repository) is **MIT licensed** — see [LICENSE](LICENSE).

The driver and parent apps are not included in this repository.
