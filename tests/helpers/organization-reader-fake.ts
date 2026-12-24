import { vi } from 'vitest';
import type {
  IOrganizationReader,
  OrgUnitRef,
} from '../../src/modules/employees/application/port/organization-reader.port';
import type { AssignmentKind } from '../../src/modules/employees/domain/types';

/**
 * Ids con letras a propósito: un id solo de dígitos no cambia con
 * toUpperCase() y escondería un fallo de normalización.
 */
export const ORG = {
  branch: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
  position: 'b1c2d3e4-f5a6-4b7c-9d8e-1f2a3b4c5d6e',
  division: 'c1d2e3f4-a5b6-4c7d-ae9f-2a3b4c5d6e7f',
  otherBranch: 'd1e2f3a4-b5c6-4d7e-8f9a-3b4c5d6e7f8a',
} as const;

/** Una sede, un puesto o una división activa; `over` la desactiva o anula. */
export const unit = (
  id: string,
  name: string,
  over: Partial<OrgUnitRef> = {},
): OrgUnitRef => ({ id, name, isActive: true, annulled: false, ...over });

/** Las tres piezas de ORG, activas y con nombre. */
export const ACTIVE_UNITS: Record<AssignmentKind, OrgUnitRef[]> = {
  branch: [
    unit(ORG.branch, 'PLAYA LARCOMAR'),
    unit(ORG.otherBranch, 'PLAYA JOCKEY'),
  ],
  position: [unit(ORG.position, 'CAJERO')],
  division: [unit(ORG.division, 'ESTACIONAMIENTOS')],
};

/**
 * organization en memoria para los tests de employees (TASK-09). `managed`
 * son las divisiones vigentes que dirige el colaborador (US-034, D9).
 */
export const makeOrganizationReader = (
  units: Partial<Record<AssignmentKind, OrgUnitRef[]>> = ACTIVE_UNITS,
  managed: OrgUnitRef[] = [],
) => {
  const findUnits = vi.fn(
    async (kind: AssignmentKind, ids: readonly string[]) =>
      (units[kind] ?? []).filter((u) => ids.includes(u.id)),
  );
  const findDivisionsManagedBy = vi.fn(async () => managed);
  const reader: IOrganizationReader = { findUnits, findDivisionsManagedBy };
  return { reader, findUnits, findDivisionsManagedBy };
};
