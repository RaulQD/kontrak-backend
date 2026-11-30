import { describe, expect, it, vi } from 'vitest';
import { AuditAction } from '../../../../../shared/audit/audit-entry';
import {
  Employer,
  type EmployerProps,
} from '../../domain/entities/employer.entity';
import {
  EmployerNotConfiguredError,
  InvalidEmployerDataError,
} from '../../domain/errors/employer.error';
import type { IEmployerRepository } from '../port/employer.repository.port';
import { UpdateEmployerUseCase } from './update-employer.use-case';

const BEFORE = new Date('2026-11-28T12:00:00.000Z');
const AFTER = new Date('2026-11-29T09:00:00.000Z');
const CONTEXT = {
  actorUserId: 'user-1',
  ipAddress: '127.0.0.1',
  correlationId: 'req-1',
};

const CURRENT: EmployerProps = {
  ruc: '20603381697',
  legalName: 'INVERSIONES URBANÍSTICAS OPERADORA S.A.',
  address: 'Calle Dean Valdivia N° 148, San Isidro, Lima',
  legalRepName: 'Catherine Susan Chang López',
  legalRepDocType: 'DNI',
  legalRepDocNumber: '42933662',
};

const makeRepository = (current: Employer | null) => {
  const find = vi.fn().mockResolvedValue(current);
  // El repositorio devuelve lo guardado con el updatedAt nuevo de la base.
  const update = vi
    .fn()
    .mockImplementation(async (employer: Employer) =>
      Employer.create(employer.toProps(), AFTER),
    );
  const repository = { find, update } as unknown as IEmployerRepository;
  return { repository, update };
};

const makeUseCase = (current: Employer | null) => {
  const { repository, update } = makeRepository(current);
  return {
    useCase: new UpdateEmployerUseCase(repository, () => CONTEXT),
    update,
  };
};

describe('UpdateEmployerUseCase', () => {
  it('guarda y audita solo los campos que cambiaron', async () => {
    const { useCase, update } = makeUseCase(Employer.create(CURRENT, BEFORE));

    const result = await useCase.execute({
      ...CURRENT,
      ruc: '20131312955',
      legalName: 'ACME S.A.C.',
    });

    expect(result).toMatchObject({
      ruc: '20131312955',
      legalName: 'ACME S.A.C.',
      updatedAt: AFTER.toISOString(),
    });
    expect(update).toHaveBeenCalledWith(expect.any(Employer), {
      ...CONTEXT,
      action: AuditAction.UPDATE,
      entityType: 'employer',
      entityId: '1',
      oldValues: {
        ruc: '20603381697',
        legalName: 'INVERSIONES URBANÍSTICAS OPERADORA S.A.',
      },
      newValues: { ruc: '20131312955', legalName: 'ACME S.A.C.' },
    });
  });

  it('si nada cambió no escribe ni audita', async () => {
    const { useCase, update } = makeUseCase(Employer.create(CURRENT, BEFORE));

    // Los espacios sobrantes se quitan: es el mismo dato.
    const result = await useCase.execute({
      ...CURRENT,
      legalName: `  ${CURRENT.legalName}  `,
    });

    expect(update).not.toHaveBeenCalled();
    expect(result.updatedAt).toBe(BEFORE.toISOString());
  });

  it('sin fila responde 404 y no escribe', async () => {
    const { useCase, update } = makeUseCase(null);
    await expect(useCase.execute(CURRENT)).rejects.toThrow(
      EmployerNotConfiguredError,
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('datos inválidos responden 422 y no escribe', async () => {
    const { useCase, update } = makeUseCase(Employer.create(CURRENT, BEFORE));
    await expect(
      useCase.execute({ ...CURRENT, ruc: '20603381698' }),
    ).rejects.toThrow(InvalidEmployerDataError);
    expect(update).not.toHaveBeenCalled();
  });
});
