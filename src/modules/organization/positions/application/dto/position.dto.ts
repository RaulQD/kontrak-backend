import {
  Position,
  PositionPatch,
  PositionProps,
  SctrRiskLevel,
} from '../../domain/entities/position.entity';

export type PositionOutput = { id: string; code: string } & PositionProps & {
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
};

export type UpdatePositionInput = PositionPatch;

export const toPositionOutput = (position: Position): PositionOutput => ({
  id: position.id,
  code: position.code,
  ...position.toProps(),
  createdAt: position.createdAt.toISOString(),
  updatedAt: position.updatedAt.toISOString(),
});
