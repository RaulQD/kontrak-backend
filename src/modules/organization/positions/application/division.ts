import type { Position } from '../domain/entities/position.entity';
import {
  PositionDivisionInactiveError,
  PositionDivisionNotFoundError,
} from '../domain/errors/position-error';
import type { IPositionDivisionReader } from './port/position.port';

/**
 * Valida la división del puesto antes de escribir (D12), con las reglas de
 * TASK-09: anulada cuenta como inexistente e inactiva responde 422. El caso de
 * uso solo la llama cuando la división cambia y no es null.
 */
export async function assertDivisionAssignable(
  reader: IPositionDivisionReader,
  divisionId: string,
): Promise<void> {
  const [ref] = await reader.findRefs([divisionId]);
  if (!ref || ref.annulled) throw new PositionDivisionNotFoundError(divisionId);
  if (!ref.isActive) throw new PositionDivisionInactiveError(divisionId);
}

/** Nombres de las divisiones por id, para armar la salida. */
export type DivisionNames = ReadonlyMap<string, string>;

export const NO_DIVISION_NAMES: DivisionNames = new Map();

/**
 * Lee las divisiones de toda una página de una vez: una sola consulta, con
 * los ids sin repetir. Si ningún puesto tiene división, no consulta.
 */
export async function loadDivisionNames(
  reader: IPositionDivisionReader,
  positions: readonly Position[],
): Promise<DivisionNames> {
  const ids = [
    ...new Set(
      positions
        .map((position) => position.divisionId)
        .filter((id): id is string => id !== null),
    ),
  ];
  if (ids.length === 0) return NO_DIVISION_NAMES;
  const refs = await reader.findRefs(ids);
  return new Map(refs.map((ref) => [ref.id, ref.name]));
}
