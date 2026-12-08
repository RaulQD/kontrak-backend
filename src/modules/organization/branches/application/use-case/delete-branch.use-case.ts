import {
  AuditAction,
  AuditContextProvider,
  AuditEntry,
} from '../../../../../shared/audit/audit-entry';
import {
  BranchInUseError,
  BranchNotFoundError,
} from '../../domain/errors/branch.error';
import {
  IBranchEmployeesReader,
  IBranchRepository,
} from '../port/branch.repository.port';

export class DeleteBranchUseCase {
  constructor(
    private readonly branchRepository: IBranchRepository,
    private readonly employeeUsage: IBranchEmployeesReader,
    private readonly auditContext: AuditContextProvider,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async execute(id: string): Promise<void> {
    const branchExists = await this.branchRepository.findById(id);
    if (!branchExists) throw new BranchNotFoundError(id);

    if (
      (await this.branchRepository.isInUse(id)) ||
      (await this.employeeUsage.hasEmployeesInBranch(id))
    ) {
      throw new BranchInUseError();
    }

    const deletedAt = this.clock();
    await this.branchRepository.softDelete(
      id,
      deletedAt,
      this.auditEntry(id, deletedAt),
    );
  }

  private auditEntry(id: string, deletedAt: Date): AuditEntry {
    return {
      ...this.auditContext(),
      action: AuditAction.DELETE,
      entityType: 'branches',
      entityId: id,
      oldValues: { deletedAt: null },
      newValues: { deletedAt: deletedAt.toISOString() },
    };
  }
}
