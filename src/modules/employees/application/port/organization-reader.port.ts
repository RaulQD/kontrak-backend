import type { AssignmentKind } from '../../domain/types';

/** Una sede, un puesto o una división, como la necesita employees (TASK-09). */
export interface OrgUnitRef {
  id: string;
  name: string;
  isActive: boolean;
  annulled: boolean;
}

/**
 * Lectura de organization (D6). Lo declara employees, que es quien lo usa, y
 * lo cumple organization por tipado estructural: se conecta en index.ts.
 */
export interface IOrganizationReader {
  /** Devuelve las que existen, incluidas las inactivas y las anuladas. */
  findUnits(
    kind: AssignmentKind,
    ids: readonly string[],
  ): Promise<OrgUnitRef[]>;
  /**
   * Las divisiones vigentes que dirige el colaborador (US-034, D9). Mientras
   * dirija alguna, no se lo puede anular.
   */
  findDivisionsManagedBy(employeeId: string): Promise<OrgUnitRef[]>;
}
