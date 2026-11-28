// -----------------------------------------------------------------------------
// Entry point of the LuxPower integration for Gladys Assistant.
//
// Wiring only: the SDK handlers are registered BEFORE connect() and delegate
// to the modules of src/. The LuxPower service (cloud + local datalogger) is
// rebuilt on every configuration change.
//
// Environment variables provided by the Gladys supervisor to the container
// (read by the SDK): GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN,
// GLADYS_INTEGRATION_SELECTOR.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { LuxPowerService } from './src/luxpower/service.js';
import {
  buildDiscoveredDevices,
  buildTransportEntries,
  createPoller,
  setFeatureValue,
} from './src/devices/index.js';
import { ACTIONS } from './src/actions.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';
import { t } from './src/i18n.js';

const gladys = new GladysIntegration();

let config = normalizeConfig();
let service = new LuxPowerService(config);

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> refreshing the LuxPower inventory');
  await service.refreshInventory();
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, service));
});

// --- Command: the user toggles a switch --------------------------------------
gladys.onSetValue(async (device, feature, value) => {
  logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
  await setFeatureValue(gladys, service, { device, feature, value });
  await publishDeviceTransports();
});

// --- Polling ------------------------------------------------------------------
const pollDevice = createPoller();
gladys.onPoll(async (device) => {
  try {
    if (await pollDevice(gladys, service, device, config)) {
      await publishDeviceTransports();
      refreshWidgets(gladys);
    }
  } catch (err) {
    // The inverter is unreachable on every channel: the badge says so.
    await publishDeviceTransports().catch(() => {});
    throw err;
  }
});

// --- Manifest actions (Configuration screen) ---------------------------------
for (const [key, handler] of Object.entries(ACTIONS)) {
  gladys.onAction(key, (fields) => handler(gladys, { fields, config, service }));
}

// --- Scene actions ------------------------------------------------------------
for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(key, async (fields) => {
    const outputs = await handler(gladys, { fields, config, service });
    await publishDeviceTransports().catch(() => {});
    return outputs;
  });
}

// --- Dashboard widgets --------------------------------------------------------
for (const [key, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(key, (request) => widget.get(gladys, { ...request, config, service }));
  gladys.onWidgetAction(key, (actionKey, params, { settings }) =>
    widget.action(gladys, { actionKey, params, settings, config, service }),
  );
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  await initialize(newConfig);
});

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  await initialize(await gladys.getConfig().catch(() => ({})));
});

async function initialize(rawConfig) {
  config = normalizeConfig(rawConfig);
  service = new LuxPowerService(config);
  if (!service.hasCloud && !service.hasLocal) {
    await gladys
      .setConnectionStatus(
        false,
        t(
          'Enter your LuxPower account or your datalogger to start.',
          'Renseignez votre compte LuxPower ou votre datalogger pour commencer.',
          'Geben Sie Ihr LuxPower-Konto oder Ihren Datenlogger ein.',
          'Introduzca su cuenta LuxPower o su datalogger para empezar.',
        ),
      )
      .catch(() => {});
    return;
  }
  try {
    const inventory = await service.refreshInventory();
    await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, service));
    await publishDeviceTransports();
    refreshWidgets(gladys);
    logger.info(`${inventory.length} LuxPower inverter(s) found`);
    await gladys.setConnectionStatus(true);
  } catch (err) {
    logger.error(`Initialization failed: ${err.message}`);
    await gladys
      .setConnectionStatus(
        false,
        t(
          'Cannot reach LuxPower: check the account, the server region or the datalogger.',
          'LuxPower injoignable : vérifiez le compte, la région du serveur ou le datalogger.',
          'LuxPower nicht erreichbar: Konto, Serverregion oder Datenlogger prüfen.',
          'LuxPower inaccesible: compruebe la cuenta, la región del servidor o el datalogger.',
        ),
      )
      .catch(() => {});
  }
}

async function publishDeviceTransports() {
  const entries = buildTransportEntries(gladys, service);
  if (entries.length > 0) {
    await gladys.publishTransports(entries);
  }
}

// --- Graceful shutdown -------------------------------------------------------
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

logger.info('Starting the LuxPower integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
