import {
  AuditAction,
  AuditContextProvider,
  AuditEntry,
  AuditValues,
} from '../../../../../shared/audit/audit-entry';
import { diffAuditValues } from '../../../../../shared/audit/diff-audit-values';
import {
  BranchNotFoundError,
  DuplicateBranchCodeError,
  UbigeoNotFoundError,
} from '../../domain/errors/branch.error';
import {
  BranchOutput,
  toBranchOutput,
  UpdateBranchInput,
} from '../dto/branch.dto';
import {
  IBranchRepository,
  IUbigeoReader,
} from '../port/branch.repository.port';

export class UpdateBranchUseCase {
  constructor(
    private readonly branchRepository: IBranchRepository,
    private readonly ubigeoReader: IUbigeoReader,
    private readonly auditContext: AuditContextProvider,
  ) {}

  async execute(id: string, input: UpdateBranchInput): Promise<BranchOutput> {
    const current = await this.branchRepository.findById(id);
    if (!current) throw new BranchNotFoundError(id);
    // valida y normaliza antes de tocar la base de datos
    const next = current.withPatch(input);

    const diff = diffAuditValues(current.toProps(), next.toProps());
    if (!diff) return toBranchOutput(current);

    if (next.code !== current.code) {
      const owner = await this.branchRepository.findCodeOwner(next.code);
      if (owner && owner.id !== id) {
        throw new DuplicateBranchCodeError(next.code, owner.annulled);
      }
    }
    if (
      next.ubigeoId !== null &&
      next.ubigeoId !== current.ubigeoId &&
      !(await this.ubigeoReader.exists(next.ubigeoId))
    ) {
      throw new UbigeoNotFoundError(next.ubigeoId);
    }
    const saved = await this.branchRepository.update(
      next,
      this.auditEntry(id, diff),
    );
    return toBranchOutput(saved);
  }

  private auditEntry(
    id: string,
    diff: { oldValues: AuditValues; newValues: AuditValues },
  ): AuditEntry {
    return {
      ...this.auditContext(),
      action: AuditAction.UPDATE,
      entityType: 'branches',
      entityId: id,
      ...diff,
    };
  }
}
