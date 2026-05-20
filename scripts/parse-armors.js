/**
 * Parser de armaduras del Excel.
 * v0.1.1: NO sobrescribimos localization — el compendio ya viene correcto
 * (Coronilla → "head", Segmentada → "nightdress", etc.) y nuestro override
 * con el string del Excel rompía la distinción cabeza/cuerpo.
 */
import {
  MODULE_ID,
  ARMOR_BLOCK_HEADER,
  ARMOR_BLOCK_END_HINTS,
  ARMOR_NAME_COL,
  ARMOR_LOCATION_COL,
  ARMOR_QUALITY_COL,
  ARMOR_MAX_SLOTS
} from './constants.js';
import { findInCompendium, cloneCompendiumItem } from './compendium-match.js';

function colLetterToIndex(letter) {
  let n = 0;
  for (const c of letter.toUpperCase()) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}

function cellValue(sheet, row, col, XLSX) {
  const addr = XLSX.utils.encode_cell({ r: row, c: col });
  const cell = sheet[addr];
  if (!cell) return null;
  return cell.v !== undefined ? cell.v : cell.w;
}

function findArmorBlockStart(workbook, XLSX) {
  const sheet = workbook.Sheets['Combate'];
  if (!sheet) return null;
  const nameCol = colLetterToIndex(ARMOR_NAME_COL);

  for (let row = 0; row < 40; row++) {
    const v = cellValue(sheet, row, nameCol, XLSX);
    if (v && String(v).trim() === ARMOR_BLOCK_HEADER) {
      const nextRowF = cellValue(sheet, row + 1, colLetterToIndex(ARMOR_LOCATION_COL), XLSX);
      if (nextRowF && String(nextRowF).toLowerCase().includes('localiz')) {
        return { sheet, dataStartRow: row + 2 };
      }
      const sameRowF = cellValue(sheet, row, colLetterToIndex(ARMOR_LOCATION_COL), XLSX);
      if (sameRowF && String(sameRowF).toLowerCase().includes('localiz')) {
        return { sheet, dataStartRow: row + 1 };
      }
    }
  }
  return null;
}

function isEndOfBlock(text) {
  if (!text) return false;
  const t = String(text).trim();
  return ARMOR_BLOCK_END_HINTS.some(h => t.toLowerCase().startsWith(h.toLowerCase()));
}

export function readArmorsFromWorkbook(workbook, XLSX) {
  const found = findArmorBlockStart(workbook, XLSX);
  if (!found) {
    console.warn(MODULE_ID + ' | Header "Armadura" no encontrado en la hoja Combate.');
    return null;
  }

  const { sheet, dataStartRow } = found;
  const nameCol = colLetterToIndex(ARMOR_NAME_COL);
  const locationCol = colLetterToIndex(ARMOR_LOCATION_COL);
  const qualityCol = colLetterToIndex(ARMOR_QUALITY_COL);

  const armors = [];
  for (let i = 0; i < ARMOR_MAX_SLOTS; i++) {
    const row = dataStartRow + i;
    const name = cellValue(sheet, row, nameCol, XLSX);
    if (isEndOfBlock(name)) break;
    if (!name || String(name).trim() === '' || String(name).trim() === '0') continue;

    const location = cellValue(sheet, row, locationCol, XLSX);
    const quality = cellValue(sheet, row, qualityCol, XLSX);

    armors.push({
      slot: i + 1,
      name: String(name).trim(),
      location: location ? String(location).trim() : null,
      quality: Number(quality) || 0
    });
  }
  return armors;
}

export async function importArmorsToActor(actor, armors) {
  const items = [];
  const notFound = [];

  for (const a of armors) {
    const doc = await findInCompendium('armors', a.name);
    if (!doc) {
      notFound.push(a.name);
      items.push({
        name: a.name,
        type: 'armor',
        system: {
          quality: { value: a.quality },
          equipped: { value: true }
        },
        flags: { [MODULE_ID]: { unmatched: true, slot: a.slot } }
      });
      continue;
    }

    // CRITICAL: NO sobrescribir 'localization' — el compendio ya viene con
    // la localización correcta (head / breastplate / nightdress / complete)
    // y el sistema usa ese campo para distinguir armaduras de cabeza vs cuerpo
    // en mutateTotalArmor.js.
    const override = {
      equipped: { value: true },
      quality: { value: a.quality }
    };
    const itemData = cloneCompendiumItem(doc, override);
    itemData.flags = itemData.flags || {};
    itemData.flags[MODULE_ID] = { slot: a.slot, locationFromExcel: a.location };
    items.push(itemData);
  }

  if (items.length) {
    await actor.createEmbeddedDocuments('Item', items);
  }
  return { imported: items.length, notFound };
}
