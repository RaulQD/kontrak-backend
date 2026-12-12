import {
  AuditAction,
  AuditContextProvider,
  AuditEntry,
} from '../../../../../shared/audit/audit-entry';
import { diffAuditValues } from '../../../../../shared/audit/diff-audit-values';
import { Division } from '../../domain/entities/division.entity';
import { DuplicateDivisionCodeError } from '../../domain/errors/division.error';
import {
  CreateDivisionInput,
  DivisionOutput,
  toDivisionOutput,
} from '../dto/division.dto';
import { assertManagerAssignable, loadManagers } from '../manager';
import {
  IDivisionEmployeesReader,
  IDivisionRepository,
} from '../port/division.port';

export class CreateDivisionUseCase {
  constructor(
    private readonly divisionRepository: IDivisionRepository,
    private readonly employeeDivisionReader: IDivisionEmployeesReader,
    private readonly auditContextProvider: AuditContextProvider,
    private readonly newId: () => string = () => crypto.randomUUID(),
    private readonly clock: () => Date = () => new Date(),
  ) {}
  async execute(input: CreateDivisionInput): Promise<DivisionOutput> {
    const division = Division.create(
      {
        code: input.code,
        name: input.name,
        managerEmployeeId: input.managerEmployeeId ?? null,
      },
      this.newId(),
      this.clock(),
    );
    const owner = await this.divisionRepository.findCodeOwner(division.code);
    if (owner) {
      throw new DuplicateDivisionCodeError(division.code, owner.annulled);
    }
    if (division.managerEmployeeId !== null) {
      await assertManagerAssignable(
        this.employeeDivisionReader,
        division.managerEmployeeId,
      );
    }
    const saved = await this.divisionRepository.create(
      division,
      this.auditEntry(division),
    );
    return toDivisionOutput(
      saved,
      await loadManagers(this.employeeDivisionReader, [saved]),
    );
  }

  private auditEntry(division: Division): AuditEntry {
    // Un alta es un diff contra nada: newValues lleva los campos con valor.
    const diff = diffAuditValues({}, division.toProps());
    return {
      ...this.auditContextProvider(),
      action: AuditAction.CREATE,
      entityType: 'divisions',
      entityId: division.id,
      oldValues: null,
      newValues: diff?.newValues ?? null,
    };
  }
}
