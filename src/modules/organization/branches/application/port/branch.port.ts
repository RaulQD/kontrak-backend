import { BranchKind } from '../../../../../generated/prisma/browser';
import { AuditEntry } from '../../../../../shared/audit/audit-entry';
import { Branch } from '../../domain/entities/branch.entity';

export type BranchFilters = {
  page: number;
  limit: number;
  search?: string;
  kind?: BranchKind;
};

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}
/** Quién tiene un código, incluidas las sedes anuladas (D1). */
export type BranchCodeOwner = { id: string; annulled: boolean };

export interface IBranchRepository {
  list(filters: BranchFilters): Promise<Page<Branch>>;
  findById(id: string): Promise<Branch | null>;
  findCodeOwner(code: string): Promise<BranchCodeOwner | null>;
  create(branch: Branch, audit: AuditEntry): Promise<Branch>;
  update(branch: Branch, audit: AuditEntry): Promise<Branch>;
  softDelete(id: string, deletedAt: Date, audit: AuditEntry): Promise<void>;
  /** Algún contrato la usa, en cualquier estado. Los colaboradores los responde IBranchEmployeesReader. */
  isInUse(id: string): Promise<boolean>;
}

export interface IUbigeoReader {
  exists(id: string): Promise<boolean>;
}
export interface IBranchEmployeesReader {
  hasEmployeesInBranch(branchId: string): Promise<boolean>;
}
