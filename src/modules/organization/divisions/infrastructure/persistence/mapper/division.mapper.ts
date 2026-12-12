import {
  Division as DivisionRow,
  Prisma,
} from '../../../../../../generated/prisma/client';
import { Division } from '../../../domain/entities/division.entity';

/**
 * Columnas que escribe la API. Sin `isActive` (US-038), ni `deletedAt` (lo
 * pone la anulación), ni las fechas (las pone la base y Prisma).
 */
export type DivisionWriteData = Omit<
  Prisma.DivisionUncheckedCreateInput,
  'isActive' | 'deletedAt' | 'createdAt' | 'updatedAt'
>;
export type DivisionUpdateData = Omit<DivisionWriteData, 'id'>;

export const DivisionMapper = {
  toEntity(row: DivisionRow): Division {
    return Division.fromPersistence({
      id: row.id,
      code: row.code,
      name: row.name,
      managerEmployeeId: row.managerEmployeeId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  },

  toPersistence(division: Division): DivisionWriteData {
    return { id: division.id, ...DivisionMapper.toUpdateData(division) };
  },

  toUpdateData(division: Division): DivisionUpdateData {
    return {
      code: division.code,
      name: division.name,
      managerEmployeeId: division.managerEmployeeId,
    };
  },
};
