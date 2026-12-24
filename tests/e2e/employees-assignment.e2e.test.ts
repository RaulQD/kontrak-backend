import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { Response } from 'supertest';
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
 * TASK-09: asignación vigente del colaborador (sede, puesto y división).
 *
 * Marca de las filas de este archivo: el apellido paterno. Se borran al
 * empezar y al terminar, para que employees.e2e encuentre la tabla sin
 * colaboradores ajenos a su fixture. Las sedes, puestos y divisiones se crean
 * con Prisma, con el prefijo E2E-ASG, porque `is_active` no se edita por la
 * API hasta US-038 y las divisiones no tienen API hasta US-034.
 */
const MARCA = 'E2E-ASIGNACION';
const PREFIJO = 'E2E-ASG';
const EMAIL = 'e2e-employees-assignment@test.local';
// DNIs 620000xx: no chocan con los de otros archivos e2e ni contienen "4050".
let secuencia = 0;
const cuerpo = (cambios: Record<string, unknown> = {}) => {
  secuencia += 1;
  return {
    documentType: 'DNI',
    documentNumber: String(62000000 + secuencia),
    firstNames: 'ANA LUCIA',
    lastNameFather: MARCA,
    lastNameMother: 'TORRES',
    hireDate: '2026-08-17',
    corporateEmail: `ana.${secuencia}@e2e-asignacion.test`,
    ...cambios,
  };
};

const ids = {
  sede: randomUUID(),
  otraSede: randomUUID(),
  sedeInactiva: randomUUID(),
  sedeAnulada: randomUUID(),
  sedeD3: randomUUID(),
  puesto: randomUUID(),
  otroPuesto: randomUUID(),
  puestoInactivo: randomUUID(),
  division: randomUUID(),
  divisionInactiva: randomUUID(),
};

const NOMBRES = {
  sede: 'SEDE E2E ASIGNACION',
  otraSede: 'OTRA SEDE E2E ASIGNACION',
  sedeD3: 'SEDE E2E ASIGNACION D3',
  puesto: 'E2E ASG PUESTO A',
  otroPuesto: 'E2E ASG PUESTO B',
  division: 'DIVISION E2E ASIGNACION',
};

const borrarDatos = async (): Promise<void> => {
  // Orden por ON DELETE RESTRICT: primero los colaboradores.
  await prisma.employee.deleteMany({ where: { lastNameFather: MARCA } });
  await prisma.branch.deleteMany({
    where: { code: { startsWith: PREFIJO } },
  });
  await prisma.position.deleteMany({
    where: { name: { startsWith: PREFIJO.replace('-', ' ') } },
  });
  await prisma.division.deleteMany({
    where: { code: { startsWith: PREFIJO } },
  });
};

describe('TASK-09: asignación de sede, puesto y división al colaborador', () => {
  let app: Express;
  let userId: string;
  let token: string;

  const auth = () => ({ Authorization: `Bearer ${token}` });
  const alta = (body: object) =>
    request(app).post('/api/employees').set(auth()).send(body);
  const editar = (id: string, body: object) =>
    request(app).patch(`/api/employees/${id}`).set(auth()).send(body);
  const leer = (id: string) =>
    request(app).get(`/api/employees/${id}`).set(auth());

  /** Cada respuesta trae X-Request-Id: es el correlationId de su auditoría. */
  const auditoriaDe = (res: Response) =>
    prisma.auditLog.findMany({
      where: { correlationId: res.headers['x-request-id'] as string },
    });

  beforeAll(async () => {
    app = buildApp();
    await borrarDatos();

    await prisma.branch.createMany({
      data: [
        { id: ids.sede, code: `${PREFIJO}-1`, name: NOMBRES.sede },
        { id: ids.otraSede, code: `${PREFIJO}-2`, name: NOMBRES.otraSede },
        {
          id: ids.sedeInactiva,
          code: `${PREFIJO}-3`,
          name: 'SEDE INACTIVA',
          isActive: false,
        },
        {
          id: ids.sedeAnulada,
          code: `${PREFIJO}-4`,
          name: 'SEDE ANULADA',
          deletedAt: new Date(),
        },
        { id: ids.sedeD3, code: `${PREFIJO}-5`, name: NOMBRES.sedeD3 },
      ],
    });
    await prisma.position.createMany({
      data: [
        { id: ids.puesto, code: 'E2E_ASG_A', name: NOMBRES.puesto },
        { id: ids.otroPuesto, code: 'E2E_ASG_B', name: NOMBRES.otroPuesto },
        {
          id: ids.puestoInactivo,
          code: 'E2E_ASG_C',
          name: 'E2E ASG PUESTO INACTIVO',
          isActive: false,
        },
      ],
    });
    await prisma.division.createMany({
      data: [
        { id: ids.division, code: `${PREFIJO}-1`, name: NOMBRES.division },
        {
          id: ids.divisionInactiva,
          code: `${PREFIJO}-2`,
          name: 'DIVISION INACTIVA',
          isActive: false,
        },
      ],
    });

    userId = await crearUsuarioConRol(EMAIL, 'HR_ADMIN');
    token = await loginToken(app, EMAIL);
  });

  afterAll(async () => {
    await borrarDatos();
    await prisma.auditLog.deleteMany({ where: { actorUserId: userId } });
    await borrarUsuarios([userId]);
    await prisma.$disconnect();
  });

  describe('alta', () => {
    it('con sede, puesto y división: 201 y la asignación con id y nombre', async () => {
      const res = await alta(
        cuerpo({
          branchId: ids.sede,
          positionId: ids.puesto,
          divisionId: ids.division,
        }),
      ).expect(201);

      expect(res.body.data).toMatchObject({
        branch: { id: ids.sede, name: NOMBRES.sede },
        position: { id: ids.puesto, name: NOMBRES.puesto },
        division: { id: ids.division, name: NOMBRES.division },
      });
      expect(res.body.data).not.toHaveProperty('branchId');
    });

    it('el detalle y el listado devuelven la misma asignación', async () => {
      const creado = await alta(
        cuerpo({ branchId: ids.sede, positionId: ids.puesto }),
      ).expect(201);
      const id = creado.body.data.id as string;

      const detalle = await leer(id).expect(200);
      expect(detalle.body.data).toMatchObject({
        branch: { id: ids.sede, name: NOMBRES.sede },
        position: { id: ids.puesto, name: NOMBRES.puesto },
        division: null,
      });

      const listado = await request(app)
        .get(`/api/employees?search=${MARCA}&limit=100`)
        .set(auth())
        .expect(200);
      const fila = (
        listado.body.data as { id: string; branch: unknown }[]
      ).find((item) => item.id === id);
      expect(fila?.branch).toEqual({ id: ids.sede, name: NOMBRES.sede });
    });

    it('sin asignación: 201 y las tres en null', async () => {
      const res = await alta(cuerpo()).expect(201);

      expect(res.body.data).toMatchObject({
        branch: null,
        position: null,
        division: null,
      });
    });

    it('un UUID en mayúsculas se acepta y se guarda en minúsculas', async () => {
      const res = await alta(
        cuerpo({ branchId: ids.sede.toUpperCase() }),
      ).expect(201);

      expect(res.body.data.branch).toEqual({
        id: ids.sede,
        name: NOMBRES.sede,
      });
    });

    it('una sede inexistente: 422 y no crea ni audita nada', async () => {
      const inexistente = randomUUID();
      const body = cuerpo({ branchId: inexistente });

      const res = await alta(body).expect(422);

      expect(res.body).toMatchObject({
        success: false,
        code: 'VALIDATION_ERROR',
        message: `La sede ${inexistente} no existe`,
      });
      expect(
        await prisma.employee.count({
          where: { documentNumber: body.documentNumber },
        }),
      ).toBe(0);
      expect(await auditoriaDe(res)).toHaveLength(0);
    });

    it('una sede anulada se trata como inexistente: 422', async () => {
      const res = await alta(cuerpo({ branchId: ids.sedeAnulada })).expect(422);

      expect(res.body.message).toBe(`La sede ${ids.sedeAnulada} no existe`);
    });

    it('un puesto inactivo: 422', async () => {
      const res = await alta(cuerpo({ positionId: ids.puestoInactivo })).expect(
        422,
      );

      expect(res.body.message).toBe(
        `El puesto ${ids.puestoInactivo} está inactivo`,
      );
    });

    it('una división inactiva: 422', async () => {
      const res = await alta(
        cuerpo({ divisionId: ids.divisionInactiva }),
      ).expect(422);

      expect(res.body.message).toBe(
        `La división ${ids.divisionInactiva} está inactiva`,
      );
    });

    it('un id que no es UUID lo rechaza el schema: 422 con el campo', async () => {
      const res = await alta(cuerpo({ branchId: 'abc' })).expect(422);

      expect(res.body.errors).toContainEqual({
        field: 'branchId',
        message: 'Debe ser un UUID',
      });
    });
  });

  describe('edición', () => {
    it('cambiar el puesto: 200, cambia solo ese campo y la auditoría guarda el antes y el después', async () => {
      const creado = await alta(
        cuerpo({ branchId: ids.sede, positionId: ids.puesto }),
      ).expect(201);
      const id = creado.body.data.id as string;

      const res = await editar(id, { positionId: ids.otroPuesto }).expect(200);

      expect(res.body.data).toMatchObject({
        branch: { id: ids.sede, name: NOMBRES.sede },
        position: { id: ids.otroPuesto, name: NOMBRES.otroPuesto },
      });
      const [auditoria] = await auditoriaDe(res);
      expect(auditoria).toMatchObject({
        action: 'UPDATE',
        entityType: 'employees',
        entityId: id,
        oldValues: { positionId: ids.puesto },
        newValues: { positionId: ids.otroPuesto },
      });
    });

    it('null quita la asignación', async () => {
      const creado = await alta(
        cuerpo({ branchId: ids.sede, divisionId: ids.division }),
      ).expect(201);
      const id = creado.body.data.id as string;

      const res = await editar(id, { branchId: null }).expect(200);

      expect(res.body.data).toMatchObject({
        branch: null,
        division: { id: ids.division, name: NOMBRES.division },
      });
      const fila = await prisma.employee.findUniqueOrThrow({ where: { id } });
      expect(fila.branchId).toBeNull();
    });

    it('cambiar a una sede inactiva: 422 y no cambia nada', async () => {
      const creado = await alta(cuerpo({ branchId: ids.sede })).expect(201);
      const id = creado.body.data.id as string;

      const res = await editar(id, { branchId: ids.sedeInactiva }).expect(422);

      expect(res.body.message).toBe(
        `La sede ${ids.sedeInactiva} está inactiva`,
      );
      const fila = await prisma.employee.findUniqueOrThrow({ where: { id } });
      expect(fila.branchId).toBe(ids.sede);
      expect(await auditoriaDe(res)).toHaveLength(0);
    });

    it('conserva una sede que se desactivó después: un PATCH de otro campo responde 200 (D3)', async () => {
      const creado = await alta(cuerpo({ branchId: ids.sedeD3 })).expect(201);
      const id = creado.body.data.id as string;
      await prisma.branch.update({
        where: { id: ids.sedeD3 },
        data: { isActive: false },
      });

      const res = await editar(id, { phone: '987654321' }).expect(200);

      expect(res.body.data).toMatchObject({
        phone: '987654321',
        branch: { id: ids.sedeD3, name: NOMBRES.sedeD3 },
      });
    });

    it('el mismo id en mayúsculas no cuenta como cambio: no audita', async () => {
      const creado = await alta(cuerpo({ branchId: ids.otraSede })).expect(201);
      const id = creado.body.data.id as string;

      const res = await editar(id, {
        branchId: ids.otraSede.toUpperCase(),
      }).expect(200);

      expect(res.body.data.branch).toEqual({
        id: ids.otraSede,
        name: NOMBRES.otraSede,
      });
      expect(await auditoriaDe(res)).toHaveLength(0);
    });
  });
});
