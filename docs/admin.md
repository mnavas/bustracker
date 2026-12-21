# Administration & Maintenance

Backups, updates, email (SMTP), push credentials, troubleshooting, and the full CLI reference.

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
./bustracker backup        Dump the database to backups/
./bustracker restore       Restore a backup: ./bustracker restore backups/file.sql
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
| 3001 | `STUDIO_PORT` | Supabase Studio | Database admin UI — keep private |

The phones only need the dashboard port: expose it (ideally behind HTTPS) for drivers on mobile
data and parents at home; keep Studio private.

The install picks the next free port when a default is taken (for example by another stack such
as Taximeter) and writes it to `.env`. To change one later, edit `.env` and run
`./bustracker update`.

---

## Backups

```bash
./bustracker backup
```

Writes a timestamped SQL dump to `backups/bustracker_db_<timestamp>.sql`. Copy these somewhere safe
(another disk, object storage). Back up before every update.

Restore:

```bash
./bustracker restore backups/bustracker_db_20260101_120000.sql
./bustracker restart
```

Restore **overwrites** the current database — you'll be asked to confirm.

---

## Updating

```bash
./bustracker update
```

**Back up first.** Then `update`:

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
- **Only admin accounts open the dashboard.** An account without the admin mark (later: parent and
  driver accounts) is turned away at sign-in, and the database itself gives it no access to the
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

`localhost` and `127.x.x.x` only work on the server itself. Run `./bustracker hostname` to see this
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

## Push notifications (FCM / APNs)

*Not sent yet: planned.* Alerts to parents when their app is closed will go through Google's and
Apple's push gateways, which need per-app credentials. Today alerts reach parents while the app or
browser page is open. Keep the credential files under `secrets/` (git-ignored) and point
`.env` at them:

```
PUSH_FCM_CREDENTIALS_FILE=secrets/fcm-service-account.json   # Android (Firebase service account)
PUSH_APNS_KEY_FILE=secrets/apns-key.p8                       # iOS (APNs auth key)
PUSH_APNS_KEY_ID=...
PUSH_APNS_TEAM_ID=...
PUSH_APNS_BUNDLE_ID=...
```

Without push, the live map and in-app alerts work; only closed-app alerts are unavailable.

---

## Data retention & privacy

- The per-run **GPS trail** (`route_point`) is purged after `TRAIL_RETENTION_DAYS` (default 30);
  attendance records (times + places) persist for accountability.
- Student **home locations** and **care notes** are the most sensitive data in the system. They are
  shown only to admins and to the assigned driver during a run, never to any parent.
- See the privacy model for the full access rules (internal docs).

---

## Security

- All secrets (`POSTGRES_PASSWORD`, `JWT_SECRET`, Supabase keys) are generated at install into
  `.env`. **Keep `.env` private** and never commit it — it's git-ignored.
- `docker/kong.yml` is generated from the template with your real keys and is also git-ignored.
- Push credentials under `secrets/` are git-ignored.
- Put the server behind HTTPS (a reverse proxy such as Caddy or Nginx with a certificate) for
  production; phones should pair and sign in over `https://`.
- Keep Supabase Studio (port 3001) off the public internet.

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

**Studio shows "unhealthy".** Cosmetic — Studio's healthcheck expects a `pg-meta` service that isn't
part of this stack. Studio still works.

**Sign-in goes back to the sign-in page.** Usually the browser address differs from
`NEXT_PUBLIC_APP_URL`, or the update hasn't been applied. Open the dashboard with the "On your
network" link that `start` prints, and run `./bustracker update` once.

**"This account can't open the company dashboard."** The account has no admin mark. Create an admin
with `./bustracker add-admin`.

**The live map stays empty.** Buses appear only once a driver app reports in (v0.2). If one does and
nothing shows, run `./bustracker update` (it fixes the live-updates route in `docker/kong.yml`) and
check `./bustracker logs realtime`.

**Can't reach the dashboard from a phone.** The server URL in the pairing QR / parent invite must be
reachable from mobile data, not just your LAN. Use a public address or domain, and open the port /
set up your reverse proxy.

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
| `secrets/` | Push credential files (git-ignored) |
| `supabase/migrations/` | Database schema, run in order on a fresh DB |
| `backups/` | Your database dumps |
