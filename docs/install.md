# Installation & First-Time Setup

This guide walks you through installing BusTracker and getting your company server ready. No
programming knowledge required.

> **One install = one transport company.** Everything runs on your own server; there is no shared
> cloud, and the children's data never leaves your infrastructure.

---

## What you need

### The server

BusTracker runs in Docker on any machine that stays on 24/7. Because drivers and parents connect
over the internet, the server must be **reachable from outside your local network** — a small VPS
(cloud server) with a public address is the simplest option, or an on-premises machine with a fixed
public IP / port-forwarding.

| | Minimum | Recommended |
|---|---|---|
| RAM | 4 GB | 8 GB |
| Storage | 20 GB free | 40 GB free |
| System | Ubuntu 22, Debian 12, or any Docker host | A small cloud VPS |
| Network | A public address drivers/parents can reach | A domain name + HTTPS |

### Reachability

- Drivers pair their phones to your server by scanning a **QR code** that contains your server URL,
  so that URL must work from a phone on mobile data — not just your office WiFi.
- Parents sign in to their accounts in the parent app, which also needs to reach your server.
- A domain name (e.g. `bus.micolegio.com`) with HTTPS is strongly recommended for production.
- For a first test you can run everything on your laptop and reach it at `http://localhost:3000`.

> **Tip:** Give the server a fixed address (static IP or a domain) so pairing QR codes and parent
> sign-ins never stop working.

---

## Step 1 — Download BusTracker

Open a terminal on the server and run:

```bash
git clone https://github.com/mnavas/bustracker
cd bustracker
```

The server platform is free and open source (MIT). If you don't have Git, download the ZIP from
GitHub and extract it to a folder named `bustracker`.

---

## Step 2 — Run the install wizard

**Linux / Mac:**
```bash
./bustracker install
```

**Windows:**
```
bustracker install
```

The wizard asks a few questions, then does everything automatically:

**Question 1 — Server URL**
It shows a numbered list of your machine's addresses. Pick the one drivers and parents will reach
(for a cloud server, the public address or your domain). If unsure on a laptop test, pick
`http://localhost:3000`.

**Question 2 — Company name**
Shown in the dashboard and the apps. You can change it later in Settings.

**Question 3 — Admin email and password**
Your login for the BusTracker dashboard. Use a real email you own; the password must be at least 6
characters and is entered twice to confirm.

**Question 4 — Email verification (SMTP) — optional**
Parent accounts are email-verified. You can configure SMTP now or skip and add it later (see
[admin.md](admin.md)). You can skip this for a first test.

**Question 5 — Push notifications — optional**
Alerts to parents when their app is closed use FCM (Android) and APNs (iOS). You can record the
credentials now or add them later. Skip this for a first test — the live map and in-app updates work
without push.

After answering, the wizard:
- Installs Docker if needed (first time only),
- Builds and starts all services (a few minutes the first time),
- Creates the database, your company, and your admin account.

When it finishes it prints the links to open (also shown by `./bustracker start`, and any time
with `./bustracker hostname`):

```
✓ BusTracker is running!

  This computer:   http://localhost:3000
  On your network: http://192.168.1.20:3000      ← open this one from other computers and phones
  Database admin:  http://localhost:3001
```

Open the link and sign in with the admin email and password you just chose. There is no public
sign-up: only accounts created with the wizard or `./bustracker add-admin` can open the dashboard.

---

## Step 3 — Configure your company

Open **Settings**. It's grouped so you can read it top to bottom:

| Group | What it does |
|---|---|
| **Your company** | Name, contact, and timezone (it decides what "today" means on the Today page). |
| **Alerts to parents** | Which events alert parents: run started, bus near home, on board, dropped off. Plus quiet hours. |
| **Near home** | How near the bus must be before parents hear "approaching" (default 800 m or 5 minutes away), and how close, for how long, counts as arrived (default 60 m, 15 s). |
| **Privacy** | Require guardian accounts, how many days the bus trail is kept (default 30), and when a bus counts as "no signal". |

If the dashboard warns that its address is one phones can't open (`localhost` or `127.x`), fix it now
with [admin.md → server address](admin.md#the-server-address) before you pair any phone.

The **Overview** page has a "Get the buses rolling" checklist that follows the next steps and ticks
them off as you go.

---

## Step 4 — Add your schools

Open **Schools** → **Add a school**: name, address, and **click the map** where the school is (drag
the pin to adjust). The school pin is where every route of that school starts or ends.

---

## Step 5 — Add buses, drivers and monitors

Open **Buses & staff**. Three tabs:

- **Buses** — plate, make/model, colour, seats. Pick each bus's usual driver from the list next to it.
- **Drivers** — name, licence, phone.
- **Monitors** (optional) — adults who ride along with the children.

**Suspend** takes a bus or person out of service without deleting their history.

---

## Step 6 — Add students and their guardians

Open **Students** → **Add a student**: name, school, grade/class, and **click the map on the
child's home**. That pin is the bus stop and what drives every "bus is near" alert, so zoom in and
get it right. Addresses are never sent to an outside map service; you place the pin yourself.

After saving, the student's page opens with the **Guardians** form ready: add each parent/tutor
(name, relationship, phone, email). The first one becomes the main contact. Chips on each guardian
switch **Main contact**, **Gets alerts** and **Can pick up** on and off.

**Students → Needs attention** lists every child still missing a home pin or a guardian.

See [routes-students-guardians.md](routes-students-guardians.md).

---

## Step 7 — Build your routes

Open **Routes** → **New route**: name, school, **direction** (to school, home, or both ways), the
days it runs, the morning and/or afternoon departure time, and the usual bus, driver and monitor.

Saving opens the route. Add students one by one; each goes to the end of the run, and the **Earlier
/ Later** arrows set the pick-up order. A student can ride only some days (the days chip on each
stop). The map beside the list shows the order as numbered pins.

Then check **Today**: it lists every run of any weekday, with its bus, driver and children in order.

See [routes-students-guardians.md](routes-students-guardians.md).

---

## Step 8 — Check before going live

1. **Students → Needs attention** is empty: every child has a home pin and a guardian.
2. Each route's map shows its pins in a sensible order.
3. **Today**, on each weekday tab, shows the runs you expect with the right bus and driver.
4. From another computer or a phone on your network, open the "On your network" link.

The driver app (live bus positions, automatic pick-ups) and the parent app arrive in v0.2 and v0.3;
until then the **Live map** shows buses only once a driver app reports in.

---

## Auto-start on boot

All services use `restart: unless-stopped`, so BusTracker comes back automatically after a reboot or
power loss. Wait a couple of minutes after the machine starts, then check the Dashboard.

---

## Where to next

- Running the day-to-day → [daily-use.md](daily-use.md)
- Schools, buses, students, guardians, routes, contracts, pairing → [routes-students-guardians.md](routes-students-guardians.md)
- Backups, updates, SMTP, push, troubleshooting, CLI → [admin.md](admin.md)

> **What works in v0.1.0:** the dashboard for schools, buses, drivers, monitors, students with home
> pins, guardians, routes with pick-up order and days, the Today schedule, the live map, and settings.
> Pairing phones, the driver app, the parent app and alerts come in v0.2 and v0.3.
