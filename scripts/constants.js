/**
 * Constantes compartidas del módulo.
 */
export const MODULE_ID = 'animabf-combat-equipment-importer';
export const SYSTEM_ID = 'animabf';

// Named range del Excel comunitario con la matriz de armas (17 filas x 10 armas)
export const WEAPON_TABLE_NAMED_RANGE = 'Tabla_Combate';

// Filas dentro de Tabla_Combate (1-based, relativo al rango)
export const WEAPON_ROW = {
  NAME: 1,
  QUALITY: 2,
  KNOWLEDGE: 3,
  SIZE: 4,
  AMMO: 5,
  AMMO_QUALITY: 6,
  CRITICS: 7,
  HANDS: 8,
  UNIQUE: 9,
  ASSOCIATED: 10,
  TURN_BASE: 11,
  TURN_FINAL: 12,
  ATTACK: 13,
  BLOCK: 14,
  DODGE: 15,
  STRENGTH: 16,
  DAMAGE: 17
};

// Para armaduras: header literal en columna C de la hoja Combate
export const ARMOR_BLOCK_HEADER = 'Armadura';
export const ARMOR_BLOCK_END_HINTS = ['Restricción Movimiento:', 'Pen. Natural:', 'Desarmado'];
export const ARMOR_NAME_COL = 'C';
export const ARMOR_LOCATION_COL = 'F';
export const ARMOR_QUALITY_COL = 'H';
// Slots máximos a leer bajo el header
export const ARMOR_MAX_SLOTS = 6;
