# Gladys LuxPower

External integration for [Gladys Assistant](https://gladysassistant.com) to
monitor and control **LuxPower** hybrid solar inverters and their batteries
(SNA, LXP-LB, LXP-12K, LXP-3600 ACS…).

Built with the JavaScript SDK
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js),
from the official
[integration template](https://github.com/GladysAssistant/integration-template-js).

|                  |                                                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------- |
| Connections      | **Cloud** (LuxPower View portal) and **local** (WiFi/LAN datalogger, TCP 8000)                                |
| Countries        | Worldwide (cloud servers: Europe, United States, Americas, Asia Pacific, Middle East & Africa, China, custom) |
| Languages        | English, French, German, Spanish                                                                              |
| Gladys           | 5.1.0 or later                                                                                                |
| Catalog category | Energy                                                                                                        |

## Features

- **Device per inverter** — solar production (power, today, index), battery
  (level, charge/discharge power and indexes, voltage, temperature), grid
  (import/export power and indexes, voltage, availability), inverter and
  backup (EPS) output, house consumption, inverter temperature.
- **Control** — AC charge, forced charge and forced discharge switches; battery
  modes (self-consumption, AC charge, forced charge, forced discharge); battery
  limits (AC charge stop level, discharge cut-off, charge/discharge power).
- **Scene triggers** — grid outage, grid restored, battery low, battery full.
- **Scene actions** — set the battery mode, set the battery limits, read the
  inverter (outputs reusable by the next actions).
- **Dashboard widget** — "LuxPower overview": battery gauge, live flows,
  connection, grid status, mode, production of the day, 24 h chart and mode
  buttons.
- **Local first** — with both connections, the "Prefer the local connection"
  toggle chooses the channel; a fallback is shown as a degraded transport
  badge.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) ·
[Deutsch](docs/de.md) · [Español](docs/es.md).

## Development

```bash
npm install
npm test
npm run lint
npm run format:check
```

Run it against a Gladys instance:

```bash
GLADYS_HOST_API_URL="http://localhost:1443" \
GLADYS_INTEGRATION_TOKEN="<token>" \
GLADYS_INTEGRATION_SELECTOR="luxpower" \
LOG_LEVEL=debug \
npm start
```

See [CLAUDE.md](CLAUDE.md) for the architecture and the project rules.

## Release

Describe the changes under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md),
then **Actions → Release → Run workflow** (`patch`, `minor` or `major`): the
workflow bumps the version in `package.json` and the manifest, rolls the
changelog, tags, builds the multi-arch image `ghcr.io/gboulvin/gladys-luxpower`
and publishes the GitHub Release.

## Credits

The LuxPower cloud API and local register map were cross-checked against the
open-source [pylxpweb](https://github.com/joyfulhouse/pylxpweb) library.
LuxPower is a trademark of its owner; this project is not affiliated with it.

## License

Apache-2.0 — see [SECURITY.md](SECURITY.md) to report a vulnerability.
