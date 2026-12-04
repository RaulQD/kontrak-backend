import {
  AuditAction,
  AuditContextProvider,
  AuditEntry,
} from '../../../../../shared/audit/audit-entry';
import {
  PositionInUseError,
  PositionNotFoundError,
} from '../../domain/errors/position-error';

import { IPositionRepository } from '../port/position.port';

export class DeletePositionUseCase {
  constructor(
    private readonly positionRepository: IPositionRepository,
    private readonly auditContext: AuditContextProvider,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async execute(id: string): Promise<void> {
    const position = await this.positionRepository.findById(id);
    if (!position) throw new PositionNotFoundError(id);

    // D6: un contrato en cualquier estado es rastro legal.
    if (await this.positionRepository.isInUse(id)) {
      throw new PositionInUseError();
    }

    const deletedAt = this.clock();
    await this.positionRepository.softDelete(
      id,
      deletedAt,
      this.auditEntry(id, deletedAt),
    );
  }

  private auditEntry(id: string, deletedAt: Date): AuditEntry {
    return {
      ...this.auditContext(),
      action: AuditAction.DELETE,
      entityType: 'positions',
      entityId: id,
      oldValues: { deletedAt: null },
      newValues: { deletedAt: deletedAt.toISOString() },
    };
  }
}
