import { describe, expect, it, vi } from 'vitest';
import {
  Prisma,
  type PrismaClient,
} from '../../../../../generated/prisma/client';
import type { AuditEntry } from '../../../../../shared/audit/audit-entry';
import { Employee } from '../../../domain/entities/employee.entity';
import { EmployeeAlreadyTerminatedError } from '../../../domain/errors/employee.error';
import { PrismaEmployeeRepository } from './employee.repository';

/**
 * Cómo traduce terminate los errores de la base (US-022, PR 1). La consulta
 * real la cubren los e2e; aquí solo importa qué hace con cada error.
 */
const ID = '7d0b6c0e-0a0e-4f9b-9a57-2f4b6d1c3e10';
const NOW = new Date('2026-12-16T15:00:00.000Z');

const CESADO = Employee.create(
  {
    employeeCode: null,
    documentType: 'DNI',
    documentNumber: '40506070',
    firstNames: 'MARIA ELENA',
    lastNameFather: 'QUISPE',
    lastNameMother: 'ROJAS',
    sex: null,
    birthDate: null,
    maritalStatus: null,
    nationality: 'PERUANA',
    corporateEmail: 'maria.quispe@empresa.pe',
    personalEmail: null,
    phone: null,
    address: null,
    ubigeoId: null,
    hireDate: new Date('2026-08-17T00:00:00.000Z'),
    hasChildrenUnder18: false,
    essaludLifeInsurance: false,
    photoUrl: null,
    branchId: null,
    positionId: null,
    divisionId: null,
  },
  ID,
  NOW,
).terminate(
  {
    date: new Date('2026-12-16T00:00:00.000Z'),
    reason: 'RENUNCIA',
    reasonDetail: null,
  },
  new Date('2026-12-16T00:00:00.000Z'),
);

const AUDIT: AuditEntry = {
  actorUserId: 'user-1',
  ipAddress: '127.0.0.1',
  correlationId: 'req-1',
  action: 'UPDATE',
  entityType: 'employees',
  entityId: ID,
  oldValues: { status: 'ACTIVO' },
  newValues: { status: 'CESADO' },
};

/** Un PrismaClient cuya transacción falla con `error`. */
const failingPrisma = (error: unknown) =>
  ({
    $transaction: vi.fn().mockRejectedValue(error),
  }) as unknown as PrismaClient;

describe('PrismaEmployeeRepository.terminate', () => {
  it('P2025 (otra petición lo cesó o lo anuló en el medio) se traduce a 409', async () => {
    const p2025 = new Prisma.PrismaClientKnownRequestError('Not found', {
      code: 'P2025',
      clientVersion: 'test',
    });
    const repository = new PrismaEmployeeRepository(failingPrisma(p2025));

    await expect(repository.terminate(CESADO, AUDIT)).rejects.toThrow(
      EmployeeAlreadyTerminatedError,
    );
  });

  it('cualquier otro error se relanza: la API no puede responder 200 si no cesó', async () => {
    const caida = new Error('se perdió la conexión con la base');
    const repository = new PrismaEmployeeRepository(failingPrisma(caida));

    await expect(repository.terminate(CESADO, AUDIT)).rejects.toBe(caida);
  });
});
