import type {
  Employer as EmployerRow,
  Prisma,
} from '../../../../../../generated/prisma/client';
import {
  Employer,
  type LegalRepDocType,
} from '../../../domain/entities/employer.entity';

/**
 * Columnas que la app escribe. Sin `id` (siempre 1) ni `updatedAt` (lo pone
 * Prisma). Si el dominio y schema.prisma dejan de coincidir, tsc falla aquí.
 */
export type EmployerWriteData = Omit<
  Prisma.EmployerUncheckedCreateInput,
  'id' | 'updatedAt'
>;

export const EmployerMapper = {
  /** Fila de Prisma → entidad (valida y normaliza al construirla). */
  toEntity(row: EmployerRow): Employer {
    return Employer.create(
      {
        ruc: row.ruc,
        legalName: row.legalName,
        address: row.address,
        legalRepName: row.legalRepName,
        // La columna usa el enum document_type; la API solo deja grabar DNI o CE.
        legalRepDocType: row.legalRepDocType as LegalRepDocType,
        legalRepDocNumber: row.legalRepDocNumber,
      },
      row.updatedAt,
    );
  },

  /** Entidad → data del update. */
  toPersistence(employer: Employer): EmployerWriteData {
    return {
      ruc: employer.ruc,
      legalName: employer.legalName,
      address: employer.address,
      legalRepName: employer.legalRepName,
      legalRepDocType: employer.legalRepDocType,
      legalRepDocNumber: employer.legalRepDocNumber,
    };
  },
};
