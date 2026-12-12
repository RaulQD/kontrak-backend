import { describe, expect, it } from 'vitest';
import { InvalidDivisionDataError } from '../errors/division.error';
import { Division, type DivisionProps } from './division.entity';

const ID = 'd1a2b3c4-d5e6-4f7a-8b9c-0d1e2f3a4b5c';
const NOW = new Date('2027-01-11T12:00:00.000Z');
// Con letras a propósito: un id solo de dígitos no cambia con toLowerCase().
const MANAGER = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';

const props = (over: Partial<DivisionProps> = {}): DivisionProps => ({
  code: 'VALET',
  name: 'Valet',
  managerEmployeeId: MANAGER,
  ...over,
});

describe('Division', () => {
  it('normaliza: código en mayúsculas, nombre sin espacios e id del jefe en minúsculas', () => {
    const division = Division.create(
      props({
        code: ' valet-01 ',
        name: '  Valet Parking  ',
        managerEmployeeId: ` ${MANAGER.toUpperCase()} `,
      }),
      ID,
      NOW,
    );
    expect(division.toProps()).toEqual({
      code: 'VALET-01',
      name: 'Valet Parking',
      managerEmployeeId: MANAGER,
    });
  });

  it('acepta una división sin jefe', () => {
    const division = Division.create(
      props({ managerEmployeeId: null }),
      ID,
      NOW,
    );
    expect(division.managerEmployeeId).toBeNull();
  });

  it.each([
    ['código con espacios', { code: 'VALET 01' }],
    ['código con caracteres no permitidos', { code: 'VALET_01' }],
    ['código de 21 caracteres', { code: 'A'.repeat(21) }],
    ['código vacío', { code: '  ' }],
    ['nombre vacío', { name: '   ' }],
    ['nombre de 201 caracteres', { name: 'A'.repeat(201) }],
    ['jefe que no es un UUID', { managerEmployeeId: 'carlos' }],
  ])('rechaza %s con InvalidDivisionDataError (422)', (_caso, over) => {
    expect(() => Division.create(props(over), ID, NOW)).toThrow(
      InvalidDivisionDataError,
    );
  });

  it('acepta un nombre de 200 caracteres y un código de 20', () => {
    expect(() =>
      Division.create(
        props({ code: 'A'.repeat(20), name: 'A'.repeat(200) }),
        ID,
        NOW,
      ),
    ).not.toThrow();
  });

  describe('withPatch', () => {
    const current = Division.create(props(), ID, NOW);

    it('aplica solo lo enviado: undefined conserva el valor', () => {
      const next = current.withPatch({
        name: 'Valet Parking',
        managerEmployeeId: undefined,
      });
      expect(next.toProps()).toEqual({
        code: 'VALET',
        name: 'Valet Parking',
        managerEmployeeId: MANAGER,
      });
      expect(next.id).toBe(ID);
      expect(next.createdAt).toBe(NOW);
    });

    it('null quita al jefe (D4)', () => {
      expect(
        current.withPatch({ managerEmployeeId: null }).managerEmployeeId,
      ).toBeNull();
    });

    it('normaliza también lo que llega por el PATCH', () => {
      const other = 'b1c2d3e4-f5a6-4b7c-9d8e-1f2a3b4c5d6e';
      const next = current.withPatch({
        code: ' valet-02 ',
        managerEmployeeId: other.toUpperCase(),
      });
      expect(next.code).toBe('VALET-02');
      expect(next.managerEmployeeId).toBe(other);
    });

    it('valida el resultado', () => {
      expect(() => current.withPatch({ code: 'VALET 02' })).toThrow(
        InvalidDivisionDataError,
      );
    });

    it('no modifica la división original', () => {
      current.withPatch({ name: 'Otro nombre' });
      expect(current.name).toBe('Valet');
    });
  });
});
