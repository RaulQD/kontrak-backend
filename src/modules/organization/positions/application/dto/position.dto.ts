import {
  Position,
  PositionPatch,
  PositionProps,
  SctrRiskLevel,
} from '../../domain/entities/position.entity';
import { DivisionNames } from '../division';

/** La división del puesto, con id y nombre (D12, igual que TASK-09 D5). */
export type PositionDivisionOutput = { id: string; name: string };

export type PositionOutput = { id: string; code: string } & Omit<
  PositionProps,
  'divisionId'
> & {
    division: PositionDivisionOutput | null;
    createdAt: string;
    updatedAt: string;
  };

export type CreatePositionInput = {
  name: string;
  sctrRiskLevel: SctrRiskLevel;
  requiresSctr: boolean;
  minSalary?: string | null | undefined;
  maxSalary?: string | null | undefined;
  sunatOccupationCode?: string | null | undefined;
  divisionId?: string | null | undefined;
};

export type UpdatePositionInput = PositionPatch;

/**
 * La entrada usa divisionId; la salida, `division` con id y nombre, sin el id
 * suelto. Si la división no aparece (la FK lo impide), sale con el nombre
 * vacío en lugar de ocultar que el puesto tiene una.
 */
export const toPositionOutput = (
  position: Position,
  divisions: DivisionNames,
): PositionOutput => {
  const { divisionId, ...props } = position.toProps();
  return {
    id: position.id,
    code: position.code,
    ...props,
    division:
      divisionId === null
        ? null
        : { id: divisionId, name: divisions.get(divisionId) ?? '' },
    createdAt: position.createdAt.toISOString(),
    updatedAt: position.updatedAt.toISOString(),
  };
};
