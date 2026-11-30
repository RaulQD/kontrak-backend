import { describe, expect, it } from 'vitest';
import { isValidRuc } from './ruc';

describe('isValidRuc', () => {
  it.each(['20603381697', '20131312955'])('acepta %s', (ruc) => {
    expect(isValidRuc(ruc)).toBe(true);
  });

  // 11 − resto: si da 10 el verificador es 0; si da 11, es 1.
  it('verificador 0 cuando 11 − resto = 10', () => {
    expect(isValidRuc('20100000050')).toBe(true);
  });
  it('verificador 1 cuando 11 − resto = 11', () => {
    expect(isValidRuc('20100000131')).toBe(true);
  });

  it.each([
    ['dígito verificador incorrecto', '20603381698'],
    ['10 dígitos', '2060338169'],
    ['12 dígitos', '206033816970'],
    ['con letras', '2060338169A'],
    ['con espacios', '20603381 697'],
    ['vacío', ''],
  ])('rechaza: %s', (_caso, ruc) => {
    expect(isValidRuc(ruc)).toBe(false);
  });
});
