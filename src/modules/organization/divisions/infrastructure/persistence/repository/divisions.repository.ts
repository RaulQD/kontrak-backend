import type {
  Prisma,
  PrismaClient,
} from '../../../../../../generated/prisma/client';
import { writeAudit } from '../../../../../../platform/audit/audit-writer';
import { AuditEntry } from '../../../../../../shared/audit/audit-entry';
import type { UnitRef } from '../../../../unit-ref';
import {
  DivisionCodeOwner,
  DivisionFilters,
  IDivisionRepository,
  Page,
} from '../../../application/port/division.port';
import { Division } from '../../../domain/entities/division.entity';
import { DivisionMapper } from '../mapper/division.mapper';
import { isDuplicateCode, isRecordNotFound } from '../prisma-error';
import {
  DivisionNotFoundError,
  DuplicateDivisionCodeError,
} from '../../../domain/errors/division.error';

const escapeLike = (value: string): string => value.replace(/[\\%_]/g, '\\$&');

export class PrismaDivisionRepository implements IDivisionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(filters: DivisionFilters): Promise<Page<Division>> {
    const where: Prisma.DivisionWhereInput = {
      deletedAt: null,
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
      this.prisma.division.findMany({
        where,
        orderBy: [{ code: 'asc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      this.prisma.division.count({ where }),
    ]);
    return {
      items: rows.map((row) => DivisionMapper.toEntity(row)),
      total,
      page: filters.page,
      limit: filters.limit,
    };
  }
  async findById(id: string): Promise<Division | null> {
    const row = await this.prisma.division.findFirst({
      where: { id, deletedAt: null },
    });
    return row ? DivisionMapper.toEntity(row) : null;
  }
  async findCodeOwner(code: string): Promise<DivisionCodeOwner | null> {
    const row = await this.prisma.division.findUnique({
      where: { code },
      select: { id: true, deletedAt: true },
    });
    return row ? { id: row.id, annulled: row.deletedAt !== null } : null;
  }
  async create(division: Division, audit: AuditEntry): Promise<Division> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.division.create({
          data: DivisionMapper.toPersistence(division),
        });
        await writeAudit(tx, audit);
        return created;
      });
      return DivisionMapper.toEntity(row);
    } catch (error) {
      throw this.translate(error, division);
    }
  }
  async update(division: Division, audit: AuditEntry): Promise<Division> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        // deletedAt: null: si otra petición la anuló entre medio, P2025 → 404.
        const updated = await tx.division.update({
          where: { id: division.id, deletedAt: null },
          data: DivisionMapper.toUpdateData(division),
        });
        await writeAudit(tx, audit);
        return updated;
      });
      return DivisionMapper.toEntity(row);
    } catch (error) {
      throw this.translate(error, division);
    }
  }
  async findRefs(ids: readonly string[]): Promise<UnitRef[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.division.findMany({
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

  /** Carreras: otra petición tomó el código entre la consulta y la escritura. */
  private translate(error: unknown, division: Division): unknown {
    if (isDuplicateCode(error)) {
      return new DuplicateDivisionCodeError(division.code, false);
    }
    if (isRecordNotFound(error)) return new DivisionNotFoundError(division.id);
    return error;
  }
}
