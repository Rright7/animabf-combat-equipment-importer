/**
 * Parser de munición.
 *
 * v0.1.2: ahora SÍ usa el compendio del sistema (tipo 'ammo' dentro del pack
 * 'weapons'). Aplica fuzzy match plural→singular para que "Saetas" del Excel
 * matchee con "Saeta" del compendio.
 */
import { MODULE_ID } from './constants.js';
import { findInCompendium, cloneCompendiumItem } from './compendium-match.js';

function buildUniqueAmmoMap(weapons) {
  const map = new Map();
  for (const w of weapons) {
    if (!w.ammo || w.ammo === '-' || w.ammo === '0') continue;
    const key = String(w.ammo).trim();
    if (!map.has(key)) {
      map.set(key, {
        name: key,
        quality: Number(w.ammoQuality) || 0,
        associatedWeapons: [w.name]
      });
    } else {
      map.get(key).associatedWeapons.push(w.name);
    }
  }
  return map;
}

/**
 * Construye items de munición:
 *  - Si encuentra match en el compendio, los clona conservando todos sus stats.
 *  - Si no, los crea desde cero con un schema mínimo y los marca como unmatched.
 */
export async function importAmmoToActor(actor, weapons) {
  const ammoMap = buildUniqueAmmoMap(weapons);
  if (ammoMap.size === 0) return { imported: 0, notFound: [] };

  const items = [];
  const notFound = [];

  for (const ammo of ammoMap.values()) {
    const doc = await findInCompendium('ammo', ammo.name);

    if (doc) {
      const override = {
        quality: { value: ammo.quality }
      };
      const itemData = cloneCompendiumItem(doc, override);
      itemData.flags = itemData.flags || {};
      itemData.flags[MODULE_ID] = {
        fromExcel: true,
        excelName: ammo.name,
        associatedWeapons: ammo.associatedWeapons
      };
      items.push(itemData);
    } else {
      notFound.push(ammo.name);
      // Fallback mínimo
      items.push({
        name: ammo.name,
        type: 'ammo',
        system: {
          amount: { value: 0 },
          quality: { value: ammo.quality },
          critic: { value: 'cut' },
          damage: { base: { value: 0 }, final: { value: 0 } },
          integrity: { base: { value: 0 }, final: { value: 0 } },
          breaking: { base: { value: 0 }, final: { value: 0 } },
          presence: { base: { value: 0 }, final: { value: 0 } },
          reducedArmor: { base: { value: 0 }, special: { value: 0 }, final: { value: 0 } },
          special: { value: '' }
        },
        flags: {
          [MODULE_ID]: {
            unmatched: true,
            fromExcel: true,
            associatedWeapons: ammo.associatedWeapons
          }
        }
      });
    }
  }

  await actor.createEmbeddedDocuments('Item', items);
  return { imported: items.length, notFound };
}
