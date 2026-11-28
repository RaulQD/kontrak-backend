import { describe, expect, it, vi } from 'vitest';
import { Employer } from '../../domain/entities/employer.entity';
import { EmployerNotConfiguredError } from '../../domain/errors/employer.error';
import type { IEmployerRepository } from '../port/employer.repository.port';
import { GetEmployerUseCase } from './get-employer.use-case';

const EMPLOYER = Employer.create(
  {
    ruc: '20603381697',
    legalName: 'INVERSIONES URBANÍSTICAS OPERADORA S.A.',
    address: 'Calle Dean Valdivia N° 148, San Isidro, Lima',
    legalRepName: 'Catherine Susan Chang López',
    legalRepDocType: 'DNI',
    legalRepDocNumber: '42933662',
  },
  new Date('2026-11-28T12:00:00.000Z'),
);

const makeRepository = (employer: Employer | null) =>
  ({
    find: vi.fn().mockResolvedValue(employer),
    update: vi.fn(),
  }) as unknown as IEmployerRepository;

describe('GetEmployerUseCase', () => {
  it('devuelve los datos con updatedAt en ISO', async () => {
    const result = await new GetEmployerUseCase(
      makeRepository(EMPLOYER),
    ).execute();
    expect(result).toEqual({
      ...EMPLOYER.toProps(),
      updatedAt: '2026-11-28T12:00:00.000Z',
    });
  });

  it('sin fila responde EmployerNotConfiguredError (404)', async () => {
    const promise = new GetEmployerUseCase(makeRepository(null)).execute();
    await expect(promise).rejects.toThrow(EmployerNotConfiguredError);
    await expect(promise).rejects.toMatchObject({ statusCode: 404 });
  });
});
