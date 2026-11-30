/**
 * Catálogo INEI de ubigeo (US-029). El código de un distrito es jerárquico,
 * DDPPdd: los primeros 2 dígitos son el departamento y los primeros 4, la
 * provincia. Por eso no hay tablas de departamentos ni de provincias.
 */
export type UbigeoItem = { id: string; name: string };

export const DEPARTMENT_ID_PATTERN = /^\d{2}$/;
export const PROVINCE_ID_PATTERN = /^\d{4}$/;

// Orden alfabético en español, sin depender de la collation de la base:
// con C.UTF-8, "ÁNCASH" quedaría después de "UCAYALI".
const COLLATOR = new Intl.Collator('es', { sensitivity: 'base' });

export const sortByName = (items: UbigeoItem[]): UbigeoItem[] =>
  [...items].sort((a, b) => COLLATOR.compare(a.name, b.name));
