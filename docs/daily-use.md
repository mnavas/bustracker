# Daily Use Guide

How you run the day with BusTracker: monitoring runs, following attendance, handling absences and
incidents, and what parents see.

---

## The dashboard at a glance

After signing in you land on **Overview**: buses on a run, runs today, children riding today, and
**Need attention** (children with no home pin or no guardian). Below it, today's runs and the
"Get the buses rolling" setup checklist. The left menu takes you to each area:

| Area | What it's for |
|---|---|
| **Live map** | Every bus that's reporting, colour-coded: on a run, parked, or no signal. Plus your schools. |
| **Today** | Every run of the day (or any weekday): time, bus, driver, monitor, and the children in order |
| **Routes** | Routes, their days and times, and each leg's pick-up order on a map |
| **Students** | Students, their home pins, and their guardians |
| **Buses & staff** | Buses, drivers, monitors |
| **Schools** | Your schools and their pins |
| **Reports** | On-time performance, attendance, per-driver summaries *(coming in v0.4)* |
| **Settings** | Company info, alerts to parents, "near home" distances, privacy |

---

## Monitoring buses (Live map)

Each bus that reports in shows on the map with its plate:

- **On a run** (yellow): the side list shows its route, leg and speed,
- **Parked** (white): reporting but not on a run,
- **No signal** (grey): hasn't reported for a while (set in Settings → Privacy).

The map refreshes every few seconds. Click a bus in the side list to jump to it. A stale bus usually
means the driver's phone lost signal: run data is not lost, it syncs when the phone reconnects.
Buses report from the driver app (v0.2).

---

## How a run works

1. The driver sees the day's **runs** in the driver app and **starts** one when setting off. The
   bus then shares its location (only during the run), and the driver just drives.
2. For a **from-school** run (everyone boards at the school) the driver first ticks who got on
   (**¿Quién subió?**); children who didn't are no-shows and their families are told.
3. As the bus reaches each child's home, BusTracker records the **pickup** (morning) or **drop-off**
   (afternoon) **automatically, from the bus's distance to the home** — no scanning, no roll-call.
4. If a child isn't there, the driver marks a **no-show**; if something goes wrong, they send a
   **notice** (breakdown, traffic, closed road, a child unwell, …).
5. The driver **ends** the run when it's complete.

With no signal, the driver app keeps everything and sends it when the signal returns. Details for
drivers and parents: [phones.md](phones.md).

> Because attendance comes from distance (the driver is focused on driving, not tapping), alerts can
> occasionally be a little late — a known trade-off tuned by the approach/arrival settings.

---

## Attendance

**Today** shows each run live: its status (*boarding*, *on the road*, *done*) and every child
moving through *waiting → near → on the bus → home* (or *absent* / *no-show*), plus the notices the
driver sent. Run history keeps the bus's route
trail and the time + place of each pickup and drop-off, so "did my child get picked up?" is always
answerable from stored data.

---

## What parents see

- When a run starts, parents of children on it can **track that bus live**. A parent can follow **any
  route their child is assigned to while it is active** — e.g. the daily round trip every day (even
  when the child isn't aboard that day) and an academy return whenever it runs.
- On days the child actually rides, the parent also sees a **live ETA to their home/stop**.
- Parents get **alerts**: bus **near home**, child **on board**, child **home**, child **didn't
  come out**, plus run-started and the driver's notices. Today they arrive while the parent app or
  the parent's browser page is open; push notifications (app closed) come later.
- Parents don't need the app: the invitation link opens the same thing in a browser.
- A parent only ever sees a **bus position** for their own child's assigned routes — never other
  children, other homes, or the wider fleet.

---

## Absences

A parent can report that their child **won't ride** — this morning, this afternoon, or all day. That
removes the child from the driver's list and from proximity evaluation for that run, so no false
"where's my child?" expectation and no unnecessary alerts. The parent gets an acknowledgement.

---

## Incidents & delays

When a driver sends a notice (breakdown, accident, traffic delay, road closure, medical), it
appears on that run in **Today**, and the families of the children on the bus are told at once.

---

## Reports

Open **Reports** to see, for any date range:

- **On-time performance** — scheduled vs. actual pickup/drop-off,
- **Attendance** — per student and per route,
- **Run durations**, and
- **Per-driver** summaries.

---

## A normal day

1. Drivers **start** their morning runs; buses appear on your Live Map.
2. Pickups record automatically as each bus reaches each home; parents get their alerts.
3. You watch the map and the attendance board, and handle any absences or incidents.
4. Afternoon runs reverse the flow — drop-offs at home (or the contracted destination).
5. At day's end (or any range), you pull reports.

> **What works in v0.1.0:** Overview, Live map, Today, and everything you set up (schools, buses,
> staff, students, guardians, routes). Runs being driven, automatic pick-ups, absences, incidents and
> parent alerts need the driver app (v0.2) and parent app (v0.3); Reports come in v0.4. This guide
> describes the full day so you know what's coming.
