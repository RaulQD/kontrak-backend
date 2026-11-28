import type { AuditEntry } from '../../../../shared/audit/audit-entry';
import type { Employer } from '../../domain/entities/employer.entity';

export interface IEmployerRepository {
  /** La fila única, o null si el seed todavía no la cargó. */
  find(): Promise<Employer | null>;
  /** Guarda los datos y la auditoría en la misma transacción. */
  update(employer: Employer, audit: AuditEntry): Promise<Employer>;
}
