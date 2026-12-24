import {
  AuditAction,
  AuditContextProvider,
  AuditEntry,
} from '../../../../../shared/audit/audit-entry';
import {
  DivisionInUseError,
  DivisionNotFoundError,
} from '../../domain/errors/division.error';
import {
  IDivisionEmployeesReader,
  IDivisionRepository,
} from '../port/division.port';

export class DeleteDivisionUseCase {
  constructor(
    private readonly divisionRepository: IDivisionRepository,
    private readonly employeeDivisionReader: IDivisionEmployeesReader,
    private readonly auditContextProvider: AuditContextProvider,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async execute(id: string): Promise<void> {
    const division = await this.divisionRepository.findById(id);
    if (!division) throw new DivisionNotFoundError(id);

    if (
      (await this.divisionRepository.isInUse(id)) ||
      (await this.employeeDivisionReader.hasEmployeesInDivision(id))
    ) {
      throw new DivisionInUseError();
    }
    const deletedAt = this.clock();
    await this.divisionRepository.softDelete(
      id,
      deletedAt,
      this.auditEntry(id, deletedAt),
    );
  }
  private auditEntry(id: string, deletedAt: Date): AuditEntry {
    return {
      ...this.auditContextProvider(),
      action: AuditAction.DELETE,
      entityType: 'divisions',
      entityId: id,
      oldValues: { deletedAt: null },
      newValues: { deletedAt: deletedAt.toISOString() },
    };
  }
}
