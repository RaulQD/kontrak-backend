import {
  AuditAction,
  AuditContextProvider,
  AuditEntry,
} from '../../../../../shared/audit/audit-entry';
import { diffAuditValues } from '../../../../../shared/audit/diff-audit-values';
import { Position } from '../../domain/entities/position.entity';
import { DuplicatePositionNameError } from '../../domain/errors/position-error';
import {
  CreatePositionInput,
  PositionOutput,
  toPositionOutput,
} from '../dto/position.dto';
import {
  IPositionDivisionReader,
  IPositionRepository,
} from '../port/position.port';
import { assertDivisionAssignable, loadDivisionNames } from '../division';

export class CreatePositionUseCase {
  constructor(
    private readonly positionRepository: IPositionRepository,
    private readonly divisionReader: IPositionDivisionReader,
    private readonly auditContext: AuditContextProvider,
    private readonly newId: () => string = () => crypto.randomUUID(),
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async execute(input: CreatePositionInput): Promise<PositionOutput> {
    const position = Position.create(
      {
        name: input.name,
        sctrRiskLevel: input.sctrRiskLevel,
        requiresSctr: input.requiresSctr,
        minSalary: input.minSalary ?? null,
        maxSalary: input.maxSalary ?? null,
        sunatOccupationCode: input.sunatOccupationCode ?? null,
        divisionId: input.divisionId ?? null,
      },
      this.newId(),
      this.clock(),
    );
    const owner = await this.positionRepository.findNameOwner(position.name);
    if (owner) {
      throw new DuplicatePositionNameError(position.name, owner.annulled);
    }
    if (position.divisionId !== null) {
      await assertDivisionAssignable(this.divisionReader, position.divisionId);
    }

    const saved = await this.positionRepository.create(
      position,
      this.auditEntry(position),
    );
    const divisionNames = await loadDivisionNames(this.divisionReader, [saved]);
    return toPositionOutput(saved, divisionNames);
  }

  private auditEntry(position: Position): AuditEntry {
    // Un alta es un diff contra nada: newValues lleva los campos con valor,
    // incluido el código que se generó.
    const diff = diffAuditValues(
      {},
      { code: position.code, ...position.toProps() },
    );
    return {
      ...this.auditContext(),
      action: AuditAction.CREATE,
      entityType: 'positions',
      entityId: position.id,
      oldValues: null,
      newValues: diff?.newValues ?? null,
    };
  }
}
