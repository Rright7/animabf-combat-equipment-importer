# ABF Importer Fix

Módulo *companion* para el sistema [AnimaBeyondFoundry](https://github.com/AnimaBeyondDevelop/AnimaBeyondFoundry) en Foundry VTT v13.

Extiende el importador de fichas de Excel del sistema para importar **armas, armaduras y munición** vinculadas al compendio del sistema. El sistema base no las importa: se quedaba la sección de combate vacía y había que rellenarla a mano.

## Qué hace

- Lee del Excel comunitario el bloque de **armas** (hasta 10 slots) y **armaduras** (cuerpo + yelmo) y los añade al actor recién creado.
- Cada arma/armadura se vincula al item correspondiente del compendio del sistema (`(ES) Armas`, `(ES) Armaduras`). Eso da iconos, stats canónicos y recálculos correctos.
- Sobrescribe solo los datos específicos del PJ (calidad, modo de empuñadura, equipada).
- Si el nombre no aparece en el compendio, crea un item suelto con los datos del Excel como fallback y avisa al GM.

## Robustez frente a cambios del Excel

- **Armas**: usa el Named Range `Tabla_Combate` del Excel. Si los autores cambian filas/columnas, el rango se actualiza solo dentro del Excel y este módulo sigue funcionando.
- **Armaduras**: anclaje por texto literal "Armadura" como header de bloque. Si renombrasen ese texto romperían el resto del Excel, así que es estable.

## Estado actual

v0.1.0 — primera versión funcional en testing local. Pendiente de publicación pública.

## Compatibilidad

- Foundry VTT v13
- Sistema `animabf` 2.2.0+
