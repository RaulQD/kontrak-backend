import { describe, expect, it, vi } from 'vitest';
import type {
  AuditContext,
  AuditEntry,
} from '../../../../shared/audit/audit-entry';
import {
  Employee,
  NewEmployeeProps,
} from '../../domain/entities/employee.entity';
import {
  EmployeeAlreadyTerminatedError,
  EmployeeNotFoundError,
  FutureTerminationDateError,
  SelfTerminationError,
} from '../../domain/errors/employee.error';
import type { ActorContext } from '../../domain/types';
import { makeOrganizationReader } from '../../../../../tests/helpers/organization-reader-fake';
import type { TerminateEmployeeInput } from '../dto/terminate-employee.dto';
import type {
  EmployeeView,
  ReadOptions,
} from '../port/employee.repository.port';
import { TerminateEmployeeUseCase } from './terminate-employee.use-case';

const ID = '7d0b6c0e-0a0e-4f9b-9a57-2f4b6d1c3e10';
const ACTOR_EMPLOYEE_ID = '9e1c7d1f-1b2c-4d3e-8f4a-5b6c7d8e9f01';
// 2026-12-16 23:30 en Lima: en UTC ya es el 17 (D4).
const NOW = new Date('2026-12-17T04:30:00.000Z');
const CONTEXT: AuditContext = {
  actorUserId: 'user-admin',
  ipAddress: '127.0.0.1',
  correlationId: 'req-1',
};
const ADMIN: ActorContext = {
  userId: 'user-admin',
  permissions: ['colaborador:cesar', 'colaborador:leer_sensible'],
};
const WITHOUT_SENSITIVE: ActorContext = {
  userId: 'user-admin',
  permissions: ['colaborador:cesar'],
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

const INPUT: TerminateEmployeeInput = {
  terminationDate: new Date('2026-12-16T00:00:00.000Z'),
  reason: 'RENUNCIA',
  reasonDetail: 'Presentó su carta de renuncia',
};

/**
 * Repositorio falso: findById devuelve la ficha, terminate la reemplaza y
 * findViewById lee la última versión, sin las claves sensibles si no hay
 * permiso.
 */
const makeRepository = (
  opts: { missing?: boolean; current?: Employee } = {},
) => {
  let saved = opts.current ?? Employee.create(PROPS, ID, NOW);
  return {
    list: vi.fn(),
    findById: vi.fn().mockResolvedValue(opts.missing ? null : saved),
    findByDocument: vi.fn(),
    findByEmployeeCode: vi.fn(),
    findByCorporateEmail: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    softDelete: vi.fn(),
    terminate: vi.fn(async (next: Employee, _audit: AuditEntry) => {
      saved = next;
    }),
    hasContracts: vi.fn(),
    findViewById: vi.fn(
      async (_id: string, { includeSensitive }: ReadOptions) => {
        const full: EmployeeView = { ...saved, updatedAt: NOW };
        if (includeSensitive) return full;
        const {
          hasChildrenUnder18: _hijos,
          essaludLifeInsurance: _seguro,
          terminationReasonDetail: _detalle,
          ...publica
        } = full;
        return publica;
      },
    ),
  };
};

const makeUseCase = (
  repository = makeRepository(),
  actorEmployeeId: string | null = null,
) => {
  const actorEmployees = {
    findEmployeeIdOfUser: vi.fn().mockResolvedValue(actorEmployeeId),
  };
  const events = { publish: vi.fn().mockResolvedValue(undefined) };
  const useCase = new TerminateEmployeeUseCase(
    repository,
    makeOrganizationReader().reader,
    actorEmployees,
    events,
    () => CONTEXT,
    () => NOW,
  );
  return { useCase, repository, actorEmployees, events };
};

describe('TerminateEmployeeUseCase (US-022)', () => {
  it('cesa y devuelve la ficha con estado, fecha y motivo', async () => {
    const { useCase } = makeUseCase();

    const output = await useCase.execute(ID, INPUT, ADMIN);

    expect(output).toMatchObject({
      id: ID,
      status: 'CESADO',
      terminationDate: '2026-12-16',
      terminationReason: 'RENUNCIA',
      terminationReasonDetail: 'Presentó su carta de renuncia',
    });
  });

  it('sin colaborador:leer_sensible la respuesta no trae el detalle (D13)', async () => {
    const { useCase } = makeUseCase();

    const output = await useCase.execute(ID, INPUT, WITHOUT_SENSITIVE);

    expect(output.terminationReason).toBe('RENUNCIA');
    expect(output).not.toHaveProperty('terminationReasonDetail');
  });

  it('audita UPDATE con los cuatro campos del cese, antes y después (D7)', async () => {
    const { useCase, repository } = makeUseCase();

    await useCase.execute(ID, INPUT, ADMIN);

    expect(repository.terminate).toHaveBeenCalledOnce();
    expect(repository.terminate.mock.calls[0]?.[1]).toEqual({
      ...CONTEXT,
      action: 'UPDATE',
      entityType: 'employees',
      entityId: ID,
      oldValues: {
        status: 'ACTIVO',
        terminationDate: null,
        terminationReason: null,
        terminationReasonDetail: null,
      },
      newValues: {
        status: 'CESADO',
        terminationDate: '2026-12-16T00:00:00.000Z',
        terminationReason: 'RENUNCIA',
        terminationReasonDetail: 'Presentó su carta de renuncia',
      },
    });
  });

  it('sin detalle guarda null', async () => {
    const { useCase, repository } = makeUseCase();

    await useCase.execute(
      ID,
      { terminationDate: INPUT.terminationDate, reason: 'JUBILACION' },
      ADMIN,
    );

    expect(repository.terminate.mock.calls[0]?.[0]).toMatchObject({
      terminationReason: 'JUBILACION',
      terminationReasonDetail: null,
    });
  });

  it('«hoy» es el día de Lima: a las 23:30 del 16 no acepta el 17 (D4)', async () => {
    const { useCase, repository, events } = makeUseCase();

    const error = await useCase
      .execute(
        ID,
        { ...INPUT, terminationDate: new Date('2026-12-17T00:00:00.000Z') },
        ADMIN,
      )
      .catch((e) => e);

    expect(error).toBeInstanceOf(FutureTerminationDateError);
    expect(repository.terminate).not.toHaveBeenCalled();
    expect(events.publish).not.toHaveBeenCalled();
  });

  it('404 si no existe o está anulado, sin preguntar a auth', async () => {
    const { useCase, actorEmployees } = makeUseCase(
      makeRepository({ missing: true }),
    );

    await expect(useCase.execute(ID, INPUT, ADMIN)).rejects.toBeInstanceOf(
      EmployeeNotFoundError,
    );
    expect(actorEmployees.findEmployeeIdOfUser).not.toHaveBeenCalled();
  });

  it('403 si el colaborador es el del usuario que hace la petición (D6)', async () => {
    const { useCase, repository, actorEmployees } = makeUseCase(
      makeRepository(),
      ID,
    );

    const error = await useCase.execute(ID, INPUT, ADMIN).catch((e) => e);

    expect(error).toBeInstanceOf(SelfTerminationError);
    expect(error.statusCode).toBe(403);
    expect(actorEmployees.findEmployeeIdOfUser).toHaveBeenCalledWith(
      'user-admin',
    );
    expect(repository.terminate).not.toHaveBeenCalled();
  });

  it('otro usuario vinculado a otro colaborador sí puede cesar', async () => {
    const { useCase } = makeUseCase(makeRepository(), ACTOR_EMPLOYEE_ID);

    await expect(useCase.execute(ID, INPUT, ADMIN)).resolves.toMatchObject({
      status: 'CESADO',
    });
  });

  it('409 si ya está cesado, sin escribir (D5)', async () => {
    const cesado = Employee.create(PROPS, ID, NOW).terminate(
      {
        date: new Date('2026-11-30T00:00:00.000Z'),
        reason: 'RENUNCIA',
        reasonDetail: null,
      },
      new Date('2026-12-01T00:00:00.000Z'),
    );
    const { useCase, repository, events } = makeUseCase(
      makeRepository({ current: cesado }),
    );

    const error = await useCase.execute(ID, INPUT, ADMIN).catch((e) => e);

    expect(error).toBeInstanceOf(EmployeeAlreadyTerminatedError);
    expect(error.message).toBe(
      'El colaborador ya está cesado desde el 2026-11-30',
    );
    expect(repository.terminate).not.toHaveBeenCalled();
    expect(events.publish).not.toHaveBeenCalled();
  });

  describe('EmployeeTerminated (PR 2, D10)', () => {
    it('se publica una vez, cuando la transacción del cese ya terminó', async () => {
      // La transacción queda «abierta» hasta que el test la suelta.
      let commit!: () => void;
      const repository = makeRepository();
      repository.terminate.mockImplementationOnce(
        () => new Promise<void>((resolve) => (commit = resolve)),
      );
      const { useCase, events } = makeUseCase(repository);

      const pendiente = useCase.execute(ID, INPUT, ADMIN);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(repository.terminate).toHaveBeenCalledOnce();
      expect(events.publish).not.toHaveBeenCalled();

      commit();
      await pendiente;
      expect(events.publish).toHaveBeenCalledOnce();
    });

    it('lleva id, fecha sin hora, motivo y hora del cese, sin el detalle (D9)', async () => {
      const { useCase, events } = makeUseCase();

      await useCase.execute(ID, INPUT, ADMIN);

      expect(events.publish).toHaveBeenCalledWith('EmployeeTerminated', {
        employeeId: ID,
        terminationDate: '2026-12-16',
        reason: 'RENUNCIA',
        occurredAt: NOW.toISOString(),
      });
    });

    it('si el cese no se guarda, no se publica', async () => {
      const repository = makeRepository();
      repository.terminate.mockRejectedValueOnce(new Error('se cayó la base'));
      const { useCase, events } = makeUseCase(repository);

      await expect(useCase.execute(ID, INPUT, ADMIN)).rejects.toThrow(
        'se cayó la base',
      );
      expect(events.publish).not.toHaveBeenCalled();
    });
  });
});
