import type { Express } from 'express';
import type { Response } from 'supertest';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/platform/database/prisma';
import {
  borrarUsuarios,
  crearUsuarioConRol,
  loginToken,
} from '../helpers/auth';

/**
 * US-034, PR 2: anular divisiones (D7) y no anular a un colaborador que es
 * jefe de una división vigente (D9).
 *
 * Los colaboradores, puestos y contratos se crean con Prisma. Su marca es el
 * apellido paterno (colaboradores) o el prefijo RUN (divisiones y puestos), y
 * se borran al terminar para que employees.e2e encuentre la tabla limpia.
 */
const ROLES = ['HR_ADMIN', 'HR_ANALYST', 'MANAGER', 'EMPLOYEE'] as const;
type Rol = (typeof ROLES)[number];
const emailDe = (rol: Rol) => `e2e-div-uso-${rol.toLowerCase()}@test.local`;

const RUN = `U2E${Date.now().toString(36).slice(-5).toUpperCase()}`;
let seq = 0;
const nuevoCodigo = () => `${RUN}-${String(++seq).padStart(2, '0')}`;

const MARCA = 'E2E-DIV-USO';
const URL = '/api/organization/divisions';
const NO_EXISTE = '00000000-0000-4000-8000-000000000000';
const EN_USO =
  'La división tiene contratos, colaboradores o puestos asociados: no se puede anular';

let dni = 0;
type Colaborador = {
  divisionId?: string | null;
  status?: 'ACTIVO' | 'CESADO';
  anulado?: boolean;
};
/** Crea un colaborador con Prisma y devuelve su id. DNIs 650000xx. */
const colaborador = async ({
  divisionId = null,
  status = 'ACTIVO',
  anulado = false,
}: Colaborador = {}): Promise<string> => {
  dni += 1;
  const row = await prisma.employee.create({
    data: {
      documentType: 'DNI',
      documentNumber: String(65000000 + dni),
      firstNames: `PERSONA ${dni}`,
      lastNameFather: MARCA,
      lastNameMother: 'ROJAS',
      corporateEmail: `div.uso.${dni}@e2e-divisiones.test`,
      hireDate: new Date('2026-01-05'),
      status,
      terminationDate: status === 'CESADO' ? new Date('2026-11-30') : null,
      divisionId,
      deletedAt: anulado ? new Date() : null,
    },
  });
  return row.id;
};

/** Crea un puesto con Prisma, dentro de una división. */
const puesto = async (divisionId: string, anulado = false) => {
  seq += 1;
  return prisma.position.create({
    data: {
      code: `${RUN}P${seq}`.slice(0, 20),
      name: `${RUN} PUESTO ${seq}`,
      divisionId,
      deletedAt: anulado ? new Date() : null,
    },
  });
};

describe('US-034: anular divisiones y jefes (PR 2)', () => {
  let app: Express;
  const userIds = {} as Record<Rol, string>;
  const tokens = {} as Record<Rol, string>;
  const contratos: string[] = [];

  const auth = (rol: Rol) => ({ Authorization: `Bearer ${tokens[rol]}` });
  const crear = async (body: object = {}) => {
    const res = await request(app)
      .post(URL)
      .set(auth('HR_ADMIN'))
      .send({ code: nuevoCodigo(), name: 'División e2e', ...body })
      .expect(201);
    return res.body.data as { id: string; code: string; name: string };
  };
  const anular = (id: string, rol: Rol = 'HR_ADMIN') =>
    request(app).delete(`${URL}/${id}`).set(auth(rol));
  const anularColaborador = (id: string) =>
    request(app).delete(`/api/employees/${id}`).set(auth('HR_ADMIN'));
  const auditoriaDe = (res: Response) =>
    prisma.auditLog.findMany({
      where: { correlationId: res.headers['x-request-id'] as string },
    });
  const filaDe = (id: string) =>
    prisma.division.findUniqueOrThrow({ where: { id } });

  beforeAll(async () => {
    app = buildApp();
    for (const rol of ROLES) {
      userIds[rol] = await crearUsuarioConRol(emailDe(rol), rol);
      tokens[rol] = await loginToken(app, emailDe(rol));
    }
  });

  afterAll(async () => {
    // Orden por ON DELETE RESTRICT: contratos → jefes → colaboradores →
    // puestos → divisiones.
    await prisma.contract.deleteMany({ where: { id: { in: contratos } } });
    await prisma.division.updateMany({
      where: { code: { startsWith: RUN } },
      data: { managerEmployeeId: null },
    });
    await prisma.employee.deleteMany({ where: { lastNameFather: MARCA } });
    await prisma.position.deleteMany({ where: { name: { startsWith: RUN } } });
    await prisma.division.deleteMany({ where: { code: { startsWith: RUN } } });
    const ids = Object.values(userIds);
    await prisma.auditLog.deleteMany({ where: { actorUserId: { in: ids } } });
    await borrarUsuarios(ids);
    await prisma.$disconnect();
  });

  describe('DELETE /api/organization/divisions/:id', () => {
    it('sin token 401; sin organizacion:anular 403, y no anula', async () => {
      const division = await crear();
      await request(app).delete(`${URL}/${division.id}`).expect(401);
      for (const rol of ['HR_ANALYST', 'MANAGER', 'EMPLOYEE'] as const) {
        await anular(division.id, rol).expect(403);
      }
      expect((await filaDe(division.id)).deletedAt).toBeNull();
    });

    it('200: anula, audita el DELETE y la división desaparece de la API', async () => {
      const division = await crear();

      const res = await anular(division.id).expect(200);

      expect(res.body).toMatchObject({
        success: true,
        message: 'División anulada',
      });
      expect((await filaDe(division.id)).deletedAt).not.toBeNull();
      const filas = await auditoriaDe(res);
      expect(filas).toHaveLength(1);
      expect(filas[0]).toMatchObject({
        actorUserId: userIds.HR_ADMIN,
        action: 'DELETE',
        entityType: 'divisions',
        entityId: division.id,
        oldValues: { deletedAt: null },
        newValues: { deletedAt: expect.any(String) },
      });

      await request(app)
        .get(`${URL}/${division.id}`)
        .set(auth('HR_ADMIN'))
        .expect(404);
      const listado = await request(app)
        .get(URL)
        .query({ search: division.code })
        .set(auth('HR_ADMIN'))
        .expect(200);
      expect(listado.body.pagination.total).toBe(0);
      // D2: el código sigue ocupado.
      const reuso = await request(app)
        .post(URL)
        .set(auth('HR_ADMIN'))
        .send({ code: division.code, name: 'Otra' })
        .expect(409);
      expect(reuso.body.message).toContain('anulada');
      // Ya anulada: 404.
      await anular(division.id).expect(404);
    });

    it('404 si no existe; 422 si el id no es un UUID', async () => {
      await anular(NO_EXISTE).expect(404);
      await anular('abc').expect(422);
    });

    it('409 si algún contrato la usa, y no anula ni audita', async () => {
      const division = await crear();
      const [tipo, unPuesto, sede] = await Promise.all([
        prisma.contractType.findFirstOrThrow(),
        prisma.position.findFirstOrThrow({ where: { deletedAt: null } }),
        prisma.branch.findFirstOrThrow({ where: { deletedAt: null } }),
      ]);
      const empleado = await colaborador();
      const contrato = await prisma.contract.create({
        data: {
          employeeId: empleado,
          contractTypeId: tipo.id,
          positionId: unPuesto.id,
          branchId: sede.id,
          divisionId: division.id,
          startDate: new Date('2026-12-01'),
          salary: 1500,
          weeklyHours: 48,
          workingCondition: 'Tiempo completo',
        },
      });
      contratos.push(contrato.id);

      const res = await anular(division.id).expect(409);

      expect(res.body.message).toBe(EN_USO);
      expect((await filaDe(division.id)).deletedAt).toBeNull();
      expect(await auditoriaDe(res)).toHaveLength(0);
    });

    it.each([
      ['un colaborador vigente', 'ACTIVO'],
      ['un colaborador cesado', 'CESADO'],
    ] as const)('409 si la tiene asignada %s', async (_caso, status) => {
      const division = await crear();
      await colaborador({ divisionId: division.id, status });

      const res = await anular(division.id).expect(409);
      expect(res.body.message).toBe(EN_USO);
    });

    it('200 si solo la tiene asignada un colaborador anulado', async () => {
      const division = await crear();
      await colaborador({ divisionId: division.id, anulado: true });
      await anular(division.id).expect(200);
    });

    it('409 si un puesto pertenece a ella; 200 si ese puesto está anulado', async () => {
      const conPuesto = await crear();
      await puesto(conPuesto.id);
      const res = await anular(conPuesto.id).expect(409);
      expect(res.body.message).toBe(EN_USO);

      const conPuestoAnulado = await crear();
      await puesto(conPuestoAnulado.id, true);
      await anular(conPuestoAnulado.id).expect(200);
    });

    it('una división con jefe y sin uso se puede anular', async () => {
      const jefe = await colaborador();
      const division = await crear({ managerEmployeeId: jefe });
      await anular(division.id).expect(200);
    });
  });

  describe('DELETE /api/employees/:id de un jefe (D9)', () => {
    it('409 si dirige una división vigente; 200 después de quitarle la jefatura', async () => {
      const jefe = await colaborador();
      const division = await crear({ name: 'Valet', managerEmployeeId: jefe });

      const res = await anularColaborador(jefe).expect(409);
      expect(res.body.message).toBe(
        'El colaborador es jefe de la división Valet: asigna otro jefe antes de anularlo',
      );
      const fila = await prisma.employee.findUniqueOrThrow({
        where: { id: jefe },
      });
      expect(fila.deletedAt).toBeNull();
      expect(await auditoriaDe(res)).toHaveLength(0);

      await request(app)
        .patch(`${URL}/${division.id}`)
        .set(auth('HR_ADMIN'))
        .send({ managerEmployeeId: null })
        .expect(200);
      await anularColaborador(jefe).expect(200);
    });

    it('nombra todas las divisiones vigentes que dirige, ordenadas por código', async () => {
      const jefe = await colaborador();
      await crear({ name: 'Segunda', managerEmployeeId: jefe });
      await crear({ name: 'Primera', managerEmployeeId: jefe });
      // Las divisiones se crean con códigos crecientes: Segunda va primero.
      const res = await anularColaborador(jefe).expect(409);
      expect(res.body.message).toBe(
        'El colaborador es jefe de las divisiones Segunda, Primera: asigna otro jefe antes de anularlo',
      );
    });

    it('si la división que dirige está anulada, sí se lo puede anular', async () => {
      const jefe = await colaborador();
      const division = await crear({ managerEmployeeId: jefe });
      await anular(division.id).expect(200);

      await anularColaborador(jefe).expect(200);
    });
  });
});
