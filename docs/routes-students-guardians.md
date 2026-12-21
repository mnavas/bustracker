# Routes, Students & Guardians

Everything about the pieces you manage as the company: schools, buses, drivers, students and their
homes, guardians, routes and their legs, schedules, service contracts, and pairing phones.

---

## Schools (Schools)

Each **school** has a name, an address and a **pin** you place by clicking its map. A route serves one
school, and its pin is where morning runs end and afternoon runs start. Each school card shows how
many students and routes it has; open it to edit.

## Buses, drivers, monitors (Buses & staff)

| Tab | Fields |
|---|---|
| **Buses** | Plate, make/model, colour, seats, and the **usual driver** (picked right on the bus's row). |
| **Drivers** | Name, licence, phone. |
| **Monitors** (optional) | An adult aide who rides along; set on a route. |

**Suspend** takes a bus or person out of service without deleting history; **Reactivate** brings them
back.

---

## Students and their homes (Students)

Each **student** has:

| Field | Notes |
|---|---|
| Name | Shown to the assigned driver during a run |
| School, grade, class | Your records |
| Home address | Free text, for your records |
| **Home pin** | Click the map on the child's home (drag to adjust). This is the **stop** the bus drives to, and the point that drives alerts. Get it right: a wrong pin causes late or missed alerts. The address is never sent to an outside map service. |
| **Care notes** | Sensitive info the driver needs (e.g. allergy, medical). Keep it minimal. |

**Stops riding** marks a child who left the service without deleting their history. The
**Needs attention** tab lists children with no home pin or no guardian.

A student's home and care notes are the most protected data in the system — shown only to admins and
to the assigned driver during a run, never to any parent.

---

## Guardians (Students → Guardians)

A **guardian** (parent/tutor) has a name, phone, email, and relationship. Link guardians to students:

- A child may have **several guardians**; a guardian may have **several children**.
- On the student's page, chips switch **Main contact**, **Gets alerts** and **Can pick up** for each
  guardian. The first guardian added becomes the main contact. A second chip shows **Has the app**,
  **Invited** or **No app yet**.
- A parent on two children (or two families) is one person with one account, matched by email.

**Invite to the app…** on each guardian sends or shows an **invitation** (email, or a QR to show
or print). The parent chooses a password, confirms their email with a code when email is set up,
and sees their own child(ren) and nothing else, in the app or in a browser. See
[phones.md → Invite a parent](phones.md#invite-a-parent).

---

## Routes and legs (Routes)

A **route** serves one school and has a **direction**:

- **to school** — morning, door-to-door pickups ending at the school,
- **from school** — afternoon, from the school out to each home/destination,
- **round** — both legs (the usual case).

Open a route and use **Add a student**: pick the child, which legs they ride (for a round route), and
on which days. They go to the end of the run; the **Earlier / Later** arrows set the order the bus
visits them, and **×** takes them off that run.

- The stop is the student's **home pin**. *(Coming later: a different drop-off destination for a
  return leg, such as an academy or a grandparent's.)*
- The **days chip** on each stop limits that child to certain weekdays, e.g. a child rides to school
  every weekday but home only on Mon/Wed/Fri.
- The map beside the list shows each leg as numbered pins: morning stops in yellow, afternoon stops
  in blue, the school as a triangle.

> A student can belong to **several routes**. For example: the daily round route, plus a separate
> **return-only** route home on Tue/Thu for the days they attend an academy.

---

## Schedules and the service calendar

- **Schedule** — per route, the days of the week it runs and a departure time per leg. A round route
  usually has both a morning and an afternoon time; a return-only route just the afternoon one.
- **Service calendar** *(coming later)* — mark holidays / no-service days so runs aren't generated
  then.

From the schedule, BusTracker works out the daily **runs** (one per leg, per day the route runs).
**Today** shows them for any weekday: time, route, bus, driver, monitor, and the children in order.
Children reported absent for today are struck through.

---

## Service contracts *(coming later)*

A **contract** records what a family hired for a student:

| Type | Meaning |
|---|---|
| **One-way** | To school *or* from school only |
| **Round-trip** | Both legs |
| **Academy** | A return that follows the academy's schedule |

The **academy service follows the academy calendar** — you can cancel or retime an academy run for a
given date (the academy cancelled the session or runs a different activity) **without affecting the
regular route**, which always runs on its own schedule. A child on the academy return that day simply
isn't expected on the regular return and is never flagged as a no-show.

---

## Linking a driver's phone (QR)

Phones join your server by scanning a QR — no app-store account linking, no central cloud.

1. In **Buses & staff → Drivers**, pick the driver and the bus under **Link a driver's phone** and
   press **Show code**.
2. The driver scans it once in the driver app (or types the server and the code).
3. The app receives its own key and learns which driver and bus it's for.

A pairing code is single-use and short-lived; the device token it issues is long-lived but
**revocable** — if a phone is lost, press **Sign out** on the driver's row and link a new one. A driver's
app only ever shows the students on its **current run**, for the **current day**.

---

## Geofence settings

How near is "approaching", and how close counts as "arrived", is set in **Settings → Near home**:

| Setting | Default | What it does |
|---|---|---|
| Approach radius | 800 m | Within this distance of a home, parents get the "approaching" alert… |
| Approach ETA | 5 min | …or within this many minutes away, whichever comes first. |
| Arrival radius | 60 m | Within this distance, a pickup/drop-off is recorded… |
| Arrival dwell | 15 s | …once the bus has stayed that close this long (guards against GPS jitter). |

Tune these to your streets — tighter in dense neighbourhoods, looser on fast roads.

> **What works in v0.1.0:** schools, buses, drivers, monitors, students with home pins, guardians,
> routes with pick-up order and days, and the Today schedule. Contracts, the service calendar and
> different drop-off destinations come later; QR pairing and the proximity engine arrive with the
> driver app (v0.2), parent invites with the parent app (v0.3).
