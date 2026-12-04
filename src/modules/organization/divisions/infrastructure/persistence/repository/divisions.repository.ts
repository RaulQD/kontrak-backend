import type { PrismaClient } from '../../../../../../generated/prisma/client';
import type { UnitRef } from '../../../../unit-ref';

/** Hoy solo lo usa employees para validar y nombrar (TASK-09). US-034 lo hará crecer. */
export class PrismaDivisionRepository {
  constructor(private readonly prisma: PrismaClient) {}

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
}
