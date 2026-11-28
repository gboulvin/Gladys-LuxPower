# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-11-28

### Added

- LuxPower hybrid inverters (SNA, LXP-LB, LXP-12K, LXP-3600 ACS…) as Gladys
  devices: solar production, battery level and power, battery energy indexes,
  battery voltage and temperature, grid import/export power and indexes, grid
  voltage and availability, inverter and backup (EPS) output, house
  consumption, inverter temperature.
- Controllable switches: AC charge, forced charge and forced discharge.
- Cloud connection through the LuxPower View portal, with a server per region
  (Europe, United States, Americas, Asia Pacific, Middle East & Africa, China)
  or a custom URL.
- Local connection through the WiFi/LAN datalogger (TCP port 8000), without
  the cloud. With both connections, the "Prefer the local connection" toggle
  picks the channel used first; a fallback shows as a degraded transport
  badge.
- Scene triggers: grid outage, grid restored, battery low (configurable
  threshold) and battery full.
- Scene actions: set the battery mode, set the battery limits (AC charge stop
  level, discharge cut-off, charge and discharge power) and read the inverter.
- "LuxPower overview" dashboard widget: battery gauge, live solar, house and
  grid import, connection, grid status, battery mode, production of the day,
  24-hour chart, force charge and self-consumption buttons.
- Configuration actions: test the connection, change the battery mode.
- English, French, German and Spanish texts and user documentation.

[Unreleased]: https://github.com/gboulvin/Gladys-LuxPower/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/gboulvin/Gladys-LuxPower/releases/tag/v1.0.0
