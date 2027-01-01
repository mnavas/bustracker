# Installation & First-Time Setup

This guide walks you through installing BusTracker and getting your company server ready. No
programming knowledge required.

> **One install = one transport company.** Everything runs on your own server; there is no shared
> cloud, and the students' data never leaves your infrastructure.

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

- Drivers link their phones to your server by scanning a **QR code** that contains your server
  URL, so that URL must work from a phone on mobile data — not just your office WiFi.
- Parents use the parent app or their phone's browser, which also need to reach your server.
- For daily use, a domain name (e.g. `bus.micolegio.com`) with HTTPS: `./bustracker https <domain>`
  sets it up after the install ([admin.md](admin.md#https-and-your-own-domain)).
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

**Windows:** double-click `install.bat` in the folder. If Windows says it protected your PC, click
**More info**, then **Run anyway**. (Or type `bustracker install` in Command Prompt.)

**After that, on Windows:** open the folder, click its address bar, type `cmd` and press Enter. In the window that opens, type `bustracker start` (it prints the address to open), `bustracker stop` or `bustracker update`. After restarting the computer, just open Docker Desktop: the server comes back by itself, unless you had stopped it.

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

**Question 4 — Email for parents (SMTP) — recommended**
With email, parents confirm their address with a 6-digit code, invitations can be emailed, and
parents can reset a forgotten password. Gmail works (smtp.gmail.com, port 587, an app password).
Skip it for a first test; parents then join with the invitation alone. Add it later with
`./bustracker set-email`.

The wizard picks free ports: if 3000 (or 8000, 3001, 8443) is taken by another program, it uses
the next free one and the links it prints say which.

After answering, the wizard:
- Installs Docker if needed (first time only),
- Builds and starts all services (a few minutes the first time),
- Creates the database, your company, and your admin account.

When it finishes it prints the links to open (also shown by `./bustracker start`, and any time
with `./bustracker hostname`):

```
✓ BusTracker is running!

  On this computer:  http://localhost:3000/dashboard      company dashboard
  On your network:   http://192.168.1.20:3000/dashboard   from another computer or tablet
                     http://192.168.1.20:3000             the server address the phones use
  Database admin:    http://localhost:3001                only on this computer
```

Open the link and sign in with the admin email and password you just chose. There is no public
sign-up: only accounts created with the wizard or `./bustracker add-admin` can open the dashboard.

---

## Step 3 — Set up the company

The dashboard opens in your browser's language, Spanish or English. The button at the bottom of the menu
changes it for you; **Settings → Language** sets it for the office. Names below are the Spanish ones. The guide is in Spanish:
**[Guía para la empresa](guia.md#preparar-la-empresa)**. In short, following the checklist on **Inicio**:

1. **Ajustes**: company name, the office's phone, time zone.
2. **Colegios**: each school, marked on the map.
3. **Buses y personal**: buses, drivers, companions.
4. **Estudiantes**: one by one, or paste the list from Excel; each home marked on the map.
5. **Rutas**: days, times, bus, driver, companion, and the students in order.

If Ajustes warns that phones can't open this address, fix it before linking any phone
([admin.md](admin.md#the-server-address)).

---

## Step 4 — Try it before going live

1. **Estudiantes → Por completar** is empty, and each route's map shows its stops in a sensible order.
2. Link one companion's phone (**Buses y personal → Acompañantes → Mostrar código**), and invite
   yourself as the family of a test student.
3. Do one real trip with a companion who also keeps the paper list. Compare the two afterwards in
   **Reportes → Registro**.
4. Run `./bustracker backup` and copy the file off the server.

Keep the paper list until you trust the phones.

---

## Auto-start on boot

All services use `restart: unless-stopped`, so BusTracker comes back automatically after a reboot or
power loss. Wait a couple of minutes after the machine starts, then check the Dashboard.

---

## Where to next

- Everyday use, phones, reports → [guia.md](guia.md)
- HTTPS, backups, updates, email, problems → [admin.md](admin.md)
