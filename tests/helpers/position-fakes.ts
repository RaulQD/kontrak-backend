import { vi } from 'vitest';
import {
  Position,
  type PositionProps,
} from '../../src/modules/organization/positions/domain/entities/position.entity';
import type {
  IPositionRepository,
  PositionNameOwner,
} from '../../src/modules/organization/positions/application/port/position.port';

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
  ...over,
});

export const makePosition = (over: Partial<PositionProps> = {}): Position =>
  Position.create(positionProps(over), POSITION_ID, CREATED_AT);

type FakeOptions = {
  current?: Position | null;
  nameOwner?: PositionNameOwner | null;
  inUse?: boolean;
  /** Algún colaborador no anulado tiene asignado el puesto (TASK-09). */
  hasEmployees?: boolean;
};

export const makeFakes = ({
  current = null,
  nameOwner = null,
  inUse = false,
  hasEmployees = false,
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
  return {
    repository,
    employeeUsage,
    asRepository: repository as unknown as IPositionRepository,
  };
};
