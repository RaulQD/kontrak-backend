import type {
  Position as PositionRow,
  Prisma,
} from '../../../../../../generated/prisma/client';
import { Position } from '../../../domain/entities/position.entity';

/**
 * Columnas que escribe la API. Sin `isActive` (US-038), `divisionId` (D3,
 * US-034), `canonicalName` (US-036), ni `deletedAt` (lo pone softDelete), ni
 * Columnas que escribe la API. Sin `isActive` (US-038), `canonicalName`
 * (US-036), ni `deletedAt` (lo pone softDelete), ni las fechas (las pone la
 * base y Prisma). `divisionId` entra con US-034 (D12).
 */
export type PositionWriteData = Omit<
  Prisma.PositionUncheckedCreateInput,
  'isActive' | 'canonicalName' | 'deletedAt' | 'createdAt' | 'updatedAt'
>;

export type PositionUpdateData = Omit<PositionWriteData, 'id' | 'code'>;

/** D4: un DECIMAL(12,2) de Prisma sale como texto con 2 decimales. */
const salaryText = (value: Prisma.Decimal | null): string | null =>
  value === null ? null : value.toFixed(2);

export const PositionMapper = {
  toEntity(row: PositionRow): Position {
    return Position.fromPersistence({
      id: row.id,
      code: row.code,
      name: row.name,
      sctrRiskLevel: row.sctrRiskLevel,
      requiresSctr: row.requiresSctr,
      minSalary: salaryText(row.minSalary),
      maxSalary: salaryText(row.maxSalary),
      sunatOccupationCode: row.sunatOccupationCode,
      divisionId: row.divisionId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  },
  toPersistence(position: Position): PositionWriteData {
    return {
      id: position.id,
      code: position.code,
      ...PositionMapper.toUpdateData(position),
    };
  },
  /** Prisma acepta los montos como texto: no pasan por un número de JS. */
  toUpdateData(position: Position): PositionUpdateData {
    return {
      name: position.name,
      sctrRiskLevel: position.sctrRiskLevel,
      requiresSctr: position.requiresSctr,
      minSalary: position.minSalary,
      maxSalary: position.maxSalary,
      sunatOccupationCode: position.sunatOccupationCode,
      divisionId: position.divisionId,
    };
  },
};
