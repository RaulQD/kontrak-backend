import {
  AuditAction,
  AuditContextProvider,
  AuditValues,
} from '../../../../../shared/audit/audit-entry';
import { diffAuditValues } from '../../../../../shared/audit/diff-audit-values';
import { Employer } from '../../domain/entities/employer.entity';
import { EmployerNotConfiguredError } from '../../domain/errors/employer.error';
import {
  EmployerOutput,
  toEmployerOutput,
  UpdateEmployerInput,
} from '../dto/employer.dto';
import { IEmployerRepository } from '../port/employer.repository.port';

/** La fila única se audita siempre con el mismo id. */
export const EMPLOYER_AUDIT_ID = '1';

export class UpdateEmployerUseCase {
  constructor(
    private readonly employerRepository: IEmployerRepository,
    private readonly auditContext: AuditContextProvider,
  ) {}

  async execute(input: UpdateEmployerInput): Promise<EmployerOutput> {
    const current = await this.employerRepository.find();
    if (!current) throw new EmployerNotConfiguredError();
    //valida y normaliza antes de tocar la base
    const next = Employer.create(input, current.updatedAt);

    //solo lo que cambio; si nada cambio, no se escribe ni se audita
    const diff = diffAuditValues(current.toProps(), next.toProps());
    if (!diff) return toEmployerOutput(current);

    const saved = await this.employerRepository.update(
      next,
      this.auditEntry(diff),
    );
    return toEmployerOutput(saved);
  }
  private auditEntry(diff: { oldValues: AuditValues; newValues: AuditValues }) {
    return {
      ...this.auditContext(),
      action: AuditAction.UPDATE,
      entityType: 'employer',
      entityId: EMPLOYER_AUDIT_ID,
      ...diff,
    };
  }
}
