// -----------------------------------------------------------------------------
// Scene triggers fired by the inverters (manifest `scene_triggers`).
//
// A trigger is an EVENT, fired once per transition between two successive
// snapshots of the same inverter — never once per poll while a condition
// holds. The first snapshot after a (re)start only sets the reference: an
// inverter already off-grid at startup does not fire `grid_outage`.
// -----------------------------------------------------------------------------

export const TRIGGERS = {
  GRID_OUTAGE: 'grid_outage',
  GRID_RESTORED: 'grid_restored',
  BATTERY_LOW: 'battery_low',
  BATTERY_FULL: 'battery_full',
};

export const SCENE_TRIGGER_KEYS = Object.values(TRIGGERS);

const FULL_SOC = 100;

/**
 * Events between two snapshots.
 * @param {object | null} previous previous snapshot of the inverter
 * @param {object} current new snapshot
 * @param {{ low_battery_threshold: number }} config
 * @returns {{ key: string, data: Record<string, string | number> }[]}
 */
export function detectEvents(previous, current, config) {
  if (!previous) return [];
  const events = [];
  const data = {
    battery_level: current.batterySoc ?? 0,
    grid_voltage: current.gridVoltage ?? 0,
  };
  if (previous.gridConnected === true && current.gridConnected === false) {
    events.push({ key: TRIGGERS.GRID_OUTAGE, data });
  }
  if (previous.gridConnected === false && current.gridConnected === true) {
    events.push({ key: TRIGGERS.GRID_RESTORED, data });
  }
  const before = previous.batterySoc;
  const now = current.batterySoc;
  if (typeof before === 'number' && typeof now === 'number') {
    const threshold = config.low_battery_threshold;
    if (before >= threshold && now < threshold) {
      events.push({ key: TRIGGERS.BATTERY_LOW, data });
    }
    if (before < FULL_SOC && now >= FULL_SOC) {
      events.push({ key: TRIGGERS.BATTERY_FULL, data });
    }
  }
  return events;
}
