/**
 * ABF Importer Fix — punto de entrada.
 *
 * v0.1.2:
 *   - Fix bug yelmo/armadura (no sobrescribir localization).
 *   - Importación de munición vinculada al compendio (tipo 'ammo' dentro del
 *     pack 'weapons') con fuzzy match plural→singular.
 */

import { MODULE_ID, SYSTEM_ID } from './constants.js';
import { readWeaponsFromWorkbook, importWeaponsToActor } from './parse-weapons.js';
import { readArmorsFromWorkbook, importArmorsToActor } from './parse-armors.js';
import { importAmmoToActor } from './parse-ammo.js';

let lastWorkbook = null;
let lastXLSX = null;

function registerSettings() {
  game.settings.register(MODULE_ID, 'enableImporter', {
    name: 'animabf-combat-equipment-importer.settings.enableImporter.name',
    hint: 'animabf-combat-equipment-importer.settings.enableImporter.hint',
    scope: 'world', config: true, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, 'notifyOnMissingMatch', {
    name: 'animabf-combat-equipment-importer.settings.notifyOnMissingMatch.name',
    hint: 'animabf-combat-equipment-importer.settings.notifyOnMissingMatch.hint',
    scope: 'world', config: true, type: Boolean, default: true
  });
}

async function patchActorDirectory() {
  try {
    const dirModule = await import('/systems/animabf/module/SidebarDirectories/ABFActorDirectory.js');
    const xlsxModule = await import('/systems/animabf/node_modules/xlsx/xlsx.js');
    lastXLSX = xlsxModule;

    const Klass = dirModule.default;
    if (!Klass || !Klass.prototype || Klass.prototype.__abfImporterPatched) return;

    const originalRead = Klass.prototype.readExcelData;
    Klass.prototype.readExcelData = async function patched(file) {
      try {
        const buf = await file.arrayBuffer();
        const wb = xlsxModule.read(buf, { type: 'array', cellNF: false, cellStyles: false });
        lastWorkbook = wb;
        console.log(MODULE_ID + ' | workbook capturado para post-procesado');
      } catch (e) {
        console.warn(MODULE_ID + ' | error capturando workbook:', e);
        lastWorkbook = null;
      }
      return originalRead.call(this, file);
    };

    Klass.prototype.__abfImporterPatched = true;
    console.log(MODULE_ID + ' | ABFActorDirectory.readExcelData parcheado');
  } catch (err) {
    console.warn(MODULE_ID + ' | no se pudo parchear el sistema:', err);
  }
}

async function processImportedActor(actor) {
  if (!lastWorkbook || !lastXLSX) return;
  if (!game.settings.get(MODULE_ID, 'enableImporter')) return;
  if (actor.getFlag(MODULE_ID, 'importedExtras')) return;

  await actor.setFlag(MODULE_ID, 'importedExtras', true);

  try {
    const weapons = readWeaponsFromWorkbook(lastWorkbook, lastXLSX);
    if (weapons === null) {
      ui.notifications?.warn(game.i18n.localize('animabf-combat-equipment-importer.notif.notExcel'));
      return;
    }
    const wRes = weapons.length
      ? await importWeaponsToActor(actor, weapons)
      : { imported: 0, notFound: [] };

    const ammoRes = weapons.length
      ? await importAmmoToActor(actor, weapons)
      : { imported: 0, notFound: [] };

    const armors = readArmorsFromWorkbook(lastWorkbook, lastXLSX) ?? [];
    const aRes = armors.length
      ? await importArmorsToActor(actor, armors)
      : { imported: 0, notFound: [] };

    const parts = [];
    parts.push(wRes.imported + ' armas');
    parts.push(aRes.imported + ' armaduras');
    if (ammoRes.imported > 0) parts.push(ammoRes.imported + ' munición');
    ui.notifications?.info('ABF Importer: ' + parts.join(', ') + ' importadas.');

    if (game.settings.get(MODULE_ID, 'notifyOnMissingMatch')) {
      for (const n of (wRes.notFound || [])) {
        ui.notifications?.warn(
          game.i18n.format('animabf-combat-equipment-importer.notif.notFound', { type: 'Arma', name: n })
        );
      }
      for (const n of (aRes.notFound || [])) {
        ui.notifications?.warn(
          game.i18n.format('animabf-combat-equipment-importer.notif.notFound', { type: 'Armadura', name: n })
        );
      }
      for (const n of (ammoRes.notFound || [])) {
        ui.notifications?.warn(
          game.i18n.format('animabf-combat-equipment-importer.notif.notFound', { type: 'Munición', name: n })
        );
      }
    }

    lastWorkbook = null;
    actor.sheet?.render(false);
  } catch (err) {
    console.warn(MODULE_ID + ' | error procesando extras:', err);
  }
}

Hooks.once('init', () => {
  console.log(MODULE_ID + ' | Inicializando');
  registerSettings();
});

Hooks.once('ready', async () => {
  if (game.system?.id !== SYSTEM_ID) {
    console.warn(MODULE_ID + ' | Sistema actual: ' + game.system?.id + ', requiere ' + SYSTEM_ID);
    return;
  }
  await patchActorDirectory();
  Hooks.on('renderActorSheet', (app) => {
    const actor = app.actor;
    if (!actor) return;
    if (lastWorkbook) processImportedActor(actor);
  });
  console.log(MODULE_ID + ' | Activo. Sistema: ' + game.system.id);
});
