# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

The **LuxPower** external integration for Gladys Assistant: a Node.js service
(Node 22+, ESM, no build step) running in its own sandboxed Docker container,
talking to Gladys through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js),
its only runtime dependency. It started from the official JavaScript template
(`GladysAssistant/integration-template-js`).

It reaches LuxPower hybrid inverters two ways:

- **cloud** — the LuxPower View portal (`/WManage/...` form POST API, session
  cookie), one server per region (`src/luxpower/cloud.js`);
- **local** — the WiFi/LAN datalogger on TCP port 8000, LuxPower framing
  around Modbus-like register reads/writes (`src/luxpower/protocol.js`,
  `src/luxpower/dongle.js`).

## Commands

```bash
npm install
npm test                                  # node --test, the built-in runner
node --test test/protocol.test.js         # one file
node --test --test-name-pattern "widget"  # tests whose name matches
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npm run format                            # Prettier, fix in place
npx github:GladysAssistant/integration-store .   # store admission checks
```

The CI (`.github/workflows/ci.yml`) runs `format:check`, `lint` and `test` on
Node 22 and 24, and builds the Docker image: run the three commands before
pushing.

## Architecture

```
index.js                     SDK wiring only: handlers registered before connect()
src/config.js                DEFAULT_CONFIG (mirrors the manifest defaults) + normalization
src/luxpower/protocol.js     local frames: build, extract, parse, CRC-16/Modbus (pure)
src/luxpower/dongle.js       local TCP client (one short connection per transaction)
src/luxpower/cloud.js        LuxPower View portal client (login, runtime, energy, controls)
src/luxpower/model.js        cloud JSON / local registers -> one SNAPSHOT format
src/luxpower/service.js      inventory, preferred channel + fallback, modes, settings
src/devices/inverter.js      the Gladys device of an inverter (FEATURES <-> snapshot fields)
src/devices/events.js        scene triggers: transitions between two snapshots
src/devices/index.js         discovery, polling, commands, transports
src/actions.js               manifest `actions` (Configuration screen buttons)
src/scenes.js                manifest `scene_actions`
src/widgets.js               manifest `widgets` (luxpower_overview)
src/i18n.js                  t(en, fr, de, es)
docs/{en,fr,de,es}.md        user documentation, re-hosted by Gladys
test/                        node --test, against the SDK's fake Gladys and local fakes
```

## Rules

- **External ids are forever.** Devices are
  `gladys.externalIds('inverter', <inverter serial>)`, features use the `key`
  of `FEATURES` in `src/devices/inverter.js`. Never rename a feature key, a
  manifest config key, an action, scene trigger, scene action, output,
  variable or widget key: users' devices, history, scenes and dashboards point
  at them.
- **Every feature carries `name`, `min`, `max`, `read_only` and
  `has_feedback`** (Gladys stores them NOT NULL). Only the three switches are
  writable.
- **Writing to the inverter is risky.** Only the registers listed in
  `FUNCTION_BITS` / `SETTINGS` (`src/luxpower/model.js`) are written, the
  function bits with a read-modify-write of holding register 21, values
  range-checked before sending. Forced charge and forced discharge are never
  enabled together (`setMode` switches off before switching on). Adding a
  writable register needs its exact semantics for every inverter family.
- **Secrets.** The cloud password is a `secret` config field: never log it,
  never put it in an error message, a widget, an action message or a scene
  output. Never log session cookies.
- **Tests never touch the network**: the cloud is faked through an injected
  `fetch`, the datalogger by a TCP server on 127.0.0.1.
- **The container rootfs is read-only.** Write only under `/data`.
- **Versions belong to the Release workflow** (Actions → Release). Never edit
  `version` in `package.json` or in the manifest, nor the `docker_image` tag,
  by hand. `test/manifest.test.js` checks they agree.
- **Changelog.** Every user-visible change adds a line under `## [Unreleased]`
  in `CHANGELOG.md` (`### Added`, `Changed`, `Fixed`, `Removed`, `Security`).
  Never write a version heading.
- **Four languages.** Every user-facing text exists in English, French,
  German and Spanish: manifest texts (`label`, `description`, `placeholder`),
  action messages, widget labels, connection status messages (use `t()` from
  `src/i18n.js`), and `docs/{en,fr,de,es}.md`, kept in sync.
  `test/manifest.test.js` fails on a manifest text missing a language. The
  catalog `description` holds 10 to 100 characters per language.
- **Manifest gates.** `widgets`, `scene_triggers` and `scene_actions` need
  `gladys_version >=5.1.0`; `keywords` and `countries` would need `>=5.3.0`
  (the integration is worldwide, so `countries` is deliberately absent).
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English.
