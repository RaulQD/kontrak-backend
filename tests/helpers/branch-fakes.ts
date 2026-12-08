import { vi } from 'vitest';
import {
  Branch,
  type BranchProps,
} from '../../src/modules/organization/branches/domain/entities/branch.entity';
import type {
  BranchCodeOwner,
  IBranchRepository,
  IUbigeoReader,
} from '../../src/modules/organization/branches/application/port/branch.repository.port';

/** Fakes compartidos por los tests de los casos de uso de sedes. */
export const BRANCH_ID = '11111111-1111-4111-8111-111111111111';
export const OTHER_ID = '22222222-2222-4222-8222-222222222222';
export const CREATED_AT = new Date('2026-12-28T12:00:00.000Z');
export const SAVED_AT = new Date('2026-12-29T09:00:00.000Z');
export const CONTEXT = {
  actorUserId: 'user-1',
  ipAddress: '127.0.0.1',
  correlationId: 'req-1',
};

export const branchProps = (over: Partial<BranchProps> = {}): BranchProps => ({
  code: 'LIMA-01',
  name: 'Playa Larcomar',
  address: null,
  ubigeoId: null,
  kind: 'PLAYA',
  sunatEstablishmentCode: null,
  ...over,
});

export const makeBranch = (over: Partial<BranchProps> = {}): Branch =>
  Branch.create(branchProps(over), BRANCH_ID, CREATED_AT);

type FakeOptions = {
  current?: Branch | null;
  codeOwner?: BranchCodeOwner | null;
  inUse?: boolean;
  ubigeoExists?: boolean;
  /** Algún colaborador no anulado tiene asignada la sede (TASK-09). */
  hasEmployees?: boolean;
};

export const makeFakes = ({
  current = null,
  codeOwner = null,
  inUse = false,
  ubigeoExists = true,
  hasEmployees = false,
}: FakeOptions = {}) => {
  // Lo guardado vuelve con la fecha que pondría la base.
  const saved = async (branch: Branch) =>
    Branch.fromPersistence({
      ...branch.toProps(),
      id: branch.id,
      createdAt: branch.createdAt,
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
  const ubigeoReader = { exists: vi.fn().mockResolvedValue(ubigeoExists) };
  const employeeUsage = {
    hasEmployeesInBranch: vi.fn().mockResolvedValue(hasEmployees),
  };
  return {
    repository,
    ubigeoReader,
    employeeUsage,
    asRepository: repository as unknown as IBranchRepository,
    asUbigeoReader: ubigeoReader as unknown as IUbigeoReader,
  };
};
