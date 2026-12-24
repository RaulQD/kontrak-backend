import { vi } from 'vitest';
import {
  Position,
  type PositionProps,
} from '../../src/modules/organization/positions/domain/entities/position.entity';
import type {
  IPositionDivisionReader,
  IPositionRepository,
  PositionNameOwner,
} from '../../src/modules/organization/positions/application/port/position.port';
import type { UnitRef } from '../../src/modules/organization/unit-ref';

/** Fakes compartidos por los tests de los casos de uso de puestos. */
export const POSITION_ID = '33333333-3333-4333-8333-333333333333';
export const OTHER_ID = '44444444-4444-4444-8444-444444444444';
export const CREATED_AT = new Date('2026-12-28T12:00:00.000Z');
export const SAVED_AT = new Date('2026-12-29T09:00:00.000Z');
export const CONTEXT = {
  actorUserId: 'user-1',
  ipAddress: '127.0.0.1',
  correlationId: 'req-1',
};

export const positionProps = (
  over: Partial<PositionProps> = {},
): PositionProps => ({
  name: 'CAJERO',
  sctrRiskLevel: 'BAJO',
  requiresSctr: false,
  minSalary: null,
  maxSalary: null,
  sunatOccupationCode: null,
  divisionId: null,
  ...over,
});

/**
 * Divisiones para los puestos (US-034, D12). Ids con letras a propósito: un id
 * solo de dígitos no cambia con toLowerCase() y escondería un fallo.
 */
export const DIVISION_ID = 'c1d2e3f4-a5b6-4c7d-ae9f-2a3b4c5d6e7f';
export const OTHER_DIVISION_ID = 'd1e2f3a4-b5c6-4d7e-8f9a-3b4c5d6e7f8a';

/** Una división activa y no anulada; `over` la desactiva o la anula. */
export const divisionRef = (
  id: string,
  name: string,
  over: Partial<UnitRef> = {},
): UnitRef => ({ id, name, isActive: true, annulled: false, ...over });

export const ACTIVE_DIVISIONS: UnitRef[] = [
  divisionRef(DIVISION_ID, 'Estacionamientos'),
  divisionRef(OTHER_DIVISION_ID, 'Valet'),
];

export const makePosition = (over: Partial<PositionProps> = {}): Position =>
  Position.create(positionProps(over), POSITION_ID, CREATED_AT);

type FakeOptions = {
  current?: Position | null;
  nameOwner?: PositionNameOwner | null;
  inUse?: boolean;
  /** Algún colaborador no anulado tiene asignado el puesto (TASK-09). */
  hasEmployees?: boolean;
  /** Las divisiones que conoce organization, incluidas inactivas y anuladas. */
  divisions?: UnitRef[];
};

export const makeFakes = ({
  current = null,
  nameOwner = null,
  inUse = false,
  hasEmployees = false,
  divisions = ACTIVE_DIVISIONS,
}: FakeOptions = {}) => {
  // Lo guardado vuelve con la fecha que pondría la base.
  const saved = async (position: Position) =>
    Position.fromPersistence({
      ...position.toProps(),
      id: position.id,
      code: position.code,
      createdAt: position.createdAt,
      updatedAt: SAVED_AT,
    });
  const repository = {
    list: vi.fn(),
    findById: vi.fn().mockResolvedValue(current),
    findNameOwner: vi.fn().mockResolvedValue(nameOwner),
    create: vi.fn().mockImplementation(saved),
    update: vi.fn().mockImplementation(saved),
    softDelete: vi.fn().mockResolvedValue(undefined),
    isInUse: vi.fn().mockResolvedValue(inUse),
  };
  const employeeUsage = {
    hasEmployeesInPosition: vi.fn().mockResolvedValue(hasEmployees),
  };
  const divisionReader = {
    findRefs: vi.fn(async (ids: readonly string[]) =>
      divisions.filter((ref) => ids.includes(ref.id)),
    ),
  };
  return {
    repository,
    employeeUsage,
    divisionReader,
    asRepository: repository as unknown as IPositionRepository,
    asDivisionReader: divisionReader as IPositionDivisionReader,
  };
};
