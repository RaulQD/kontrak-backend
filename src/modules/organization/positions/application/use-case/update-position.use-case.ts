import {
  AuditAction,
  AuditContextProvider,
  AuditEntry,
  AuditValues,
} from '../../../../../shared/audit/audit-entry';
import { diffAuditValues } from '../../../../../shared/audit/diff-audit-values';
import {
  DuplicatePositionNameError,
  PositionNotFoundError,
} from '../../domain/errors/position-error';
import {
  PositionOutput,
  toPositionOutput,
  UpdatePositionInput,
} from '../dto/position.dto';
import { IPositionRepository } from '../port/position.port';

export class UpdatePositionUseCase {
  constructor(
    private readonly positionRepository: IPositionRepository,
    private readonly auditContext: AuditContextProvider,
  ) {}
  async execute(
    id: string,
    input: UpdatePositionInput,
  ): Promise<PositionOutput> {
    const currentPosition = await this.positionRepository.findById(id);
    if (!currentPosition) throw new PositionNotFoundError(id);

    const next = currentPosition.withPatch(input);
    const diff = diffAuditValues(currentPosition.toProps(), next.toProps());
    if (!diff) return toPositionOutput(currentPosition);

    if (next.name !== currentPosition.name) {
      const owner = await this.positionRepository.findNameOwner(next.name);
      if (owner && owner.id !== currentPosition.id) {
        throw new DuplicatePositionNameError(next.name, owner.annulled);
      }
    }
    const saved = await this.positionRepository.update(
      next,
      this.auditEntry(id, diff),
    );
    return toPositionOutput(saved);
  }
  private auditEntry(
    id: string,
    diff: { oldValues: AuditValues; newValues: AuditValues },
  ): AuditEntry {
    return {
      ...this.auditContext(),
      action: AuditAction.UPDATE,
      entityType: 'positions',
      entityId: id,
      ...diff,
    };
  }
}
