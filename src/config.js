// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user from the `config_schema` of
// `gladys-assistant-integration.json`; the SDK fetches it (`getConfig()`) and
// notifies every change (`onConfigUpdated()`). This module provides the
// defaults and normalizes the received object.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values of the manifest.
export const DEFAULT_CONFIG = {
  cloud_server: 'eu',
  cloud_custom_url: '',
  username: '',
  password: '',
  dongle_host: '',
  dongle_port: 8000,
  dongle_serial: '',
  inverter_serial: '',
  // Seconds between two reads of an inverter. Gladys polls at most once a
  // minute: slower intervals are applied by skipping polls.
  poll_frequency: 60,
  // State of charge (%) under which the `battery_low` scene trigger fires.
  low_battery_threshold: 20,
  // Reserved key (NOT in config_schema): the manifest declares both 'local'
  // and 'cloud' transports, so Gladys shows a "Prefer the local connection"
  // toggle and sends the user's choice here. Defaults to true.
  GLADYS_PREFER_LOCAL: true,
};

const trimmed = (value) => (typeof value === 'string' ? value.trim() : '');
const bounded = (value, fallback, min, max) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    cloud_server: trimmed(raw.cloud_server) || DEFAULT_CONFIG.cloud_server,
    cloud_custom_url: trimmed(raw.cloud_custom_url),
    username: trimmed(raw.username),
    password: typeof raw.password === 'string' ? raw.password : '',
    dongle_host: trimmed(raw.dongle_host),
    dongle_port: bounded(raw.dongle_port, DEFAULT_CONFIG.dongle_port, 1, 65535),
    // Serials are printed in upper case on the labels; the protocol needs them
    // exactly as the inverter reports them.
    dongle_serial: trimmed(raw.dongle_serial).toUpperCase(),
    inverter_serial: trimmed(raw.inverter_serial).toUpperCase(),
    poll_frequency: bounded(raw.poll_frequency, DEFAULT_CONFIG.poll_frequency, 60, 3600),
    low_battery_threshold: bounded(
      raw.low_battery_threshold,
      DEFAULT_CONFIG.low_battery_threshold,
      1,
      99,
    ),
    GLADYS_PREFER_LOCAL: raw.GLADYS_PREFER_LOCAL !== false,
  };
}
