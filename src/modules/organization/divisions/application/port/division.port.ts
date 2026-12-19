import { AuditEntry } from '../../../../../shared/audit/audit-entry';
import { Division } from '../../domain/entities/division.entity';
import type { UnitRef } from '../../../unit-ref';
export type DivisionFilters = { page: number; limit: number; search?: string };

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export type DivisionCodeOwner = { id: string; annulled: boolean };

export interface IDivisionRepository {
  list(filters: DivisionFilters): Promise<Page<Division>>;
  findById(id: string): Promise<Division | null>;
  findCodeOwner(code: string): Promise<DivisionCodeOwner | null>;
  create(division: Division, audit: AuditEntry): Promise<Division>;
  update(division: Division, audit: AuditEntry): Promise<Division>;
  softDelete(id: string, deletedAt: Date, audit: AuditEntry): Promise<void>;
  isInUse(id: string): Promise<boolean>;
  /** Las divisiones no anuladas que dirige el colaborador (US-034 y US-022). */
  findManagedBy(employeeId: string): Promise<UnitRef[]>;
  clearManager(
    employeeId: string,
    audits: readonly AuditEntry[],
  ): Promise<number>;
}

/** Un colaborador como lo necesita organization: para validar y nombrar al jefe. */
export type EmployeeRef = {
  id: string;
  fullName: string;
  /** status === 'ACTIVO'. La regla vive en employees. */
  isActive: boolean;
  annulled: boolean;
};

/**
 * Lectura de employees (D8). La declara organization, que es quien la usa, y
 * la cumple employeeAssignments por tipado estructural: la conecta app.ts.
 * organization no importa employees, así no hay ciclo.
 */
export interface IDivisionEmployeesReader {
  /** Los que existen, incluidos los anulados: el consumidor decide qué acepta. */
  findEmployees(ids: readonly string[]): Promise<EmployeeRef[]>;
  /** ¿Algún colaborador no anulado (vigente o cesado) la tiene asignada? (D7) */
  hasEmployeesInDivision(divisionId: string): Promise<boolean>;
}
