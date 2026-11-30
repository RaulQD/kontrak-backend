import type {
  Branch as BranchRow,
  Prisma,
} from '../../../../../../generated/prisma/client';
import { Branch } from '../../../domain/entities/branch.entity';

/**
 * Columnas que escribe la API. Sin `isActive` (US-038), ni `deletedAt` (lo
 * pone softDelete), ni las fechas (las pone la base y Prisma).
 */
export type BranchWriteData = Omit<
  Prisma.BranchUncheckedCreateInput,
  'isActive' | 'deletedAt' | 'createdAt' | 'updatedAt'
>;
export type BranchUpdateData = Omit<BranchWriteData, 'id'>;

export const BranchMapper = {
  /** Fila de Prisma → entidad. El enum de Prisma y el del dominio coinciden. */
  toEntity(row: BranchRow): Branch {
    return Branch.fromPersistence({
      id: row.id,
      code: row.code,
      name: row.name,
      address: row.address,
      ubigeoId: row.ubigeoId,
      kind: row.kind,
      sunatEstablishmentCode: row.sunatEstablishmentCode,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  },

  toPersistence(branch: Branch): BranchWriteData {
    return { id: branch.id, ...BranchMapper.toUpdateData(branch) };
  },

  toUpdateData(branch: Branch): BranchUpdateData {
    return {
      code: branch.code,
      name: branch.name,
      address: branch.address,
      ubigeoId: branch.ubigeoId,
      kind: branch.kind,
      sunatEstablishmentCode: branch.sunatEstablishmentCode,
    };
  },
};
