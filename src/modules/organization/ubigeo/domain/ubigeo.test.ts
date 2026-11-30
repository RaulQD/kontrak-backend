import { describe, expect, it } from 'vitest';
import { sortByName } from './ubigeo';

const items = (...names: string[]) =>
  names.map((name, i) => ({ id: String(i), name }));

describe('sortByName', () => {
  it('ordena en español: la tilde no manda la palabra al final', () => {
    const result = sortByName(
      items('UCAYALI', 'ÁNCASH', 'APURÍMAC', 'AMAZONAS'),
    );
    expect(result.map((i) => i.name)).toEqual([
      'AMAZONAS',
      'ÁNCASH',
      'APURÍMAC',
      'UCAYALI',
    ]);
  });

  it('la Ñ va después de la N', () => {
    const result = sortByName(items('CAÑETE', 'CANTA', 'CAÑARIS'));
    expect(result.map((i) => i.name)).toEqual(['CANTA', 'CAÑARIS', 'CAÑETE']);
  });

  it('no modifica la lista original', () => {
    const original = items('B', 'A');
    sortByName(original);
    expect(original.map((i) => i.name)).toEqual(['B', 'A']);
  });
});
