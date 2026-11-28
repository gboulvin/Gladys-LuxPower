// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen. Each handler
// resolves the multi-language message shown under the button.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { refreshInverter, serialOf } from './devices/index.js';
import { MODE_LABELS } from './widgets.js';
import { t } from './i18n.js';

const logger = createLogger({ name: 'actions' });

export const ACTIONS = {
  // Log in / reach the datalogger and read every inverter once.
  async test_connection(gladys, { config, service }) {
    if (!service.hasCloud && !service.hasLocal) {
      return t(
        'Nothing to test: enter your LuxPower account or your datalogger first.',
        "Rien à tester : renseignez d'abord votre compte LuxPower ou votre datalogger.",
        'Nichts zu testen: Geben Sie zuerst Ihr LuxPower-Konto oder Ihren Datenlogger ein.',
        'Nada que probar: introduzca primero su cuenta LuxPower o su datalogger.',
      );
    }
    try {
      const inventory = await service.refreshInventory();
      const lines = [];
      for (const inverter of inventory) {
        const s = await refreshInverter(gladys, service, inverter.serial, config);
        const { transport } = service.transport(inverter.serial);
        lines.push(
          `${inverter.serial} (${transport}): ${s.batterySoc ?? '?'} %, ${s.pvPower ?? '?'} W`,
        );
      }
      const summary = lines.join(' · ');
      return t(
        `${inventory.length} inverter(s) found. ${summary}`,
        `${inventory.length} onduleur(s) trouvé(s). ${summary}`,
        `${inventory.length} Wechselrichter gefunden. ${summary}`,
        `${inventory.length} inversor(es) encontrado(s). ${summary}`,
      );
    } catch (err) {
      logger.warn(`test_connection failed: ${err.message}`);
      return t(
        `Connection failed: ${err.message}`,
        `Échec de la connexion : ${err.message}`,
        `Verbindung fehlgeschlagen: ${err.message}`,
        `Error de conexión: ${err.message}`,
      );
    }
  },

  // Apply an operating mode from the Configuration screen.
  async set_operating_mode(gladys, { fields, config, service }) {
    const serial = serialOf(gladys, service, fields.device);
    await service.setMode(serial, fields.mode);
    await refreshInverter(gladys, service, serial, config).catch(() => {});
    const label = MODE_LABELS[fields.mode];
    return t(
      `Mode applied: ${label.en}.`,
      `Mode appliqué : ${label.fr}.`,
      `Modus angewendet: ${label.de}.`,
      `Modo aplicado: ${label.es}.`,
    );
  },
};
