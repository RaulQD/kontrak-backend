import { describe, expect, it, vi } from 'vitest';
import type { AuditContext } from '../../../../shared/audit/audit-entry';
import {
  Employee,
  NewEmployeeProps,
} from '../../domain/entities/employee.entity';
import {
  EmployeeHasContractsError,
  EmployeeManagesDivisionError,
  EmployeeNotFoundError,
} from '../../domain/errors/employee.error';
import {
  ORG,
  makeOrganizationReader,
  unit,
} from '../../../../../tests/helpers/organization-reader-fake';
import { DeleteEmployeeUseCase } from './delete-employee.use-case';

const ID = '7d0b6c0e-0a0e-4f9b-9a57-2f4b6d1c3e10';
const NOW = new Date('2026-12-14T15:00:00.000Z');
const CONTEXT: AuditContext = {
  actorUserId: 'user-admin',
  ipAddress: '127.0.0.1',
  correlationId: 'req-1',
};

const PROPS: NewEmployeeProps = {
  employeeCode: 'EMP-001',
  documentType: 'DNI',
  documentNumber: '40506070',
  firstNames: 'MARIA ELENA',
  lastNameFather: 'QUISPE',
  lastNameMother: 'ROJAS',
  sex: null,
  birthDate: null,
  maritalStatus: null,
  nationality: 'PERUANA',
  corporateEmail: 'maria.quispe@empresa.pe',
  personalEmail: null,
  phone: null,
  address: null,
  ubigeoId: null,
  hireDate: new Date('2026-08-17T00:00:00.000Z'),
  hasChildrenUnder18: false,
  essaludLifeInsurance: false,
  photoUrl: null,
  branchId: null,
  positionId: null,
  divisionId: null,
};

const makeRepository = (
  opts: { missing?: boolean; contracts?: boolean } = {},
) => ({
  list: vi.fn(),
  findViewById: vi.fn(),
  findById: vi
    .fn()
    .mockResolvedValue(opts.missing ? null : Employee.create(PROPS, ID, NOW)),
  findByDocument: vi.fn(),
  findByEmployeeCode: vi.fn(),
  findByCorporateEmail: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  softDelete: vi.fn().mockResolvedValue(undefined),
  terminate: vi.fn(),
  hasContracts: vi.fn().mockResolvedValue(opts.contracts ?? false),
});

const makeUseCase = (
  repository = makeRepository(),
  organization = makeOrganizationReader().reader,
) =>
  new DeleteEmployeeUseCase(
    repository,
    organization,
    () => CONTEXT,
    () => NOW,
  );

describe('DeleteEmployeeUseCase (anulación registral, D4)', () => {
  it('fija deletedAt con la fecha del reloj y audita un DELETE', async () => {
    const repository = makeRepository();

    await makeUseCase(repository).execute(ID);

    expect(repository.softDelete).toHaveBeenCalledWith(ID, NOW, {
      ...CONTEXT,
      action: 'DELETE',
      entityType: 'employees',
      entityId: ID,
      oldValues: { deletedAt: null },
      newValues: { deletedAt: NOW.toISOString() },
    });
  });

  it('revisa los contratos del mismo colaborador', async () => {
    const repository = makeRepository();

    await makeUseCase(repository).execute(ID);

    expect(repository.hasContracts).toHaveBeenCalledWith(ID);
  });

  it('inexistente o ya anulado: 404 y no toca nada', async () => {
    const repository = makeRepository({ missing: true });

    await expect(makeUseCase(repository).execute(ID)).rejects.toBeInstanceOf(
      EmployeeNotFoundError,
    );
    expect(repository.hasContracts).not.toHaveBeenCalled();
    expect(repository.softDelete).not.toHaveBeenCalled();
  });

  it('con contratos: 409 que remite al cese, y no anula', async () => {
    const repository = makeRepository({ contracts: true });

    const error = await makeUseCase(repository)
      .execute(ID)
      .catch((e) => e);

    expect(error).toBeInstanceOf(EmployeeHasContractsError);
    expect(error.statusCode).toBe(409);
    expect(error.message).toMatch(/cese/);
    expect(repository.softDelete).not.toHaveBeenCalled();
  });

  describe('jefe de una división (US-034, D9)', () => {
    it('409 si dirige una división vigente, y no anula', async () => {
      const repository = makeRepository();
      const { reader, findDivisionsManagedBy } = makeOrganizationReader(
        undefined,
        [unit(ORG.division, 'ESTACIONAMIENTOS')],
      );

      await expect(makeUseCase(repository, reader).execute(ID)).rejects.toThrow(
        new EmployeeManagesDivisionError(['ESTACIONAMIENTOS']).message,
      );
      expect(findDivisionsManagedBy).toHaveBeenCalledWith(ID);
      expect(repository.softDelete).not.toHaveBeenCalled();
    });

    it('nombra todas las divisiones que dirige', async () => {
      const { reader } = makeOrganizationReader(undefined, [
        unit(ORG.division, 'ESTACIONAMIENTOS'),
        unit(ORG.branch, 'VALET'),
      ]);

      await expect(
        makeUseCase(makeRepository(), reader).execute(ID),
      ).rejects.toThrow(
        'El colaborador es jefe de las divisiones ESTACIONAMIENTOS, VALET: asigna otro jefe antes de anularlo',
      );
    });

    it('con contratos responde el 409 de contratos sin consultar las divisiones', async () => {
      const { reader, findDivisionsManagedBy } = makeOrganizationReader(
        undefined,
        [unit(ORG.division, 'ESTACIONAMIENTOS')],
      );

      await expect(
        makeUseCase(makeRepository({ contracts: true }), reader).execute(ID),
      ).rejects.toThrow(EmployeeHasContractsError);
      expect(findDivisionsManagedBy).not.toHaveBeenCalled();
    });
  });
});
