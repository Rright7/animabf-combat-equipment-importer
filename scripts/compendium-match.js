/**
 * Helpers para buscar items por nombre en los compendios del sistema animabf.
 *
 * v0.1.3:
 *   - Tabla de alias para sinónimos entre Excel comunitario y compendio
 *     del sistema (e.g. "Espada a dos manos" → "Mandoble").
 *
 * v0.1.2:
 *   - Soporte para munición: el pack 'weapons' del sistema mezcla armas (type:
 *     'weapon') y munición (type: 'ammo'). Filtramos por tipo al cargar.
 *   - Fuzzy match plural → singular (e.g. "Saetas" → "Saeta").
 */
import { SYSTEM_ID } from './constants.js';

/**
 * Alias Excel → compendio. Claves y valores normalizados (sin tildes, minúsculas).
 * Específicos por tipo lógico para evitar colisiones entre armas/armaduras/munición.
 *
 * Cómo añadir un alias nuevo:
 *   1. Ver en la consola de Foundry el warning:
 *      "Sin match para ... en compendio"
 *   2. Comprobar el nombre real en el compendio del sistema.
 *   3. Añadir aquí la entrada normalizada (minúsculas, sin tildes).
 */
const ALIASES = {
  weapons: {
    'espada a dos manos': 'mandoble'
  },
  armors: {},
  ammo: {}
};

const cache = {
  weapons: null,  // items type='weapon' del pack weapons
  armors: null,   // items type='armor' del pack armors
  ammo: null      // items type='ammo' del pack weapons (mezclado)
};

// Mapping de "tipo lógico" -> { packId, itemType }
const SOURCE_MAP = {
  weapons: { pack: 'weapons', itemType: 'weapon' },
  armors:  { pack: 'armors',  itemType: 'armor' },
  ammo:    { pack: 'weapons', itemType: 'ammo' }
};

async function loadPack(logicalType) {
  if (cache[logicalType]) return cache[logicalType];

  const cfg = SOURCE_MAP[logicalType];
  if (!cfg) {
    console.warn('animabf-combat-equipment-importer | Tipo lógico desconocido:', logicalType);
    cache[logicalType] = [];
    return [];
  }

  const packKey = SYSTEM_ID + '.' + cfg.pack;
  const pack = game.packs.get(packKey);
  if (!pack) {
    console.warn('animabf-combat-equipment-importer | Pack no encontrado:', packKey);
    cache[logicalType] = [];
    return [];
  }

  const all = await pack.getDocuments();
  const filtered = all.filter(d => d.type === cfg.itemType);
  cache[logicalType] = filtered;
  console.log('animabf-combat-equipment-importer | Pack cargado: ' + packKey + ' (' +
    filtered.length + ' items de tipo ' + cfg.itemType + ')');
  return filtered;
}

function normalize(s) {
  if (!s) return '';
  return String(s)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().trim();
}

/**
 * Intenta varias variantes para encontrar match:
 *  1. Exacto (case-insensitive, sin tildes).
 *  2. Alias conocido (tabla ALIASES).
 *  3. Quitando 's' final del input ("Saetas" → "saeta").
 *  4. Quitando 'es' final del input ("Patrones" → "patron").
 *  5. Añadiendo 's' al input por si el compendio está en plural.
 *  6. Alias aplicado tras desingularizar (e.g. "Espadas a dos manos" → "espada a dos manos" → "mandoble").
 */
export async function findInCompendium(logicalType, name) {
  if (!name) return null;
  const docs = await loadPack(logicalType);
  const target = normalize(name);
  const aliasTable = ALIASES[logicalType] || {};

  // 1) Match exacto
  let hit = docs.find(d => normalize(d.name) === target);
  if (hit) return hit;

  // 2) Alias directo
  if (aliasTable[target]) {
    const aliased = aliasTable[target];
    hit = docs.find(d => normalize(d.name) === aliased);
    if (hit) return hit;
  }

  // 3) Quitar 's' final del input
  if (target.endsWith('s')) {
    const singular = target.slice(0, -1);
    hit = docs.find(d => normalize(d.name) === singular);
    if (hit) return hit;

    // 6a) Alias tras quitar 's'
    if (aliasTable[singular]) {
      const aliased = aliasTable[singular];
      hit = docs.find(d => normalize(d.name) === aliased);
      if (hit) return hit;
    }
  }

  // 4) Quitar 'es' final del input
  if (target.endsWith('es')) {
    const stem = target.slice(0, -2);
    hit = docs.find(d => normalize(d.name) === stem);
    if (hit) return hit;

    // 6b) Alias tras quitar 'es'
    if (aliasTable[stem]) {
      const aliased = aliasTable[stem];
      hit = docs.find(d => normalize(d.name) === aliased);
      if (hit) return hit;
    }
  }

  // 5) Añadir 's' (compendio en plural)
  hit = docs.find(d => normalize(d.name) === target + 's');
  if (hit) return hit;

  return null;
}

export function cloneCompendiumItem(doc, overrideSystem = {}) {
  const obj = doc.toObject();
  delete obj._id;
  delete obj.ownership;
  obj.system = foundry.utils.mergeObject(obj.system ?? {}, overrideSystem, { inplace: false });
  return obj;
}
