import type { Division } from '../domain/entities/division.entity';
import {
  DivisionManagerInactiveError,
  DivisionManagerNotFoundError,
} from '../domain/errors/division.error';
import type {
  EmployeeRef,
  IDivisionEmployeesReader,
} from './port/division.port';

/**
 * Valida al jefe antes de escribir (D4). Anulado cuenta como inexistente, y
 * todo estado distinto de ACTIVO responde 422. El caso de uso solo la llama
 * cuando el jefe cambia y no es null.
 */
export async function assertManagerAssignable(
  reader: IDivisionEmployeesReader,
  employeeId: string,
): Promise<void> {
  const [ref] = await reader.findEmployees([employeeId]);
  if (!ref || ref.annulled) throw new DivisionManagerNotFoundError(employeeId);
  if (!ref.isActive) throw new DivisionManagerInactiveError();
}

/** Jefes por id, para armar la salida. */
export type Managers = ReadonlyMap<string, EmployeeRef>;

export const NO_MANAGERS: Managers = new Map();

/**
 * Lee los jefes de toda una página de una vez: una sola consulta, con los ids
 * sin repetir. Si ninguna división tiene jefe, no consulta.
 */
export async function loadManagers(
  reader: IDivisionEmployeesReader,
  divisions: readonly Division[],
): Promise<Managers> {
  const ids = [
    ...new Set(
      divisions
        .map((division) => division.managerEmployeeId)
        .filter((id): id is string => id !== null),
    ),
  ];
  if (ids.length === 0) return NO_MANAGERS;
  const refs = await reader.findEmployees(ids);
  return new Map(refs.map((ref) => [ref.id, ref]));
}
