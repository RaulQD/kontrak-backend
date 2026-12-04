import { createHash } from 'node:crypto';

/**
 * Código estable para un puesto (D2): slug del nombre + hash corto.
 * El hash evita colisiones entre variantes que sí son distintas para el
 * Excel ("ANFITRION(A) C" vs "ANFITRION(A)C") y mantiene el largo ≤ 20.
 * Lo usan el seed y el alta por la API, para que todos los códigos sigan
 * la misma regla. No cambia si después se renombra el puesto.
 */
export const positionCode = (name: string): string => {
  const slug = name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const hash = createHash('sha1').update(name).digest('hex').slice(0, 4);
  return `${slug.slice(0, 15)}_${hash}`;
};
