// -----------------------------------------------------------------------------
// Dashboard widgets (manifest `widgets`, Gladys 5.1+).
//
// `luxpower_overview`: the energy flows of ONE inverter (chosen in the widget
// settings, or the only one). Live tiles are bound to the device features, so
// they follow the published states with no refresh; the status rows (channel,
// grid, operating mode, today's production) come from the last snapshot; the
// two buttons switch the operating mode.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { refreshInverter, serialOf } from './devices/index.js';
import { deviceIds } from './devices/inverter.js';
import { OPERATING_MODES } from './luxpower/service.js';
import { t } from './i18n.js';

const logger = createLogger({ name: 'widgets' });

export const OVERVIEW_WIDGET = 'luxpower_overview';
// Button action key -> operating mode (one key per button: the core refuses
// two buttons sharing an action key).
export const OVERVIEW_ACTIONS = {
  force_charge: 'forced_charge',
  self_consumption: 'self_consumption',
};

export const MODE_LABELS = {
  self_consumption: t('Self-consumption', 'Autoconsommation', 'Eigenverbrauch', 'Autoconsumo'),
  ac_charge: t('AC charge', 'Charge réseau', 'Netzladung', 'Carga de red'),
  forced_charge: t('Forced charge', 'Charge forcée', 'Zwangsladung', 'Carga forzada'),
  forced_discharge: t('Forced discharge', 'Décharge forcée', 'Zwangsentladung', 'Descarga forzada'),
};

const TRANSPORT_LABELS = {
  local: { value: t('Local', 'Locale', 'Lokal', 'Local'), color: WIDGET_COLORS.SUCCESS },
  cloud: { value: t('Cloud', 'Cloud', 'Cloud', 'Nube'), color: WIDGET_COLORS.INFO },
  unreachable: {
    value: t('Unreachable', 'Injoignable', 'Nicht erreichbar', 'Inaccesible'),
    color: WIDGET_COLORS.DANGER,
  },
};

function connectionRow(service, serial) {
  const { transport, degraded } = service.transport(serial);
  const { value, color } = TRANSPORT_LABELS[transport] ?? TRANSPORT_LABELS.unreachable;
  return {
    label: t('Connection', 'Connexion', 'Verbindung', 'Conexión'),
    icon: 'wifi',
    value: degraded
      ? t(
          `${value.en} (degraded)`,
          `${value.fr} (dégradé)`,
          `${value.de} (eingeschr.)`,
          `${value.es} (degradado)`,
        )
      : value,
    color: degraded ? WIDGET_COLORS.WARNING : color,
  };
}

function gridRow(snapshot) {
  if (snapshot?.gridConnected === false) {
    return {
      label: t('Grid', 'Réseau', 'Netz', 'Red'),
      icon: 'alert-triangle',
      value: t('Outage (backup)', 'Coupure (secours)', 'Ausfall (Backup)', 'Corte (respaldo)'),
      color: WIDGET_COLORS.DANGER,
    };
  }
  return {
    label: t('Grid', 'Réseau', 'Netz', 'Red'),
    icon: 'zap',
    value: snapshot
      ? t('Available', 'Disponible', 'Verfügbar', 'Disponible')
      : t('Unknown', 'Inconnu', 'Unbekannt', 'Desconocido'),
    color: snapshot ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
  };
}

function resolveSerial(gladys, service, settings) {
  try {
    return serialOf(gladys, service, settings?.device);
  } catch {
    return null;
  }
}

export const WIDGETS = {
  [OVERVIEW_WIDGET]: {
    async get(gladys, { settings, service }) {
      logger.debug(`onWidgetGet <- ${OVERVIEW_WIDGET}`);
      const serial = resolveSerial(gladys, service, settings);
      if (!serial) {
        return {
          ttl_seconds: 300,
          components: [
            {
              type: 'text',
              text: t(
                'Choose an inverter in the widget settings.',
                'Choisissez un onduleur dans les réglages du widget.',
                'Wählen Sie einen Wechselrichter in den Widget-Einstellungen.',
                'Elija un inversor en los ajustes del widget.',
              ),
            },
          ],
        };
      }
      const ids = deviceIds(gladys, serial);
      const snapshot = service.lastSnapshot(serial);
      const device = ids.device;
      return {
        // The status rows follow the polls: index.js nudges the widget after
        // every read, the TTL is a safety net.
        ttl_seconds: 120,
        components: [
          {
            type: 'gauge',
            label: t('Battery', 'Batterie', 'Batterie', 'Batería'),
            device_feature: ids.feature('battery-soc'),
          },
          {
            type: 'value',
            label: t('Solar', 'Solaire', 'Solar', 'Solar'),
            icon: 'sun',
            device_feature: ids.feature('pv-power'),
          },
          {
            type: 'value',
            label: t('House', 'Maison', 'Haus', 'Casa'),
            icon: 'home',
            device_feature: ids.feature('consumption-power'),
          },
          {
            type: 'value',
            label: t('Grid import', 'Import réseau', 'Netzbezug', 'Importación red'),
            icon: 'download',
            device_feature: ids.feature('grid-import-power'),
          },
          {
            type: 'status',
            items: [
              connectionRow(service, serial),
              gridRow(snapshot),
              {
                label: t('Mode', 'Mode', 'Modus', 'Modo'),
                icon: 'battery-charging',
                value: snapshot
                  ? MODE_LABELS[snapshot.mode]
                  : t('Unknown', 'Inconnu', 'Unbekannt', 'Desconocido'),
                color:
                  snapshot?.mode === 'self_consumption'
                    ? WIDGET_COLORS.SUCCESS
                    : WIDGET_COLORS.INFO,
              },
              {
                label: t('Solar today', "Solaire aujourd'hui", 'Solar heute', 'Solar hoy'),
                icon: 'sun',
                value: snapshot?.pvToday ?? 0,
                color: WIDGET_COLORS.NEUTRAL,
              },
            ],
          },
          {
            type: 'chart',
            chart_type: 'area',
            title: t(
              'Solar and house (W)',
              'Solaire et maison (W)',
              'Solar und Haus (W)',
              'Solar y casa (W)',
            ),
            device_features: [ids.feature('pv-power'), ids.feature('consumption-power')],
            interval: 'last-day',
          },
          {
            type: 'button',
            label: t('Force charge', 'Forcer la charge', 'Laden erzwingen', 'Forzar carga'),
            icon: 'battery-charging',
            style: 'secondary',
            action: { key: 'force_charge', params: { device } },
          },
          {
            type: 'button',
            label: MODE_LABELS.self_consumption,
            icon: 'refresh-cw',
            style: 'primary',
            action: { key: 'self_consumption', params: { device } },
          },
        ],
      };
    },

    async action(gladys, { actionKey, params, config, service }) {
      logger.info(`onWidgetAction <- ${OVERVIEW_WIDGET}.${actionKey}`);
      const mode = OVERVIEW_ACTIONS[actionKey];
      if (!mode || !OPERATING_MODES[mode]) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      const serial = serialOf(gladys, service, params.device);
      await service.setMode(serial, mode);
      await refreshInverter(gladys, service, serial, config).catch(() => {});
      const label = MODE_LABELS[mode];
      return t(
        `Mode applied: ${label.en}.`,
        `Mode appliqué : ${label.fr}.`,
        `Modus angewendet: ${label.de}.`,
        `Modo aplicado: ${label.es}.`,
      );
    },
  },
};

/** Ask the core to re-pull every widget now (fire-and-forget, rate-limited). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
