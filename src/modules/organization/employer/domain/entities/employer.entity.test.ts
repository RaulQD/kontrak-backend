import { describe, expect, it } from 'vitest';
import { InvalidEmployerDataError } from '../errors/employer.error';
import { Employer, type EmployerProps } from './employer.entity';

const UPDATED_AT = new Date('2026-11-28T12:00:00.000Z');

const props = (over: Partial<EmployerProps> = {}): EmployerProps => ({
  ruc: '20603381697',
  legalName: 'INVERSIONES URBANÍSTICAS OPERADORA S.A.',
  address: 'Calle Dean Valdivia N° 148, San Isidro, Lima',
  legalRepName: 'Catherine Susan Chang López',
  legalRepDocType: 'DNI',
  legalRepDocNumber: '42933662',
  ...over,
});

describe('Employer', () => {
  it('quita espacios de los textos y normaliza el documento', () => {
    const employer = Employer.create(
      props({
        legalName: '  ACME S.A.C.  ',
        legalRepDocType: 'CE',
        legalRepDocNumber: ' 00a 123456 ',
      }),
      UPDATED_AT,
    );
    expect(employer.legalName).toBe('ACME S.A.C.');
    expect(employer.legalRepDocNumber).toBe('00A123456');
  });

  it('toProps devuelve los seis campos editables, sin updatedAt', () => {
    expect(Employer.create(props(), UPDATED_AT).toProps()).toEqual(props());
  });

  it.each([
    ['RUC con verificador inválido', { ruc: '20603381698' }],
    ['razón social vacía', { legalName: '   ' }],
    ['domicilio vacío', { address: '' }],
    ['representante vacío', { legalRepName: '' }],
    ['DNI de 7 dígitos', { legalRepDocNumber: '4293366' }],
    [
      'CE de 8 caracteres',
      { legalRepDocType: 'CE', legalRepDocNumber: '12345678' },
    ],
  ] as const)('rechaza %s con InvalidEmployerDataError', (_caso, over) => {
    expect(() => Employer.create(props(over), UPDATED_AT)).toThrow(
      InvalidEmployerDataError,
    );
  });

  it('el error de datos inválidos responde 422', () => {
    try {
      Employer.create(props({ ruc: '123' }), UPDATED_AT);
      expect.unreachable();
    } catch (error) {
      expect(error).toMatchObject({
        statusCode: 422,
        code: 'VALIDATION_ERROR',
      });
    }
  });
});
