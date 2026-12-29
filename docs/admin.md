# Administration & Maintenance

HTTPS, backups, updates, email (SMTP), security, troubleshooting, and the full CLI reference.

---

## The `./bustracker` CLI

All management runs through one command (`bustracker` on Windows):

```
./bustracker install       First-time setup (server URL, company, admin, email, ports)
./bustracker start         Start all containers
./bustracker stop          Stop all containers
./bustracker restart       Restart all containers
./bustracker update        Pull the latest version, rebuild, and restart
./bustracker logs          Live logs (Ctrl+C to stop) — e.g. ./bustracker logs bustracker
./bustracker status        Show container status
./bustracker seed          Insert/update the company row from .env
./bustracker storage-setup Configure the media storage bucket + policies (idempotent)
./bustracker add-admin     Create a dashboard admin (email + password)
./bustracker set-email     Add or change the email (SMTP) for parent codes and invites
./bustracker https         Serve it at your own domain: ./bustracker https buses.example.com
./bustracker backup        Save the database and the files to backups/
./bustracker restore       Bring a backup back: ./bustracker restore backups/file.tar.gz
./bustracker hostname      List the URLs the server is reachable at
./bustracker keys          Show the generated secrets (truncated)
./bustracker help          Show all commands
```

---

## Ports

| Port (default) | `.env` | Service | Access |
|---|---|---|---|
| 3000 | `WEB_PORT` | BusTracker dashboard, `/familia`, and the phone API | Admin, drivers' and parents' phones |
| 8000 | `API_PORT` | Supabase API (Kong) | The dashboard |
| 3001 | `STUDIO_PORT` | Supabase Studio | Database admin. **It has no password**, so it answers only on the server itself |

To open Studio from another computer, make a tunnel: `ssh -L 3001:localhost:3001 you@server`, then
`http://localhost:3001`. Up to 0.2.1 it answered to the whole network: update if you run one of those.

With [HTTPS](#https-and-your-own-domain) only ports 80 and 443 answer outside the server.

The install picks the next free port when a default is taken (for example by another stack such
as Taximeter) and writes it to `.env`. To change one later, edit `.env` and run
`./bustracker update`.

---

## HTTPS and your own domain

Phones on mobile data need an address on the internet, and children's data should travel encrypted.
On a server with a public address:

1. At your domain provider, create an `A` record (say `buses.example.com`) pointing to the server.
2. Open ports 80 and 443 on its firewall.
3. Run:

```bash
./bustracker https buses.example.com
```

It gets the certificate, renews it by itself, and closes the other ports to the outside. Connected
phones keep the old address: give each one a new code afterwards. `./bustracker https off` goes back
to the local network.

HTTPS also turns on two things browsers refuse without it: alerts with the family's page closed, and
the companion's list opening without signal.

---

## Backups

```bash
./bustracker backup
```

Saves the database (children, runs, accounts) and the files in one
`backups/bustracker_<time>.tar.gz`. **Copy it to another computer or a USB drive**, somewhere only you
can open: it holds the children's data.

```bash
./bustracker restore backups/bustracker_20270115_180000.tar.gz
```

Restoring replaces today's data with the backup's. It saves what you have now first and prints how to
undo it; if anything fails, nothing changes. Backups made by older versions (`.sql`) work too.

> Up to 0.2.1, `restore` said "Database restored" and changed nothing on a server that already had
> data. If you relied on it, update and restore again.

---

## Updating

```bash
./bustracker update
```

From 0.3.0 it saves a backup first (coming from an older version, run `./bustracker backup` yourself). Then it:

1. pulls the latest version (`git pull origin main`),
2. rebuilds the app image,
3. brings `docker/kong.yml` up to date if a fix needs it, and restarts everything,
4. applies the **database changes** added since the first install (from `0011` on). These are written
   to be safe to run again, so every update simply re-applies them.

It ends by printing the links to open, like `start` does.

> **Updating from v0.0.0:** you may need to sign in again once. If no
> account has the admin mark yet, all existing accounts get it, so you don't lock yourself out.

---

## Admin accounts

Create another dashboard admin:

```bash
./bustracker add-admin
```

- **Public sign-up is off.** Nobody can make an account from the sign-in page or the API. Admins are
  created only by the install wizard and `add-admin`.
- **Only admin accounts open the dashboard.** An account without the admin mark (a parent's) is turned away at sign-in, and the database itself gives it no access to the
  company's data: no children's names, homes or care notes.
- Forgot the password? Run `./bustracker add-admin` with a new email, sign in, carry on.

---

## The server address

Phones and other computers reach BusTracker at the address in `.env`:

| Setting | Example |
|---|---|
| `NEXT_PUBLIC_APP_URL` | `http://192.168.1.20:3000` |
| `NEXT_PUBLIC_SUPABASE_URL` | `http://192.168.1.20:8000` |
| `SITE_URL` | same as `NEXT_PUBLIC_APP_URL` |

With a domain, `./bustracker https` sets all three. `localhost` and `127.x.x.x` only work on the server itself. Run `./bustracker hostname` to see this
computer's network address, put it (or your domain) in those three settings, and run
`./bustracker update`. Settings in the dashboard shows a warning while the address is one phones
can't open.

---

## Email (SMTP) — for parent accounts

With email, parents confirm their address with a 6-digit code, invitations can be emailed from
the dashboard, and parents can reset a forgotten password. Run **`./bustracker set-email`** to add
or change it (it asks the questions, saves `.env` and restarts), or set these in `.env` and run
`./bustracker update`:

```
SMTP_HOST=smtp.yourprovider.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
SMTP_SENDER_NAME=YourCompany
SMTP_ADMIN_EMAIL=you@yourcompany.com
```

Without email, parents join with the invitation alone (the invitation itself proves who they
are), and a parent who forgets their password needs a new invitation.

---

## Alerts with the page closed

Nothing to set up beyond [HTTPS](#https-and-your-own-domain). Each family presses **Activar avisos**
once on their page (on iPhone, after adding the page to the home screen). The server makes its own
keys, and each message is encrypted for that browser: Google, Apple, Mozilla or Microsoft carry it
without being able to read it. The parent app alerts only while it is open.

---

## Data retention & privacy

- **The bus's trail and last position** are deleted after the days in Ajustes → Privacidad (30 unless
  you change it), checked every 10 minutes. The attendance record stays until you delete it.
- **Homes and care notes** are shown to the office and, during today's run, to its driver and companion.
  Never to another family.
- **A child's health** in a "feels unwell" notice reaches only the office.
- You answer for this data. In Ecuador that is the Ley Orgánica de Protección de Datos Personales:
  ask families for consent, keep what you need, and end the session of anyone who leaves.

---

## Security

- All secrets (`POSTGRES_PASSWORD`, `JWT_SECRET`, Supabase keys) are generated at install into
  `.env`. **Keep `.env` private** and never commit it — it's git-ignored.
- `docker/kong.yml` is generated from the template with your real keys and is also git-ignored.
- On the internet, use [HTTPS](#https-and-your-own-domain).
- Docker opens its ports past `ufw`: don't count on it to hide one.
- Password guessing is slowed: 10 tries in 15 minutes per family account, 30 sign-ins in 5 minutes per
  address on the dashboard. Still, choose a long password.
- Lost phone: **Cerrar sesión** on that person's row in Buses y personal, or on the family member.

---

## Troubleshooting

**A service keeps restarting.** Check its logs:
```bash
./bustracker logs auth
./bustracker logs rest
./bustracker logs db
```

**`port is already allocated` on 3000/3001/8000/8443.** Another stack (or app) is using those ports.
Stop the other stack first, or change the published ports. BusTracker shares ports with some sibling
projects — run one at a time.

**`password authentication failed` for `supabase_auth_admin` / `authenticator`.** The service roles
weren't created — the database was initialised before the role bootstrap ran. On a fresh install
this is handled automatically; if you hit it, you have stale data: back up anything you need, then
reset the database volume and reinstall:
```bash
docker compose down -v
./bustracker install
```
⚠️ `down -v` **erases the database** — only do this on an install with no data you need.

**`realtime` keeps restarting on `ulimit`.** The container needs a higher open-file limit; this is
set in `docker-compose.yml` (`ulimits: nofile`). Ensure your Docker daemon allows it.

**The build fails on `COPY /app/public`.** Ensure the `public/` folder exists in the repo (it is
committed); a corrupted checkout can drop it.

**Sign-in goes back to the sign-in page.** Usually the browser address differs from
`NEXT_PUBLIC_APP_URL`, or the update hasn't been applied. Open the dashboard with the "On your
network" link that `start` prints, and run `./bustracker update` once.

**"This account can't open the company dashboard."** The account has no admin mark. Create an admin
with `./bustracker add-admin`.

**The live map stays empty.** Buses appear only while a driver app reports in. If one does and
nothing shows, run `./bustracker update` (it fixes the live-updates route in `docker/kong.yml`) and
check `./bustracker logs realtime`.

**Can't reach the dashboard from a phone.** The server URL in the pairing QR / parent invite must be
reachable from mobile data, not just your LAN. Use a domain with
`./bustracker https`.

**Check everything is up:**
```bash
./bustracker status
```

---

## Where things live

| Path | What |
|---|---|
| `.env` | All configuration and secrets (git-ignored) |
| `docker/kong.yml` | Generated gateway config (git-ignored) |
| `supabase/migrations/` | Database schema, run in order on a fresh DB |
| `backups/` | Your backups: private, copy them elsewhere |
