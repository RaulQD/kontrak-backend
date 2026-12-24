import {
  AuditAction,
  AuditContextProvider,
  AuditEntry,
  AuditValues,
} from '../../../../../shared/audit/audit-entry';
import { diffAuditValues } from '../../../../../shared/audit/diff-audit-values';
import {
  DivisionNotFoundError,
  DuplicateDivisionCodeError,
} from '../../domain/errors/division.error';
import {
  DivisionOutput,
  toDivisionOutput,
  UpdateDivisionInput,
} from '../dto/division.dto';
import { assertManagerAssignable, loadManagers } from '../manager';
import {
  IDivisionEmployeesReader,
  IDivisionRepository,
} from '../port/division.port';

export class UpdateDivisionUseCase {
  constructor(
    private readonly divisionRepository: IDivisionRepository,
    private readonly employees: IDivisionEmployeesReader,
    private readonly auditContext: AuditContextProvider,
  ) {}

  async execute(
    id: string,
    input: UpdateDivisionInput,
  ): Promise<DivisionOutput> {
    const current = await this.divisionRepository.findById(id);
    if (!current) throw new DivisionNotFoundError(id);
    // valida y normaliza antes de tocar la base de datos
    const next = current.withPatch(input);

    const diff = diffAuditValues(current.toProps(), next.toProps());
    if (!diff) {
      return toDivisionOutput(
        current,
        await loadManagers(this.employees, [current]),
      );
    }

    if (next.code !== current.code) {
      const owner = await this.divisionRepository.findCodeOwner(next.code);
      if (owner && owner.id !== id) {
        throw new DuplicateDivisionCodeError(next.code, owner.annulled);
      }
    }
    // D4: solo se valida el jefe que cambia. Uno que después dejó de estar
    // ACTIVO no impide editar el nombre, y null siempre es válido.
    if (
      next.managerEmployeeId !== null &&
      next.managerEmployeeId !== current.managerEmployeeId
    ) {
      await assertManagerAssignable(this.employees, next.managerEmployeeId);
    }
    const saved = await this.divisionRepository.update(
      next,
      this.auditEntry(id, diff),
    );
    return toDivisionOutput(saved, await loadManagers(this.employees, [saved]));
  }

  private auditEntry(
    id: string,
    diff: { oldValues: AuditValues; newValues: AuditValues },
  ): AuditEntry {
    return {
      ...this.auditContext(),
      action: AuditAction.UPDATE,
      entityType: 'divisions',
      entityId: id,
      ...diff,
    };
  }
}
