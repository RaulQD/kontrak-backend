import { describe, expect, it } from 'vitest';
import { InvalidPositionDataError } from '../errors/position-error';
import { positionCode } from '../position-code';
import { Position, type PositionProps } from './position.entity';

const ID = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-28T12:00:00.000Z');

const props = (over: Partial<PositionProps> = {}): PositionProps => ({
  name: 'ANFITRION(A)',
  sctrRiskLevel: 'ALTO',
  requiresSctr: true,
  minSalary: '1130.00',
  maxSalary: '1500.00',
  sunatOccupationCode: '913201',
  divisionId: null,
  ...over,
});

const create = (over: Partial<PositionProps> = {}) =>
  Position.create(props(over), ID, NOW);

describe('Position', () => {
  it('normaliza el nombre (D1): sin espacios a los lados, uno solo entre palabras y en mayúsculas', () => {
    const position = create({ name: '  supervisor   de  playa ' });
    expect(position.name).toBe('SUPERVISOR DE PLAYA');
  });

  it('genera el código desde el nombre normalizado, con la misma regla del seed (D2)', () => {
    const position = create({ name: ' anfitrion(a)  c ' });
    expect(position.code).toBe(positionCode('ANFITRION(A) C'));
    expect(position.code).toMatch(/^ANFITRION_A_C_[0-9a-f]{4}$/);
    expect(position.code.length).toBeLessThanOrEqual(20);
  });

  it('deja los sueldos con 2 decimales (D4)', () => {
    const position = create({ minSalary: '1130', maxSalary: ' 1500.5 ' });
    expect(position.minSalary).toBe('1130.00');
    expect(position.maxSalary).toBe('1500.50');
  });

  it('acepta los opcionales en null', () => {
    const position = create({
      minSalary: null,
      maxSalary: null,
      sunatOccupationCode: null,
    });
    expect(position.toProps()).toMatchObject({
      minSalary: null,
      maxSalary: null,
      sunatOccupationCode: null,
    });
  });

  it('acepta un mínimo igual al máximo', () => {
    expect(() =>
      create({ minSalary: '1500', maxSalary: '1500.00' }),
    ).not.toThrow();
  });

  it.each([
    ['nombre vacío', { name: '   ' }],
    ['nombre de 201 caracteres', { name: 'A'.repeat(201) }],
    ['nivel de riesgo que no existe', { sctrRiskLevel: 'MEDIO' as 'ALTO' }],
    ['sueldo negativo', { minSalary: '-1' }],
    ['sueldo con 3 decimales', { minSalary: '1500.123' }],
    ['sueldo de 11 enteros', { maxSalary: '12345678901' }],
    ['sueldo que no es número', { maxSalary: 'mil' }],
    ['código SUNAT de 5 dígitos', { sunatOccupationCode: '12345' }],
    ['código SUNAT con letras', { sunatOccupationCode: '91320A' }],
  ])('rechaza %s', (_caso, over) => {
    expect(() => create(over)).toThrow(InvalidPositionDataError);
  });

  it('rechaza un mínimo mayor que el máximo, comparando sin punto flotante', () => {
    expect(() => create({ minSalary: '1500.01', maxSalary: '1500' })).toThrow(
      'El sueldo mínimo (1500.01) no puede ser mayor que el máximo (1500.00)',
    );
  });

  describe('withPatch', () => {
    const original = create();

    it('cambia solo lo enviado e ignora undefined', () => {
      const next = original.withPatch({
        sctrRiskLevel: 'BAJO',
        maxSalary: undefined,
      });
      expect(next.toProps()).toEqual({
        ...original.toProps(),
        sctrRiskLevel: 'BAJO',
      });
    });

    it('null borra un opcional', () => {
      expect(original.withPatch({ minSalary: null }).minSalary).toBeNull();
    });

    it('renombrar no cambia el código (D2)', () => {
      const next = original.withPatch({ name: 'anfitrion senior' });
      expect(next.name).toBe('ANFITRION SENIOR');
      expect(next.code).toBe(original.code);
    });

    it('compara un solo monto contra el que ya estaba guardado', () => {
      expect(() => original.withPatch({ maxSalary: '1000' })).toThrow(
        'El sueldo mínimo (1130.00) no puede ser mayor que el máximo (1000.00)',
      );
    });

    it('no modifica el puesto original', () => {
      original.withPatch({ name: 'OTRO' });
      expect(original.name).toBe('ANFITRION(A)');
    });
  });

  describe('división (US-034, D12)', () => {
    // Con letras a propósito: un id solo de dígitos no cambia con toLowerCase().
    const DIVISION = 'c1d2e3f4-a5b6-4c7d-ae9f-2a3b4c5d6e7f';

    it('guarda el id en minúsculas, también al aplicar un PATCH', () => {
      const position = create({ divisionId: ` ${DIVISION.toUpperCase()} ` });
      expect(position.divisionId).toBe(DIVISION);
      expect(
        create().withPatch({ divisionId: DIVISION.toUpperCase() }).divisionId,
      ).toBe(DIVISION);
    });

    it('rechaza una división que no es un UUID', () => {
      expect(() => create({ divisionId: 'valet' })).toThrow(
        InvalidPositionDataError,
      );
    });

    it('null la quita y undefined la conserva', () => {
      const position = create({ divisionId: DIVISION });
      expect(position.withPatch({ divisionId: null }).divisionId).toBeNull();
      expect(position.withPatch({ divisionId: undefined }).divisionId).toBe(
        DIVISION,
      );
    });
  });
});
