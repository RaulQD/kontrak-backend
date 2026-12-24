import { Division, DivisionPatch } from '../../domain/entities/division.entity';
import type { Managers } from '../manager';

export type DivisionManagerOutput = { id: string; fullName: string };

export type DivisionOutput = {
  id: string;
  name: string;
  code: string;
  manager: DivisionManagerOutput | null;
  createdAt: string;
  updatedAt: string;
};

export type CreateDivisionInput = {
  code: string;
  name: string;
  managerEmployeeId?: string | null | undefined;
};

export type UpdateDivisionInput = DivisionPatch;

/**
 * La entrada usa managerEmployeeId; la salida, `manager` con id y nombre, sin
 * repetir el id suelto (D6). Si el colaborador no aparece (no debería: la FK
 * lo impide), sale con el nombre vacío en lugar de ocultar que hay un jefe.
 */
export const toDivisionOutput = (
  division: Division,
  managers: Managers,
): DivisionOutput => {
  const managerId = division.managerEmployeeId;
  return {
    id: division.id,
    code: division.code,
    name: division.name,
    manager:
      managerId === null
        ? null
        : { id: managerId, fullName: managers.get(managerId)?.fullName ?? '' },
    createdAt: division.createdAt.toISOString(),
    updatedAt: division.updatedAt.toISOString(),
  };
};
