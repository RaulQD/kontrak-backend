import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { Express } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/platform/database/prisma';
import {
  borrarUsuarios,
  crearUsuarioConRol,
  loginToken,
} from '../helpers/auth';

/**
 * TASK-09 (D9): una sede o un puesto con colaboradores asignados no se puede
 * anular. Cuentan los vigentes y los cesados; los anulados no.
 *
 * Marcas de este archivo: el apellido paterno de los colaboradores y el
 * prefijo E2E-USO de sedes y puestos. Se borran al empezar y al terminar, en
 * ese orden (ON DELETE RESTRICT), para que employees.e2e no encuentre
 * colaboradores ajenos a su fixture.
 */
const MARCA = 'E2E-USO-ORG';
const PREFIJO = 'E2E-USO';
const EMAIL = 'e2e-organization-in-use@test.local';
// DNIs 630000xx: no chocan con los de otros archivos e2e ni contienen "4050".
let secuencia = 0;

type Estado = 'vigente' | 'cesado' | 'anulado';

const borrarDatos = async (): Promise<void> => {
  await prisma.employee.deleteMany({ where: { lastNameFather: MARCA } });
  await prisma.branch.deleteMany({ where: { code: { startsWith: PREFIJO } } });
  await prisma.position.deleteMany({
    where: { name: { startsWith: 'E2E USO' } },
  });
};

/** Un colaborador asignado a la sede o al puesto, en el estado pedido. */
const colaborador = async (
  estado: Estado,
  asignacion: { branchId?: string; positionId?: string },
): Promise<void> => {
  secuencia += 1;
  await prisma.employee.create({
    data: {
      documentNumber: String(63000000 + secuencia),
      firstNames: 'ANA',
      lastNameFather: MARCA,
      lastNameMother: estado.toUpperCase(),
      corporateEmail: `uso.${secuencia}@e2e-uso.test`,
      hireDate: new Date('2026-01-05T00:00:00.000Z'),
      ...(estado === 'cesado' && {
        status: 'CESADO',
        terminationDate: new Date('2026-06-30T00:00:00.000Z'),
      }),
      ...(estado === 'anulado' && { deletedAt: new Date() }),
      ...asignacion,
    },
  });
};

describe('TASK-09: sedes y puestos con colaboradores asignados', () => {
  let app: Express;
  let userId: string;
  let token: string;

  const anular = (recurso: 'branches' | 'positions', id: string) =>
    request(app)
      .delete(`/api/organization/${recurso}/${id}`)
      .set({ Authorization: `Bearer ${token}` });

  const nuevaSede = async (): Promise<string> => {
    const id = randomUUID();
    secuencia += 1;
    await prisma.branch.create({
      data: { id, code: `${PREFIJO}-${secuencia}`, name: `SEDE USO ${id}` },
    });
    return id;
  };

  const nuevoPuesto = async (): Promise<string> => {
    const id = randomUUID();
    secuencia += 1;
    await prisma.position.create({
      data: { id, code: `E2E_USO_${secuencia}`, name: `E2E USO PUESTO ${id}` },
    });
    return id;
  };

  beforeAll(async () => {
    app = buildApp();
    await borrarDatos();
    userId = await crearUsuarioConRol(EMAIL, 'HR_ADMIN');
    token = await loginToken(app, EMAIL);
  });

  afterAll(async () => {
    await borrarDatos();
    await prisma.auditLog.deleteMany({ where: { actorUserId: userId } });
    await borrarUsuarios([userId]);
    await prisma.$disconnect();
  });

  describe('sedes', () => {
    it.each(['vigente', 'cesado'] as const)(
      'con un colaborador %s: 409 y la sede no se anula',
      async (estado) => {
        const sede = await nuevaSede();
        await colaborador(estado, { branchId: sede });

        const res = await anular('branches', sede).expect(409);

        expect(res.body.message).toBe(
          'La sede tiene contratos o colaboradores asociados: no se puede anular',
        );
        const fila = await prisma.branch.findUniqueOrThrow({
          where: { id: sede },
        });
        expect(fila.deletedAt).toBeNull();
      },
    );

    it('con un colaborador anulado: 200, no cuenta', async () => {
      const sede = await nuevaSede();
      await colaborador('anulado', { branchId: sede });

      await anular('branches', sede).expect(200);

      const fila = await prisma.branch.findUniqueOrThrow({
        where: { id: sede },
      });
      expect(fila.deletedAt).not.toBeNull();
    });
  });

  describe('puestos', () => {
    it.each(['vigente', 'cesado'] as const)(
      'con un colaborador %s: 409 y el puesto no se anula',
      async (estado) => {
        const puesto = await nuevoPuesto();
        await colaborador(estado, { positionId: puesto });

        const res = await anular('positions', puesto).expect(409);

        expect(res.body.message).toBe(
          'El puesto tiene contratos o colaboradores asociados: no se puede anular',
        );
        const fila = await prisma.position.findUniqueOrThrow({
          where: { id: puesto },
        });
        expect(fila.deletedAt).toBeNull();
      },
    );

    it('con un colaborador anulado: 200, no cuenta', async () => {
      const puesto = await nuevoPuesto();
      await colaborador('anulado', { positionId: puesto });

      await anular('positions', puesto).expect(200);

      const fila = await prisma.position.findUniqueOrThrow({
        where: { id: puesto },
      });
      expect(fila.deletedAt).not.toBeNull();
    });
  });
});
