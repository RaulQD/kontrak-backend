import { describe, expect, it, vi } from 'vitest';
import {
  Prisma,
  type PrismaClient,
} from '../../../../../../generated/prisma/client';
import type { AuditEntry } from '../../../../../../shared/audit/audit-entry';
import { DivisionNotFoundError } from '../../../domain/errors/division.error';
import { PrismaDivisionRepository } from './divisions.repository';

/**
 * Cómo traduce softDelete los errores de la base (US-034, PR 2). La consulta
 * real la cubren los e2e; aquí solo importa qué hace con cada error.
 */
const ID = 'd1a2b3c4-d5e6-4f7a-8b9c-0d1e2f3a4b5c';
const NOW = new Date('2027-01-13T15:00:00.000Z');
const AUDIT: AuditEntry = {
  actorUserId: 'user-1',
  ipAddress: '127.0.0.1',
  correlationId: 'req-1',
  action: 'DELETE',
  entityType: 'divisions',
  entityId: ID,
  oldValues: { deletedAt: null },
  newValues: { deletedAt: NOW.toISOString() },
};

/** Un PrismaClient cuya transacción falla con `error`. */
const failingPrisma = (error: unknown) =>
  ({
    $transaction: vi.fn().mockRejectedValue(error),
  }) as unknown as PrismaClient;

describe('PrismaDivisionRepository.softDelete', () => {
  it('P2025 (no existe o ya estaba anulada) se traduce a 404', async () => {
    const p2025 = new Prisma.PrismaClientKnownRequestError('Not found', {
      code: 'P2025',
      clientVersion: 'test',
    });
    const repository = new PrismaDivisionRepository(failingPrisma(p2025));

    await expect(repository.softDelete(ID, NOW, AUDIT)).rejects.toThrow(
      DivisionNotFoundError,
    );
  });

  it('cualquier otro error se relanza: la API no puede responder 200 si no anuló', async () => {
    const caida = new Error('se perdió la conexión con la base');
    const repository = new PrismaDivisionRepository(failingPrisma(caida));

    await expect(repository.softDelete(ID, NOW, AUDIT)).rejects.toBe(caida);
  });
});

describe('PrismaDivisionRepository.clearManager (US-022, D12)', () => {
  const MANAGER = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
  const OTRA = 'e1f2a3b4-c5d6-4e7f-9a0b-1c2d3e4f5a6b';
  const auditDe = (entityId: string): AuditEntry => ({
    ...AUDIT,
    action: 'UPDATE',
    entityId,
    oldValues: { managerEmployeeId: MANAGER },
    newValues: { managerEmployeeId: null },
  });

  /** Una transacción falsa: `counts` es lo que devuelve cada updateMany. */
  const prismaCon = (counts: number[]) => {
    const tx = {
      division: {
        updateMany: vi
          .fn()
          .mockImplementation(async () => ({ count: counts.shift() ?? 0 })),
      },
      auditLog: { create: vi.fn().mockResolvedValue(undefined) },
    };
    const prisma = {
      $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    } as unknown as PrismaClient;
    return { prisma, tx };
  };

  it('solo cambia y audita las divisiones que este colaborador todavía dirige', async () => {
    // La segunda ya tiene otro jefe: otra petición se lo cambió en el medio.
    const { prisma, tx } = prismaCon([1, 0]);
    const repository = new PrismaDivisionRepository(prisma);

    const cambiadas = await repository.clearManager(MANAGER, [
      auditDe(ID),
      auditDe(OTRA),
    ]);

    expect(cambiadas).toBe(1);
    expect(tx.division.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: ID, managerEmployeeId: MANAGER, deletedAt: null },
      data: { managerEmployeeId: null },
    });
    expect(tx.auditLog.create).toHaveBeenCalledOnce();
    expect(tx.auditLog.create.mock.calls[0]?.[0]).toMatchObject({
      data: { entityId: ID, action: 'UPDATE' },
    });
  });

  it('cambia todas en una sola transacción y devuelve cuántas cambió', async () => {
    const { prisma, tx } = prismaCon([1, 1]);
    const repository = new PrismaDivisionRepository(prisma);

    const cambiadas = await repository.clearManager(MANAGER, [
      auditDe(ID),
      auditDe(OTRA),
    ]);

    expect(cambiadas).toBe(2);
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(tx.auditLog.create).toHaveBeenCalledTimes(2);
  });
});
