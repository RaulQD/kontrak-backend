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
