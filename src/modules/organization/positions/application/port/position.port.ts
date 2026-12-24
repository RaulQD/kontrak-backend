import { SctrRiskLevel } from '../../../../../generated/prisma/browser';
import { AuditEntry } from '../../../../../shared/audit/audit-entry';
import { Position } from '../../domain/entities/position.entity';
import type { UnitRef } from '../../../unit-ref';
export type PositionFilters = {
  page: number;
  limit: number;
  search?: string;
  sctrRiskLevel?: SctrRiskLevel;
  requiresSctr?: boolean;
  divisionId?: string;
};

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export type PositionNameOwner = { id: string; annulled: boolean };

export interface IPositionRepository {
  list(filters: PositionFilters): Promise<Page<Position>>;
  findById(id: string): Promise<Position | null>;
  findNameOwner(name: string): Promise<PositionNameOwner | null>;
  create(position: Position, audit: AuditEntry): Promise<Position>;
  update(position: Position, audit: AuditEntry): Promise<Position>;
  softDelete(id: string, deletedAt: Date, audit: AuditEntry): Promise<void>;
  isInUse(positionId: string): Promise<boolean>;
}
export interface IPositionEmployeesReader {
  hasEmployeesInPosition(positionId: string): Promise<boolean>;
}
/**
 * Las divisiones, para validar y nombrar la del puesto (US-034, D12). Las dos
 * tablas son de organization: lo cumple PrismaDivisionRepository y se conecta
 * en organization/index.ts.
 */
export interface IPositionDivisionReader {
  /** Las que existen, incluidas las inactivas y las anuladas. */
  findRefs(ids: readonly string[]): Promise<UnitRef[]>;
}
