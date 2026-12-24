import {
  Prisma,
  PrismaClient,
} from '../../../../../../generated/prisma/client';
import { writeAudit } from '../../../../../../platform/audit/audit-writer';
import { AuditEntry } from '../../../../../../shared/audit/audit-entry';
import type { UnitRef } from '../../../../unit-ref';
import {
  IPositionRepository,
  Page,
  PositionFilters,
  PositionNameOwner,
} from '../../../application/port/position.port';
import { Position } from '../../../domain/entities/position.entity';
import {
  DuplicatePositionNameError,
  PositionNotFoundError,
} from '../../../domain/errors/position-error';
import { PositionMapper } from '../mapper/position.mapper';
import { isDuplicateName, isRecordNotFound } from '../prisma-error';

const escapeLike = (value: string): string => value.replace(/[\\%_]/g, '\\$&');

export class PrismaPositionRepository implements IPositionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(filters: PositionFilters): Promise<Page<Position>> {
    const where: Prisma.PositionWhereInput = {
      deletedAt: null,
      ...(filters.sctrRiskLevel && { sctrRiskLevel: filters.sctrRiskLevel }),
      ...(filters.requiresSctr !== undefined && {
        requiresSctr: filters.requiresSctr,
      }),
      ...(filters.divisionId && { divisionId: filters.divisionId }),
      ...(filters.search && {
        name: { contains: escapeLike(filters.search), mode: 'insensitive' },
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.position.findMany({
        where,
        orderBy: [{ name: 'asc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      this.prisma.position.count({ where }),
    ]);
    return {
      items: rows.map((row) => PositionMapper.toEntity(row)),
      total,
      page: filters.page,
      limit: filters.limit,
    };
  }

  async findById(id: string): Promise<Position | null> {
    const row = await this.prisma.position.findUnique({
      where: { id, deletedAt: null },
    });
    return row ? PositionMapper.toEntity(row) : null;
  }

  async findNameOwner(name: string): Promise<PositionNameOwner | null> {
    const row = await this.prisma.position.findUnique({
      where: { name },
      select: { id: true, deletedAt: true },
    });
    return row ? { id: row.id, annulled: row.deletedAt !== null } : null;
  }
  async create(position: Position, audit: AuditEntry): Promise<Position> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.position.create({
          data: PositionMapper.toPersistence(position),
        });
        await writeAudit(tx, audit);
        return created;
      });
      return PositionMapper.toEntity(row);
    } catch (error) {
      throw this.translate(error, position);
    }
  }
  async update(position: Position, audit: AuditEntry): Promise<Position> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.position.update({
          where: { id: position.id, deletedAt: null },
          data: PositionMapper.toUpdateData(position),
        });
        await writeAudit(tx, audit);
        return updated;
      });
      return PositionMapper.toEntity(row);
    } catch (error) {
      throw this.translate(error, position);
    }
  }
  async softDelete(
    id: string,
    deletedAt: Date,
    audit: AuditEntry,
  ): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.position.update({
          where: { id, deletedAt: null },
          data: { deletedAt },
        });
        await writeAudit(tx, audit);
      });
    } catch (error) {
      if (isRecordNotFound(error)) throw new PositionNotFoundError(id);
      throw error;
    }
  }
  async findRefs(ids: readonly string[]): Promise<UnitRef[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.position.findMany({
      where: { id: { in: [...ids] } }, // incluye inactivos y anulados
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
      where: { positionId: id },
      select: { id: true },
    });
    return contract !== null;
  }
  private translate(error: unknown, position: Position): unknown {
    if (isDuplicateName(error)) {
      return new DuplicatePositionNameError(position.name, false);
    }
    if (isRecordNotFound(error)) return new PositionNotFoundError(position.id);
    return error;
  }
}
