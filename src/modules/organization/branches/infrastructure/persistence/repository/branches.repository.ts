import {
  Prisma,
  PrismaClient,
} from '../../../../../../generated/prisma/client';
import { writeAudit } from '../../../../../../platform/audit/audit-writer';
import { AuditEntry } from '../../../../../../shared/audit/audit-entry';
import {
  BranchCodeOwner,
  BranchFilters,
  IBranchRepository,
  Page,
} from '../../../application/port/branch.repository.port';
import { Branch } from '../../../domain/entities/branch.entity';
import {
  BranchNotFoundError,
  DuplicateBranchCodeError,
} from '../../../domain/errors/branch.error';
import { BranchMapper } from '../mapper/branches.mapper';
import { isRecordNotFound, violatedUniqueIndex } from '../prisma-error';
import type { UnitRef } from '../../../../unit-ref';

const escapeLike = (value: string): string => value.replace(/[\\%_]/g, '\\$&');

export class PrismaBranchRepository implements IBranchRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(filters: BranchFilters): Promise<Page<Branch>> {
    const where: Prisma.BranchWhereInput = {
      deletedAt: null,
      ...(filters.kind && { kind: filters.kind }),
      ...(filters.search && {
        OR: [
          {
            code: { contains: escapeLike(filters.search), mode: 'insensitive' },
          },
          {
            name: { contains: escapeLike(filters.search), mode: 'insensitive' },
          },
        ],
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.branch.findMany({
        where,
        orderBy: [{ code: 'asc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      this.prisma.branch.count({ where }),
    ]);
    return {
      items: rows.map((row) => BranchMapper.toEntity(row)),
      total,
      page: filters.page,
      limit: filters.limit,
    };
  }
  async findById(id: string): Promise<Branch | null> {
    const row = await this.prisma.branch.findFirst({
      where: { id, deletedAt: null },
    });
    return row ? BranchMapper.toEntity(row) : null;
  }
  async findCodeOwner(code: string): Promise<BranchCodeOwner | null> {
    const row = await this.prisma.branch.findUnique({
      where: { code },
      select: { id: true, deletedAt: true },
    });
    return row ? { id: row.id, annulled: row.deletedAt !== null } : null;
  }
  async create(branch: Branch, audit: AuditEntry): Promise<Branch> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.branch.create({
          data: BranchMapper.toPersistence(branch),
        });
        await writeAudit(tx, audit);
        return created;
      });
      return BranchMapper.toEntity(row);
    } catch (error) {
      throw this.translate(error, branch);
    }
  }
  async update(branch: Branch, audit: AuditEntry): Promise<Branch> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.branch.update({
          where: { id: branch.id, deletedAt: null },
          data: BranchMapper.toUpdateData(branch),
        });
        await writeAudit(tx, audit);
        return updated;
      });
      return BranchMapper.toEntity(row);
    } catch (error) {
      throw this.translate(error, branch);
    }
  }
  async softDelete(
    id: string,
    deletedAt: Date,
    audit: AuditEntry,
  ): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.branch.update({
          where: { id, deletedAt: null },
          data: { deletedAt },
        });
        await writeAudit(tx, audit);
      });
    } catch (error) {
      if (isRecordNotFound(error)) throw new BranchNotFoundError(id);
      throw error;
    }
  }

  async findRefs(ids: readonly string[]): Promise<UnitRef[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.branch.findMany({
      where: { id: { in: [...ids] } }, // incluye inactivas y anuladas
      select: { id: true, name: true, isActive: true, deletedAt: true },
    });
    return rows.map(({ id, name, isActive, deletedAt }) => ({
      id,
      name,
      isActive,
      annulled: deletedAt !== null,
    }));
  }
  async isInUse(id: string): Promise<boolean> {
    // Cuenta los contratos en cualquier estado: siguen siendo rastro legal.
    const contract = await this.prisma.contract.findFirst({
      where: { branchId: id },
      select: { id: true },
    });
    return contract !== null;
  }

  /** Carreras: otra petición tomó el código entre la consulta y la escritura. */
  private translate(error: unknown, branch: Branch): unknown {
    if (violatedUniqueIndex(error) === 'branches_code_key') {
      return new DuplicateBranchCodeError(branch.code, false);
    }
    if (isRecordNotFound(error)) return new BranchNotFoundError(branch.id);
    return error;
  }
}
