import { vi } from 'vitest';
import {
  Division,
  type DivisionProps,
} from '../../src/modules/organization/divisions/domain/entities/division.entity';
import type {
  DivisionCodeOwner,
  EmployeeRef,
  IDivisionEmployeesReader,
  IDivisionRepository,
} from '../../src/modules/organization/divisions/application/port/division.port';

/**
 * Fakes compartidos por los tests de los casos de uso de divisiones (US-034).
 * Ids con letras a propósito: un id solo de dígitos no cambia con
 * toLowerCase() y escondería un fallo de normalización.
 */
export const DIVISION_ID = 'd1a2b3c4-d5e6-4f7a-8b9c-0d1e2f3a4b5c';
export const OTHER_ID = 'e1f2a3b4-c5d6-4e7f-9a0b-1c2d3e4f5a6b';
export const MANAGER_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
export const OTHER_MANAGER_ID = 'b1c2d3e4-f5a6-4b7c-9d8e-1f2a3b4c5d6e';
export const CREATED_AT = new Date('2027-01-11T12:00:00.000Z');
export const SAVED_AT = new Date('2027-01-12T09:00:00.000Z');
export const CONTEXT = {
  actorUserId: 'user-1',
  ipAddress: '127.0.0.1',
  correlationId: 'req-1',
};

export const divisionProps = (
  over: Partial<DivisionProps> = {},
): DivisionProps => ({
  code: 'VALET',
  name: 'Valet',
  managerEmployeeId: null,
  ...over,
});

export const makeDivision = (
  over: Partial<DivisionProps> = {},
  id: string = DIVISION_ID,
): Division => Division.create(divisionProps(over), id, CREATED_AT);

/** Un colaborador ACTIVO y no anulado; `over` lo cesa o lo anula. */
export const employeeRef = (
  id: string,
  fullName: string,
  over: Partial<EmployeeRef> = {},
): EmployeeRef => ({ id, fullName, isActive: true, annulled: false, ...over });

export const ACTIVE_MANAGERS: EmployeeRef[] = [
  employeeRef(MANAGER_ID, 'CARLOS RAMIREZ TORRES'),
  employeeRef(OTHER_MANAGER_ID, 'LUCIA PAREDES QUISPE'),
];

type FakeOptions = {
  current?: Division | null;
  codeOwner?: DivisionCodeOwner | null;
  /** Contratos o puestos la usan (D7). */
  inUse?: boolean;
  /** Algún colaborador no anulado la tiene asignada (D7). */
  employeesInDivision?: boolean;
  /** Los colaboradores que employees conoce, incluidos cesados y anulados. */
  employees?: EmployeeRef[];
};

export const makeFakes = ({
  current = null,
  codeOwner = null,
  inUse = false,
  employeesInDivision = false,
  employees = ACTIVE_MANAGERS,
}: FakeOptions = {}) => {
  // Lo guardado vuelve con la fecha que pondría la base.
  const saved = async (division: Division) =>
    Division.fromPersistence({
      ...division.toProps(),
      id: division.id,
      createdAt: division.createdAt,
      updatedAt: SAVED_AT,
    });
  const repository = {
    list: vi.fn(),
    findById: vi.fn().mockResolvedValue(current),
    findCodeOwner: vi.fn().mockResolvedValue(codeOwner),
    create: vi.fn().mockImplementation(saved),
    update: vi.fn().mockImplementation(saved),
    softDelete: vi.fn().mockResolvedValue(undefined),
    isInUse: vi.fn().mockResolvedValue(inUse),
  };
  const employeeReader = {
    findEmployees: vi.fn(async (ids: readonly string[]) =>
      employees.filter((ref) => ids.includes(ref.id)),
    ),
    hasEmployeesInDivision: vi.fn().mockResolvedValue(employeesInDivision),
  };
  return {
    repository,
    employeeReader,
    asRepository: repository as unknown as IDivisionRepository,
    asEmployeeReader: employeeReader as IDivisionEmployeesReader,
  };
};
