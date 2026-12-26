# Phones: drivers and parents

BusTracker has two phone apps that connect to **your** server: one for the drivers and one for
the parents. Parents don't need the app: the same invitation opens a private page in any phone
browser that shows the same things.

- [Before you start](#before-you-start)
- [Link a driver's phone](#link-a-drivers-phone)
- [What the driver does on a run](#what-the-driver-does-on-a-run)
- [Invite a parent](#invite-a-parent)
- [What parents see](#what-parents-see)
- [Signing a phone out](#signing-a-phone-out)
- [Alerts](#alerts)
- [Questions](#questions)

---

## Before you start

1. **The server address must work from the phones.** On the office WiFi, the "On your network"
   address that `./bustracker start` prints is enough. Drivers on mobile data and parents at
   home need an address that works from the internet: a domain or a public IP. See
   [admin.md → The server address](admin.md#the-server-address).
2. **Email for parents (recommended).** With email, parents confirm their address with a
   6-digit code, you can email invitations, and parents who forget their password can choose
   a new one. Add it during install or later with `./bustracker set-email`
   ([admin.md → Email](admin.md#email-smtp--for-parent-accounts)).
3. **Every child has a home pin and a guardian with an email** (Students → Needs attention).

---

## Link a driver's phone

1. Open **Buses & staff → Drivers**. Under **Link a driver's phone**, pick the driver and the bus
   they drive, then press **Show code**.
2. On the driver's phone, open **BusTracker Conductor**. It opens on the camera: point it at
   the QR on your screen. Or tap **Escribir el código** and type the server address and the code.
3. The phone says **Hola, *name*** and shows today's runs.

The code works **once**, for **15 minutes**. **Print** makes a sheet to hand over. Linking a new
phone signs out that driver's old one. The driver's row shows **App · online now** (or when it
was last seen) and a **Sign out** button.

> A QR opened with the phone's normal camera shows a page that says to use the driver app. That's
> expected: only the app can link.

## What the driver does on a run

- **Empezar recorrido.** The run starts, and from then on, and only then, the phone shares the
  bus's location: also with the screen off or the driver in Maps (a "Recorrido en curso"
  notification shows it). It stops when the run ends.
- **Going to school:** the app shows the next house, the child's care notes, and a **Navegar**
  button that opens the phone's maps. When the bus stops at a house for about 15 seconds, the
  child is marked **on the bus** by itself. At the door the app also shows a big **Subió al
  bus** button, for when the GPS is slower than the child. **Opciones** covers the rest: *Subió* (got on),
  *No salió* (didn't come out), *Saltar esta parada* (skip this stop), and **Deshacer** (undo)
  for a few seconds after any of them.
- **Going home:** first a checklist, **¿Quién subió?**, to confirm who got on at school. Children
  who didn't get on count as no-shows, and their families are told. After that, drop-offs at each
  house are marked by themselves.
- **Avisar** sends the office and the families on the bus a short notice: traffic, a closed road,
  a breakdown, a child feeling unwell. For an accident or a child unwell it shows **Llamar al
  911** first, and it always offers **Llamar a la oficina** (the phone in Settings → Contact).
- **Terminar** ends the run, after a check: **walk to the last seat and look under the seats**,
  then *Revisé: no queda ningún niño*. Going home, if a child is still marked *on the bus*, the
  app names them in red. Ending anyway is never silent: the family gets *Confirma que … llegó a
  casa* with your phone number, and **Today** shows an incident naming the children. Call them.
- **Going to school**, ending the run at the school tells each family *llegó al colegio*.
- **No signal?** The app keeps every position and every tap, and sends them when the signal
  comes back. The bar at the top shows how many are waiting.

You follow it all on **Today** and the **Live map**: each run's status, each child's state
(*on the bus*, *no-show*, *home*), and any notices the drivers sent.

---

## Invite a parent

1. Open the child in **Students**, find the guardian, and open **Invite to the app…**
2. Either:
   - **Email the invite**, available when email is set up. The parent gets a link and a code.
   - **Show invite QR**, to show it on screen or print it. The parent scans it with the phone
     camera.
3. The parent chooses a password. With email set up, they also type the 6-digit code they
   receive. They're in.

An invitation works **once** and lasts **14 days**. One account covers all of a parent's children:
a parent listed on two children (or in two families) sees both. The guardian chip shows
**Has the app · N devices**, **Invited · N days left**, or **No app yet**.

> **No app needed.** Opening the invitation link in a browser gives the parent the same thing as
> the app: a private page with their children, the bus live, alerts, absences and history. They
> can install the app later and sign in with the same email and password.

## What parents see

- **Today, per child:** a one-line status (*the bus is on its way*, *the bus is near home*,
  *on the bus*, *got home*, *didn't come out*) with each ride of the day.
- **The bus live**, only while their child's run is going: the bus on a map, their home, and
  **how many minutes until the bus is at the door**. Parents see only their own children, and
  only the bus of their child's run, only during that run.
- **Ausencia / No viaja** (report an absence): pick a day, the ride (to
  school, home, or both) and a reason. The driver's list updates at once; if the bus already
  left, it's still recorded for you.
- **History** of the last month: when each child got on and off, or didn't ride.
- **Their account:** name and phone (you see the changes), alerts on or off per child, and the
  company's phone number to call.

---

## Signing a phone out

- **A driver:** Buses & staff → Drivers → **Sign out** on their row. The phone goes back to the
  link screen.
- **A parent:** the child's page → the guardian → **Sign out all their phones**. Their app shows
  "La empresa cerró la sesión de este teléfono". Their account still exists. To remove them
  completely, take the guardian off the child.

Parents can sign out themselves too, from **Tu cuenta**.

---

## Alerts

Parents are told:

| When | Message (example) |
|---|---|
| The run starts (morning) | *Ruta Norte: te avisamos cuando esté cerca de casa de Ana.* |
| The bus is near home (800 m or 5 minutes, see Settings) | *Llega por Ana en unos 4 min: es hora de salir a la puerta.* |
| The child got on | *Recogimos a Ana en casa a las 06:52 (Ruta Norte).* |
| The child got off at home | *Ana bajó del bus a las 13:41.* |
| The child didn't come out or didn't get on | *Ana no salió al bus.* |
| The driver sent a notice | *El bus va con retraso por tráfico.* |
| An absence was received | *Ana no viaja mañana (el regreso). El conductor ya lo sabe.* |

Settings → **Alerts to parents** turns each kind on or off and sets **quiet hours**. During quiet
hours, "the bus left" and "the bus is near" are not sent, but on/off-the-bus and missed alerts
always are.

**Today, alerts reach a parent while the app or the browser page is open.** The phone vibrates
and the alert drops in at the top. When they open it later, every alert is in the list. Alerts
with the app closed (push notifications) are planned for a later version.

---

## Questions

**A driver's phone says the code is not valid.** It was used already or is older than 15 minutes:
press **New code**.

**The parent's invitation says it doesn't work.** Same: invitations last 14 days and work once.
Make a new one. If they already have an account, they can just sign in.

**The parent never got the email code.** Check the spam folder, then **Enviar otro código** in
the app. If nothing arrives, check the email settings with `./bustracker set-email`.

**The map shows the bus as grey or "Sin señal del bus".** The driver's phone hasn't sent a
position for a while (a tunnel, no signal, the app closed). Positions are sent as soon as the
signal returns.

**Can parents see other children or other buses?** No. A parent sees only children linked to
their email, and a bus only while that bus is running their child's route that day.
