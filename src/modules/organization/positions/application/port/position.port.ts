import { SctrRiskLevel } from '../../../../../generated/prisma/browser';
import { AuditEntry } from '../../../../../shared/audit/audit-entry';
import { Position } from '../../domain/entities/position.entity';

export type PositionFilters = {
  page: number;
  limit: number;
  search?: string;
  sctrRiskLevel?: SctrRiskLevel;
  requiresSctr?: boolean;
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
