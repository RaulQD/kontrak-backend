import { AuditEntry } from '../../../../shared/audit/audit-entry';
import { User } from '../../domain/entities/user.entity';
import { AccountLinks, UserAccessStatus } from '../../domain/types';

export interface IUserRepository {
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  save(user: User): Promise<void>;
  findAccountLinks(userId: string): Promise<AccountLinks>;
  findPermissionsByUserId(userId: string): Promise<string[]>;
  findAccessStatus(id: string): Promise<UserAccessStatus | null>;
  markTokensRevoked(id: string, at: Date): Promise<void>;
  /** La cuenta viva del colaborador; hay una como máximo (US-022, D11). */
  findByEmployeeId(employeeId: string): Promise<User | null>;
  deactivate(id: string, at: Date, audit: AuditEntry): Promise<void>;
}
