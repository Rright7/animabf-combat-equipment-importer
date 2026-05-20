/**
 * Parser de armas del Excel.
 *
 * Usa el Named Range "Tabla_Combate" del Excel comunitario, que apunta a una
 * matriz 17 filas x 10 armas. Si el Excel cambia layout pero mantiene el
 * named range, este parser sigue funcionando sin tocar código.
 */
import { MODULE_ID, WEAPON_TABLE_NAMED_RANGE, WEAPON_ROW } from './constants.js';
import { findInCompendium, cloneCompendiumItem } from './compendium-match.js';

/**
 * Resuelve el rango "Tabla_Combate" en el workbook xlsx.js.
 * Devuelve { sheet, range: {s:{r,c}, e:{r,c}} } o null si no existe.
 */
function resolveTablaCombate(workbook, XLSX) {
  try {
    // En xlsx.js, los nombres definidos están en workbook.Workbook.Names
    const names = workbook?.Workbook?.Names ?? [];
    const target = names.find(n => (n.Name || n.name) === WEAPON_TABLE_NAMED_RANGE);
    if (!target) return null;

    // El campo puede llamarse 'Ref' o 'Sheet' + ref. Formato: "'Combate'!$AW$30:$BF$46"
    const ref = target.Ref || target.ref || '';
    const match = ref.match(/^'?([^'!]+)'?!(.+)$/);
    if (!match) return null;
    const sheetName = match[1];
    const a1Range = match[2].replace(/\$/g, '');
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) return null;
    const range = XLSX.utils.decode_range(a1Range);
    return { sheet, range, sheetName };
  } catch (err) {
    console.warn(MODULE_ID + ' | error resolviendo Tabla_Combate:', err);
    return null;
  }
}

function cellValue(sheet, row, col, XLSX) {
  const addr = XLSX.utils.encode_cell({ r: row, c: col });
  const cell = sheet[addr];
  if (!cell) return null;
  return cell.v !== undefined ? cell.v : cell.w;
}

/**
 * Mapea el string del Excel a uno de los valores que espera el sistema animabf.
 */
function mapHandsType(text) {
  if (!text) return null;
  const t = String(text).toLowerCase();
  if (t.includes('1 o 2') || t.includes('una o dos')) return 'one_or_two_hands';
  if (t.includes('dos manos') || t.includes('a dos')) return 'two_hands';
  if (t.includes('una mano') || t.includes('a una')) return 'one_hand';
  return null;
}

function mapKnowledgeType(text) {
  if (!text) return 'known';
  const t = String(text).toLowerCase();
  if (t.startsWith('similar')) return 'similar';
  if (t.startsWith('mixta')) return 'mixed';
  if (t.startsWith('distinta')) return 'different';
  return 'known';
}

/**
 * Parsea las 10 columnas de Tabla_Combate.
 * Devuelve un array de objetos { name, quality, knowledge, hands, ammo, ... }
 * para los slots que tengan nombre no vacío.
 */
export function readWeaponsFromWorkbook(workbook, XLSX) {
  const resolved = resolveTablaCombate(workbook, XLSX);
  if (!resolved) {
    console.warn(MODULE_ID + ' | Named range Tabla_Combate no encontrado en el workbook.');
    return null;
  }

  const { sheet, range } = resolved;
  const startRow = range.s.r;
  const startCol = range.s.c;
  const numCols = range.e.c - range.s.c + 1;

  const weapons = [];
  for (let i = 0; i < numCols; i++) {
    const col = startCol + i;
    const name = cellValue(sheet, startRow + WEAPON_ROW.NAME - 1, col, XLSX);
    if (!name || String(name).trim() === '' || String(name).trim() === '-') continue;

    const quality = cellValue(sheet, startRow + WEAPON_ROW.QUALITY - 1, col, XLSX);
    const knowledge = cellValue(sheet, startRow + WEAPON_ROW.KNOWLEDGE - 1, col, XLSX);
    const ammo = cellValue(sheet, startRow + WEAPON_ROW.AMMO - 1, col, XLSX);
    const ammoQuality = cellValue(sheet, startRow + WEAPON_ROW.AMMO_QUALITY - 1, col, XLSX);
    const hands = cellValue(sheet, startRow + WEAPON_ROW.HANDS - 1, col, XLSX);

    weapons.push({
      slot: i + 1,
      name: String(name).trim(),
      quality: Number(quality) || 0,
      knowledge: mapKnowledgeType(knowledge),
      ammo: (ammo && ammo !== '-' && ammo !== 0) ? String(ammo).trim() : null,
      ammoQuality: Number(ammoQuality) || 0,
      handsRaw: hands,
      hands: mapHandsType(hands)
    });
  }
  return weapons;
}

/**
 * Importa las armas al actor, buscando cada una en el compendio del sistema.
 * Devuelve { imported: N, notFound: [...] }
 */
export async function importWeaponsToActor(actor, weapons) {
  const items = [];
  const notFound = [];

  for (const w of weapons) {
    const doc = await findInCompendium('weapons', w.name);
    if (!doc) {
      notFound.push(w.name);
      // Fallback mínimo: item suelto con el nombre y la calidad. Marcamos imageless.
      items.push({
        name: w.name,
        type: 'weapon',
        system: {
          quality: { value: w.quality },
          equipped: { value: true }
        },
        flags: {
          [MODULE_ID]: { unmatched: true, slot: w.slot }
        }
      });
      continue;
    }

    // Clon del item del compendio, con overrides específicos del PJ.
    const override = {
      equipped: { value: true },
      quality: { value: w.quality },
      isKnownType: { value: w.knowledge }
    };
    // Si el arma del compendio es ONE_OR_TWO_HANDS y el Excel especifica uno
    // de los dos modos, lo aplicamos.
    if (w.hands === 'two_hands' || w.hands === 'one_hand') {
      override.equippedHand = { value: w.hands === 'two_hands' ? 'two-handed' : 'one-handed' };
    }
    const itemData = cloneCompendiumItem(doc, override);
    itemData.flags = itemData.flags || {};
    itemData.flags[MODULE_ID] = { slot: w.slot };
    items.push(itemData);
  }

  if (items.length) {
    await actor.createEmbeddedDocuments('Item', items);
  }
  return { imported: items.length, notFound };
}
