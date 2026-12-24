import type { Employee } from '../domain/entities/employee.entity';
import {
  AssignmentInactiveError,
  AssignmentNotFoundError,
} from '../domain/errors/employee.error';
import type { AssignmentKind } from '../domain/types';
import type { EmployeeView } from './port/employee.repository.port';
import type { IOrganizationReader } from './port/organization-reader.port';

/** Qué campo de la ficha guarda cada pieza de la asignación (TASK-09). */
const ASSIGNMENT_FIELDS = {
  branch: 'branchId',
  position: 'positionId',
  division: 'divisionId',
} as const satisfies Record<AssignmentKind, keyof EmployeeView>;

const KINDS = Object.keys(ASSIGNMENT_FIELDS) as AssignmentKind[];

/**
 * Valida la asignación contra organization antes de escribir (D2 y D3).
 *
 * - Solo consulta el id que cambió: un colaborador conserva una sede que se
 *   desactivó después, y un PATCH de otro campo no falla por eso.
 * - `null` (sin asignación) siempre es válido.
 * - Anulada se trata como inexistente; `is_active = false`, como inactiva.
 *   Las dos responden 422.
 */
export async function assertAssignable(
  reader: IOrganizationReader,
  next: Employee,
  current?: Employee,
): Promise<void> {
  for (const kind of KINDS) {
    const field = ASSIGNMENT_FIELDS[kind];
    const id = next[field];
    if (id === null || id === current?.[field]) continue;

    const [unit] = await reader.findUnits(kind, [id]);
    if (!unit || unit.annulled) throw new AssignmentNotFoundError(kind, id);
    if (!unit.isActive) throw new AssignmentInactiveError(kind, id);
  }
}

/** Nombre de cada sede, puesto y división, por id, para armar la salida. */
export type AssignmentNames = Record<
  AssignmentKind,
  ReadonlyMap<string, string>
>;

/** Para salidas sin asignación que mostrar (y para los tests). */
export const NO_ASSIGNMENT_NAMES: AssignmentNames = {
  branch: new Map(),
  position: new Map(),
  division: new Map(),
};

/**
 * Lee los nombres de toda una página de una vez (D6): como máximo una
 * consulta por tipo, con los ids sin repetir. Si nadie tiene ese tipo
 * asignado, no consulta.
 */
export async function loadAssignmentNames(
  reader: IOrganizationReader,
  views: readonly EmployeeView[],
): Promise<AssignmentNames> {
  const entries = await Promise.all(
    KINDS.map(async (kind) => {
      const ids = [
        ...new Set(
          views
            .map((view) => view[ASSIGNMENT_FIELDS[kind]])
            .filter((id): id is string => id !== null),
        ),
      ];
      const units = ids.length > 0 ? await reader.findUnits(kind, ids) : [];
      return [kind, new Map(units.map((unit) => [unit.id, unit.name]))];
    }),
  );
  return Object.fromEntries(entries) as AssignmentNames;
}
