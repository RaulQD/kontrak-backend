import {
  AuditAction,
  AuditContextProvider,
  AuditEntry,
} from '../../../../../shared/audit/audit-entry';
import { Branch } from '../../domain/entities/branch.entity';
import {
  BranchOutput,
  CreateBranchInput,
  toBranchOutput,
} from '../dto/branch.dto';
import {
  IBranchRepository,
  IUbigeoReader,
} from '../port/branch.repository.port';
import {
  DuplicateBranchCodeError,
  UbigeoNotFoundError,
} from '../../domain/errors/branch.error';
import { diffAuditValues } from '../../../../../shared/audit/diff-audit-values';

export class CreateBranchUseCase {
  constructor(
    private readonly branchRepository: IBranchRepository,
    private readonly ubigeoReader: IUbigeoReader,
    private readonly auditContext: AuditContextProvider,
    private readonly newId: () => string = () => crypto.randomUUID(),
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async execute(input: CreateBranchInput): Promise<BranchOutput> {
    const branch = Branch.create(
      {
        code: input.code,
        name: input.name,
        kind: input.kind,
        address: input.address ?? null,
        ubigeoId: input.ubigeoId ?? null,
        sunatEstablishmentCode: input.sunatEstablishmentCode ?? null,
      },
      this.newId(),
      this.clock(),
    );
    const owner = await this.branchRepository.findCodeOwner(branch.code);
    if (owner) throw new DuplicateBranchCodeError(branch.code, owner.annulled);

    if (
      branch.ubigeoId !== null &&
      !(await this.ubigeoReader.exists(branch.ubigeoId))
    ) {
      throw new UbigeoNotFoundError(branch.ubigeoId);
    }
    const saved = await this.branchRepository.create(
      branch,
      this.auditEntry(branch),
    );
    return toBranchOutput(saved);
  }

  private auditEntry(branch: Branch): AuditEntry {
    // Un alta es un diff contra nada: newValues lleva los campos con valor.
    const diff = diffAuditValues({}, branch.toProps());
    return {
      ...this.auditContext(),
      action: AuditAction.CREATE,
      entityType: 'branches',
      entityId: branch.id,
      oldValues: null,
      newValues: diff?.newValues ?? null,
    };
  }
}
