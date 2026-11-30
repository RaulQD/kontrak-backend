import { describe, expect, it } from 'vitest';
import { InvalidBranchDataError } from '../errors/branch.error';
import { Branch, type BranchProps } from './branch.entity';

const ID = '11111111-1111-4111-8111-111111111111';
const NOW = new Date('2026-12-28T12:00:00.000Z');

const props = (over: Partial<BranchProps> = {}): BranchProps => ({
  code: 'LIMA-01',
  name: 'Playa Larcomar',
  address: 'Malecón de la Reserva 610, Miraflores',
  ubigeoId: '150122',
  kind: 'PLAYA',
  sunatEstablishmentCode: '0001',
  ...over,
});

describe('Branch', () => {
  it('normaliza: código en mayúsculas y textos sin espacios a los lados', () => {
    const branch = Branch.create(
      props({
        code: ' lima-01 ',
        name: '  Playa Larcomar  ',
        address: ' Malecón 610 ',
        sunatEstablishmentCode: ' 0001 ',
      }),
      ID,
      NOW,
    );
    expect(branch.toProps()).toMatchObject({
      code: 'LIMA-01',
      name: 'Playa Larcomar',
      address: 'Malecón 610',
      sunatEstablishmentCode: '0001',
    });
  });

  it('acepta los opcionales en null', () => {
    const branch = Branch.create(
      props({ address: null, ubigeoId: null, sunatEstablishmentCode: null }),
      ID,
      NOW,
    );
    expect(branch.address).toBeNull();
    expect(branch.sunatEstablishmentCode).toBeNull();
  });

  it.each([
    ['código con espacios', { code: 'LIMA 01' }],
    ['código con caracteres no permitidos', { code: 'LIMA_01' }],
    ['código de 21 caracteres', { code: 'A'.repeat(21) }],
    ['código vacío', { code: '  ' }],
    ['nombre vacío', { name: '   ' }],
    ['nombre de 201 caracteres', { name: 'A'.repeat(201) }],
    ['dirección vacía', { address: '  ' }],
    ['ubigeo de 5 dígitos', { ubigeoId: '15012' }],
    ['tipo que no existe', { kind: 'ALMACEN' as BranchProps['kind'] }],
    ['código SUNAT de 3 dígitos', { sunatEstablishmentCode: '001' }],
    ['código SUNAT con letras', { sunatEstablishmentCode: '00A1' }],
  ])('rechaza %s con InvalidBranchDataError (422)', (_caso, over) => {
    expect(() => Branch.create(props(over), ID, NOW)).toThrow(
      InvalidBranchDataError,
    );
  });

  describe('withPatch', () => {
    const current = Branch.create(props(), ID, NOW);

    it('cambia solo lo enviado e ignora undefined', () => {
      const next = current.withPatch({ name: 'Playa Nueva', kind: undefined });
      expect(next.toProps()).toEqual({ ...props(), name: 'Playa Nueva' });
      expect(next.id).toBe(ID);
      expect(next.createdAt).toBe(NOW);
    });

    it('null borra un opcional', () => {
      expect(current.withPatch({ address: null }).address).toBeNull();
    });

    it('valida el resultado', () => {
      expect(() => current.withPatch({ code: 'con espacio' })).toThrow(
        InvalidBranchDataError,
      );
    });

    it('no modifica la sede original', () => {
      current.withPatch({ name: 'Otra' });
      expect(current.name).toBe('Playa Larcomar');
    });
  });
});
