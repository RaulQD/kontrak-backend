import { Prisma } from '../../../../../generated/prisma/client';
import type { EmployeeView } from '../../../application/port/employee.repository.port';
import type { EmployeeFullRow, EmployeeRow } from '../employee.select';
import { Employee } from '../../../domain/entities/employee.entity';
import type { EmployeeUpdatePatch } from '../../../domain/types';

/** Lo que el PATCH escribe, con los nombres de schema.prisma. */
export type EmployeeUpdateData = Prisma.EmployeeUncheckedUpdateInput;

/**
 * Columnas que la app escribe. Sin `fullName` (columna generada: Postgres
 * rechaza el INSERT) ni `updatedAt` (lo pone Prisma). Como el tipo las excluye,
 * agregarlas al objeto de `toPersistence` es un error de compilación.
 */
export type EmployeeWriteData = Omit<
  Prisma.EmployeeUncheckedCreateInput,
  'fullName' | 'updatedAt'
>;

export const EmployeeMapper = {
  /**
   * Fila leída → vista de lectura.
   *
   * - Las claves sensibles solo existen en la vista si vinieron en la fila
   *   (FULL_SELECT). Sin permiso no se crean: ni siquiera en `undefined`.
   * - `fullName` no se lee: la §7.5 de docs/scrum/04 pide calcularlo con la
   *   fórmula del dominio, no arrastrar el `string | null` de la columna.
   * - Los enums de Prisma y del dominio son los mismos literales, así que se
   *   asignan sin cast: si algún día divergen, tsc falla aquí y no en runtime.
   */
  toView(row: EmployeeRow): EmployeeView {
    return {
      id: row.id,
      employeeCode: row.employeeCode,
      documentType: row.documentType,
      documentNumber: row.documentNumber,
      firstNames: row.firstNames,
      lastNameFather: row.lastNameFather,
      lastNameMother: row.lastNameMother,
      sex: row.sex,
      birthDate: row.birthDate,
      maritalStatus: row.maritalStatus,
      nationality: row.nationality,
      corporateEmail: row.corporateEmail,
      personalEmail: row.personalEmail,
      phone: row.phone,
      address: row.address,
      ubigeoId: row.ubigeoId,
      hireDate: row.hireDate,
      terminationDate: row.terminationDate,
      status: row.status,
      terminationReason: row.terminationReason,
      photoUrl: row.photoUrl,
      branchId: row.branchId,
      positionId: row.positionId,
      divisionId: row.divisionId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      deletedAt: row.deletedAt,
      ...(row.hasChildrenUnder18 !== undefined && {
        hasChildrenUnder18: row.hasChildrenUnder18,
      }),
      ...(row.essaludLifeInsurance !== undefined && {
        essaludLifeInsurance: row.essaludLifeInsurance,
      }),
      ...(row.terminationReasonDetail !== undefined && {
        terminationReasonDetail: row.terminationReasonDetail,
      }),
    };
  },
  toEntity(row: EmployeeFullRow): Employee {
    return Employee.fromPersistence({
      id: row.id,
      employeeCode: row.employeeCode,
      documentType: row.documentType,
      documentNumber: row.documentNumber,
      firstNames: row.firstNames,
      lastNameFather: row.lastNameFather,
      lastNameMother: row.lastNameMother,
      sex: row.sex,
      birthDate: row.birthDate,
      maritalStatus: row.maritalStatus,
      nationality: row.nationality ?? 'PERUANA',
      corporateEmail: row.corporateEmail,
      personalEmail: row.personalEmail,
      phone: row.phone,
      address: row.address,
      ubigeoId: row.ubigeoId,
      hireDate: row.hireDate,
      terminationDate: row.terminationDate,
      status: row.status,
      terminationReason: row.terminationReason,
      terminationReasonDetail: row.terminationReasonDetail,
      hasChildrenUnder18: row.hasChildrenUnder18,
      essaludLifeInsurance: row.essaludLifeInsurance,
      photoUrl: row.photoUrl,
      branchId: row.branchId,
      positionId: row.positionId,
      divisionId: row.divisionId,
      createdAt: row.createdAt,
      deletedAt: row.deletedAt,
    });
  },

  toPersistence(employee: Employee): EmployeeWriteData {
    return {
      id: employee.id,
      employeeCode: employee.employeeCode,
      documentType: employee.documentType,
      documentNumber: employee.documentNumber,
      firstNames: employee.firstNames,
      lastNameFather: employee.lastNameFather,
      lastNameMother: employee.lastNameMother,
      sex: employee.sex,
      birthDate: employee.birthDate,
      maritalStatus: employee.maritalStatus,
      nationality: employee.nationality,
      corporateEmail: employee.corporateEmail,
      personalEmail: employee.personalEmail,
      phone: employee.phone,
      address: employee.address,
      ubigeoId: employee.ubigeoId,
      hireDate: employee.hireDate,
      terminationDate: employee.terminationDate,
      status: employee.status,
      terminationReason: employee.terminationReason,
      terminationReasonDetail: employee.terminationReasonDetail,
      hasChildrenUnder18: employee.hasChildrenUnder18,
      essaludLifeInsurance: employee.essaludLifeInsurance,
      photoUrl: employee.photoUrl,
      branchId: employee.branchId,
      positionId: employee.positionId,
      divisionId: employee.divisionId,
      createdAt: employee.createdAt,
      deletedAt: employee.deletedAt,
    };
  },

  /** Lo que escribe el cese (US-022): nada más que estas cuatro columnas. */
  toTerminationData(employee: Employee): EmployeeUpdateData {
    return {
      status: employee.status,
      terminationDate: employee.terminationDate,
      terminationReason: employee.terminationReason,
      terminationReasonDetail: employee.terminationReasonDetail,
    };
  },

  /**
   * Patch del dominio → data de Prisma. El dominio dice `email`; la columna es
   * corporate_email (US-020c). Como `patch` no es un objeto literal, tsc no
   * avisa si lleva una clave que Prisma no conoce: Prisma la rechaza en
   * ejecución ("Unknown argument `email`") y el PATCH respondería 500.
   */
  toUpdateData(patch: EmployeeUpdatePatch): EmployeeUpdateData {
    const { corporateEmail, ...rest } = patch;
    return {
      ...rest,
      ...(corporateEmail !== undefined && { corporateEmail }),
    };
  },
};
