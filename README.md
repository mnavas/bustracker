# BusTracker

**The list, the map and the record of a school bus, on the transport company's own server.**

For small school-transport companies: 1 to 20 vans, and families who ask "is my child on the bus?"
A person confirms each student getting on and off. The GPS shows where the bus is, and never claims
more than that. Free, open source, one install per company.

> **En español.** Para empresas pequeñas de transporte escolar. El acompañante marca en su teléfono
> quién sube y quién baja, la familia lo ve al momento y la oficina guarda un registro para el
> colegio. El panel, las páginas y los avisos están en español.
> **[Guía para la empresa](docs/guia.md)** · [mnavas.github.io/bustracker](https://mnavas.github.io/bustracker/)

![Today: each student's state and who confirmed it](docs/screenshots/en/today.webp)

## Why a person, not only the GPS

A bus that stops at a door for 15 seconds proves that the bus stopped there. It doesn't prove that a
student got on. So BusTracker keeps the two apart:

| Shown as | Means | The family is told |
|---|---|---|
| **Confirmado** | The companion, the driver or the family said so | "Ana subió al bus" |
| **Solo GPS** | The bus stopped at the home | "El bus paró en tu casa", and is asked *¿Ana ya está en casa?* |
| **Sin confirmar** | The run ended and nobody said | "Confirma que Ana llegó a casa", with the office's number. The office gets the names |

## What's in it

- **The companion's list** (`/acompanante`): a page in any phone browser, one big button per student.
  Taps made without signal keep their time and are sent later. It can start and end the run too, after
  the walk to the last seat.
- **The family's page** (`/familia`): their own children only, the bus on a map with the minutes to
  the door, absences, a month of history. Alerts arrive with the page closed when the server has HTTPS.
- **The office's dashboard:** *Hoy* shows what needs a call now; routes, students (paste the list
  from Excel), days without service, live map.
- **The record:** a printable sheet per run (who, when, marked by whom) and a file for Excel.
- **One command** to install, update, back up, restore, and serve it over HTTPS.

| | |
|---|---|
| ![The companion's list](docs/screenshots/en/companion.webp) | ![The family's page](docs/screenshots/en/family.webp) |
| **The companion's list**, in the browser | **The family's page**, asking when only the GPS knows |
| ![The record of a run](docs/screenshots/en/record.webp) | ![Reports](docs/screenshots/en/reports.webp) |
| **The record** of one run, to print for the school | **Reports** for any dates, by route |

The students, families and routes in the pictures are invented.

## Install

**Windows 10 or 11**

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and open it once.
2. [Download the ZIP](https://github.com/mnavas/bustracker/archive/refs/heads/main.zip), right-click it, choose **Extract All**, and put the folder where it can stay.
3. Double-click **install.bat** and answer its questions. If Windows says it protected your PC, click **More info**, then **Run anyway**.

**After that, on Windows:** open the folder, click its address bar, type `cmd` and press Enter. In the window that opens, type `bustracker start` (it prints the address to open), `bustracker stop` or `bustracker update`. After restarting the computer, just open Docker Desktop: the server comes back by itself, unless you had stopped it.

**Mac**

Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and open it once. Then in Terminal:

```bash
curl -fsSL https://github.com/mnavas/bustracker/archive/main.tar.gz | tar xz && cd bustracker-main && ./bustracker install
```

**Linux**

```bash
git clone https://github.com/mnavas/bustracker.git
cd bustracker
./bustracker install
```

Python and Git are optional: without them the installer downloads what it needs.

It asks for the address, the company's name and your login, and prints the links to open. Phones on mobile data need an address on the internet:
[docs/install.md](docs/install.md).

## What it needs, and what it isn't

- **Everything here works without an app store.** The companion starts the run, marks each student and
  ends it from a browser page; families and the office see it at once.
- **The live map needs the driver app** (Android), which shares the bus's position only during
  a run: [download `bustracker-conductor.apk`](https://github.com/mnavas/bustracker/releases/download/conductor-v1.3.0/bustracker-conductor.apk).
  Without it there is no map and no "the bus is near". It needs server 0.3.0 or newer, and hasn't been on a
  real route yet.
- **Families don't need an app:** the page above does it all. For those who prefer one, there is an
  Android app: [download `bustracker-familia.apk`](https://github.com/mnavas/bustracker/releases/download/familia-v1.3.0/bustracker-familia.apk).
  It needs server 0.3.0 or newer and your invitation. Its alerts arrive only while the app is open.
- **It doesn't replace the adult on the bus,** the walk to the last seat, or a phone call.
- **It hasn't been used by a company on real routes yet.** It is tested end to end on a computer.
  If you'd like to be the first, write to me.
- You hold students' data: keep the server updated, backed up, and only as open as it needs to be
  ([docs/admin.md](docs/admin.md#security)).

## Documentation

| | |
|---|---|
| [Guía para la empresa](docs/guia.md) | Everyday use, in Spanish: setup, phones, a run from start to end, reports |
| [Installation](docs/install.md) | The server, step by step |
| [Administration](docs/admin.md) | HTTPS, backups, updates, email, security, problems |
| [The phone API](docs/app-api.md) | What the phones call on your server |
| [Changelog](CHANGELOG.md) | What changed in each version |

Version 0.3.0. The tests: `npm test`, and [tests/e2e](tests/e2e/README.md) for a whole school day
against a test server.

## License

[MIT](LICENSE) for everything in this repository.
