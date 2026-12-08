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

const ROLES = ['HR_ADMIN', 'HR_ANALYST', 'MANAGER', 'EMPLOYEE'] as const;
type Rol = (typeof ROLES)[number];
const emailDe = (rol: Rol) => `e2e-branches-${rol.toLowerCase()}@test.local`;

// Códigos únicos por corrida: el código no se reutiliza ni tras anular (D1).
const RUN = `E2E${Date.now().toString(36).slice(-5).toUpperCase()}`;
let seq = 0;
const nuevoCodigo = () => `${RUN}-${String(++seq).padStart(2, '0')}`;

const URL = '/api/organization/branches';
const NO_EXISTE = '00000000-0000-4000-8000-000000000000';

describe('US-033: /api/organization/branches', () => {
  let app: Express;
  const userIds = {} as Record<Rol, string>;
  const tokens = {} as Record<Rol, string>;
  const limpiar: { employeeId?: string; contractId?: string } = {};

  const auth = (rol: Rol) => ({ Authorization: `Bearer ${tokens[rol]}` });
  const listar = (query: object = {}, rol: Rol = 'HR_ADMIN') =>
    request(app).get(URL).query(query).set(auth(rol));
  const leer = (id: string, rol: Rol = 'HR_ADMIN') =>
    request(app).get(`${URL}/${id}`).set(auth(rol));
  const crear = (body: object, rol: Rol = 'HR_ADMIN') =>
    request(app).post(URL).set(auth(rol)).send(body);
  const editar = (id: string, body: object, rol: Rol = 'HR_ADMIN') =>
    request(app).patch(`${URL}/${id}`).set(auth(rol)).send(body);
  const anular = (id: string, rol: Rol = 'HR_ADMIN') =>
    request(app).delete(`${URL}/${id}`).set(auth(rol));
  const auditoriaDe = (res: Response) =>
    prisma.auditLog.findMany({
      where: { correlationId: res.headers['x-request-id'] as string },
    });
  /** Crea una sede por la API y devuelve su id y código. */
  const sede = async (body: object = {}) => {
    const res = await crear({
      code: nuevoCodigo(),
      name: 'Sede e2e',
      ...body,
    }).expect(201);
    return res.body.data as { id: string; code: string; updatedAt: string };
  };

  beforeAll(async () => {
    app = buildApp();
    for (const rol of ROLES) {
      userIds[rol] = await crearUsuarioConRol(emailDe(rol), rol);
      tokens[rol] = await loginToken(app, emailDe(rol));
    }
  });

  afterAll(async () => {
    if (limpiar.contractId) {
      await prisma.contract.delete({ where: { id: limpiar.contractId } });
    }
    if (limpiar.employeeId) {
      await prisma.employee.delete({ where: { id: limpiar.employeeId } });
    }
    await prisma.branch.deleteMany({ where: { code: { startsWith: RUN } } });
    const ids = Object.values(userIds);
    await prisma.auditLog.deleteMany({ where: { actorUserId: { in: ids } } });
    await borrarUsuarios(ids);
    await prisma.$disconnect();
  });

  describe('matriz de permisos', () => {
    let fija: { id: string; code: string };
    beforeAll(async () => {
      fija = await sede();
    });

    it.each(['HR_ADMIN', 'HR_ANALYST', 'MANAGER'] as const)(
      'GET con organizacion:leer (%s) responde 200',
      async (rol) => {
        await listar({}, rol).expect(200);
        await leer(fija.id, rol).expect(200);
      },
    );

    it('GET sin organizacion:leer (EMPLOYEE) responde 403', async () => {
      await listar({}, 'EMPLOYEE').expect(403);
      await leer(fija.id, 'EMPLOYEE').expect(403);
    });

    it('sin token responde 401 en las cinco rutas', async () => {
      await request(app).get(URL).expect(401);
      await request(app).get(`${URL}/${fija.id}`).expect(401);
      await request(app).post(URL).send({}).expect(401);
      await request(app).patch(`${URL}/${fija.id}`).send({}).expect(401);
      await request(app).delete(`${URL}/${fija.id}`).expect(401);
    });

    it.each(['HR_ANALYST', 'MANAGER', 'EMPLOYEE'] as const)(
      'sin organizacion:editar (%s): POST, PATCH y DELETE responden 403 y no escriben',
      async (rol) => {
        const code = nuevoCodigo();
        await crear({ code, name: 'No debe crearse' }, rol).expect(403);
        await editar(fija.id, { name: 'No debe cambiar' }, rol).expect(403);
        await anular(fija.id, rol).expect(403);

        expect(await prisma.branch.findUnique({ where: { code } })).toBeNull();
        const fila = await prisma.branch.findUniqueOrThrow({
          where: { id: fija.id },
        });
        expect(fila).toMatchObject({ name: 'Sede e2e', deletedAt: null });
      },
    );
  });

  describe('alta (POST)', () => {
    it('201 con lo mínimo: normaliza el código, tipo PLAYA por defecto y audita', async () => {
      const code = nuevoCodigo();
      const res = await crear({
        code: ` ${code.toLowerCase()} `,
        name: '  Playa e2e  ',
      }).expect(201);

      expect(res.body.message).toBe('Se registró la sede');
      expect(res.body.data).toMatchObject({
        code,
        name: 'Playa e2e',
        kind: 'PLAYA',
        address: null,
        ubigeoId: null,
        sunatEstablishmentCode: null,
      });
      const filas = await auditoriaDe(res);
      expect(filas).toHaveLength(1);
      expect(filas[0]).toMatchObject({
        actorUserId: userIds.HR_ADMIN,
        action: 'CREATE',
        entityType: 'branches',
        entityId: res.body.data.id,
        oldValues: null,
        newValues: { code, name: 'Playa e2e', kind: 'PLAYA' },
      });

      const detalle = await leer(res.body.data.id).expect(200);
      expect(detalle.body.data).toEqual(res.body.data);
    });

    it('201 completa: ubigeo del catálogo, código SUNAT y tipo OFICINA', async () => {
      const res = await crear({
        code: nuevoCodigo(),
        name: 'Oficina e2e',
        address: 'Av. Prueba 123',
        ubigeoId: '150101',
        kind: 'OFICINA',
        sunatEstablishmentCode: '0002',
      }).expect(201);
      expect(res.body.data).toMatchObject({
        address: 'Av. Prueba 123',
        ubigeoId: '150101',
        kind: 'OFICINA',
        sunatEstablishmentCode: '0002',
      });
    });

    it('409 si el código ya existe, aunque llegue en minúsculas, y no audita', async () => {
      const existente = await sede();
      const res = await crear({
        code: existente.code.toLowerCase(),
        name: 'Duplicada',
      }).expect(409);
      expect(res.body.message).toBe(
        `Ya existe una sede con el código ${existente.code}`,
      );
      expect(await auditoriaDe(res)).toHaveLength(0);
    });

    it('422 si el ubigeo no existe en el catálogo, y no crea nada', async () => {
      const code = nuevoCodigo();
      const res = await crear({
        code,
        name: 'Sin ubigeo',
        ubigeoId: '999999',
      }).expect(422);
      expect(res.body.message).toBe('El ubigeo 999999 no existe');
      expect(await prisma.branch.findUnique({ where: { code } })).toBeNull();
    });

    it.each([
      ['código con espacios', { code: 'LIMA 01' }, 'code'],
      ['código con guion bajo', { code: 'LIMA_01' }, 'code'],
      ['código de 21 caracteres', { code: 'A'.repeat(21) }, 'code'],
      ['nombre vacío', { name: '   ' }, 'name'],
      ['tipo que no existe', { kind: 'ALMACEN' }, 'kind'],
      [
        'código SUNAT de 3 dígitos',
        { sunatEstablishmentCode: '123' },
        'sunatEstablishmentCode',
      ],
      ['ubigeo de 5 dígitos', { ubigeoId: '15010' }, 'ubigeoId'],
      ['dirección vacía', { address: '  ' }, 'address'],
    ])('422 · %s', async (_caso, over, field) => {
      const res = await crear({
        code: nuevoCodigo(),
        name: 'Sede e2e',
        ...over,
      }).expect(422);
      expect(res.body.errors).toContainEqual(
        expect.objectContaining({ field }),
      );
    });

    it('422 · cuerpo vacío: pide código y nombre', async () => {
      const res = await crear({}).expect(422);
      const fields = res.body.errors.map((e: { field: string }) => e.field);
      expect(fields).toEqual(expect.arrayContaining(['code', 'name']));
    });

    it('422 · un campo que no existe (también isActive, que es de US-038)', async () => {
      const res = await crear({
        code: nuevoCodigo(),
        name: 'Sede e2e',
        isActive: false,
      }).expect(422);
      expect(res.body.errors[0].message).toContain('"isActive"');
    });
  });

  describe('listado (GET)', () => {
    const PREFIJO = `${RUN}-L`;
    beforeAll(async () => {
      for (const [sufijo, kind] of [
        ['1', 'PLAYA'],
        ['2', 'OFICINA'],
        ['3', 'PLAYA'],
      ] as const) {
        await crear({
          code: `${PREFIJO}${sufijo}`,
          name: `Listado ${sufijo}`,
          kind,
        }).expect(201);
      }
    });

    it('paginado y ordenado por código', async () => {
      const primera = await listar({ search: PREFIJO, limit: 2 }).expect(200);
      expect(primera.body.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });
      expect(primera.body.data.map((s: { code: string }) => s.code)).toEqual([
        `${PREFIJO}1`,
        `${PREFIJO}2`,
      ]);
      const segunda = await listar({ search: PREFIJO, limit: 2, page: 2 });
      expect(segunda.body.data).toHaveLength(1);
    });

    it('filtra por tipo y busca por nombre sin importar mayúsculas', async () => {
      const oficinas = await listar({ search: PREFIJO, kind: 'OFICINA' });
      expect(oficinas.body.data).toHaveLength(1);
      expect(oficinas.body.data[0].code).toBe(`${PREFIJO}2`);

      const porNombre = await listar({ search: 'LISTADO 3' }).expect(200);
      expect(
        porNombre.body.data.map((s: { code: string }) => s.code),
      ).toContain(`${PREFIJO}3`);
    });

    it('los comodines de LIKE se buscan como texto', async () => {
      const res = await listar({ search: '%%' }).expect(200);
      expect(res.body.pagination.total).toBe(0);
    });

    it.each([
      ['limit mayor que 100', { limit: 101 }],
      ['búsqueda de 1 carácter', { search: 'a' }],
      ['tipo que no existe', { kind: 'ALMACEN' }],
      ['parámetro desconocido', { orden: 'code' }],
    ])('422 · %s', async (_caso, query) => {
      await listar(query).expect(422);
    });
  });

  describe('edición (PATCH)', () => {
    it('200: cambia solo lo enviado, null borra un opcional y audita solo eso', async () => {
      const original = await sede({ address: 'Av. Antigua 1' });

      const res = await editar(original.id, {
        name: 'Sede renombrada',
        address: null,
      }).expect(200);

      expect(res.body.data).toMatchObject({
        code: original.code,
        name: 'Sede renombrada',
        address: null,
      });
      const filas = await auditoriaDe(res);
      expect(filas).toHaveLength(1);
      expect(filas[0]).toMatchObject({
        action: 'UPDATE',
        entityType: 'branches',
        entityId: original.id,
        oldValues: { name: 'Sede e2e', address: 'Av. Antigua 1' },
        newValues: { name: 'Sede renombrada', address: null },
      });
    });

    it('200: los mismos datos (código en minúsculas, nombre con espacios) no escriben', async () => {
      const original = await sede();
      const res = await editar(original.id, {
        code: original.code.toLowerCase(),
        name: '  Sede e2e  ',
      }).expect(200);
      expect(res.body.data.updatedAt).toBe(original.updatedAt);
      expect(await auditoriaDe(res)).toHaveLength(0);
    });

    it('409 si el código nuevo es de otra sede', async () => {
      const [una, otra] = [await sede(), await sede()];
      const res = await editar(una.id, { code: otra.code }).expect(409);
      expect(res.body.message).toBe(
        `Ya existe una sede con el código ${otra.code}`,
      );
    });

    it('409 si el código nuevo es de una sede anulada (D1)', async () => {
      const [una, anulada] = [await sede(), await sede()];
      await anular(anulada.id).expect(200);
      const res = await editar(una.id, { code: anulada.code }).expect(409);
      expect(res.body.message).toBe(
        `El código ${anulada.code} pertenece a una sede anulada: usa otro código`,
      );
    });

    it('422 · cuerpo vacío', async () => {
      const original = await sede();
      const res = await editar(original.id, {}).expect(422);
      expect(res.body.errors).toContainEqual({
        field: 'body',
        message: 'Debe enviar al menos un campo',
      });
    });

    it('422 · null en un campo que no se puede borrar', async () => {
      const original = await sede();
      const res = await editar(original.id, { name: null }).expect(422);
      expect(res.body.errors).toContainEqual(
        expect.objectContaining({ field: 'name' }),
      );
    });

    it('404 si la sede no existe; 422 si el id no es un UUID', async () => {
      await editar(NO_EXISTE, { name: 'X' }).expect(404);
      await editar('no-es-un-uuid', { name: 'X' }).expect(422);
    });
  });

  describe('anulación (DELETE)', () => {
    it('409 si algún contrato usa la sede, y no la anula ni audita', async () => {
      const usada = await sede();
      const [tipo, puesto, division] = await Promise.all([
        prisma.contractType.findFirstOrThrow(),
        prisma.position.findFirstOrThrow(),
        prisma.division.findFirstOrThrow(),
      ]);
      const dni = String(10000000 + Math.floor(Math.random() * 80000000));
      const empleado = await prisma.employee.create({
        data: {
          documentNumber: dni,
          firstNames: 'Sede',
          lastNameFather: 'Con',
          lastNameMother: 'Contrato',
          corporateEmail: `e2e-branch-${dni}@test.local`,
          hireDate: new Date('2026-12-01'),
        },
      });
      limpiar.employeeId = empleado.id;
      const contrato = await prisma.contract.create({
        data: {
          employeeId: empleado.id,
          contractTypeId: tipo.id,
          positionId: puesto.id,
          branchId: usada.id,
          divisionId: division.id,
          startDate: new Date('2026-12-01'),
          salary: 1500,
          weeklyHours: 48,
          workingCondition: 'Tiempo completo',
        },
      });
      limpiar.contractId = contrato.id;

      const res = await anular(usada.id).expect(409);

      expect(res.body.message).toBe(
        'La sede tiene contratos o colaboradores asociados: no se puede anular',
      );
      const fila = await prisma.branch.findUniqueOrThrow({
        where: { id: usada.id },
      });
      expect(fila.deletedAt).toBeNull();
      expect(await auditoriaDe(res)).toHaveLength(0);
    });

    it('200: anula, audita el DELETE y la sede desaparece de la API', async () => {
      const original = await sede();

      const res = await anular(original.id).expect(200);

      expect(res.body.message).toBe('Sede anulada');
      const fila = await prisma.branch.findUniqueOrThrow({
        where: { id: original.id },
      });
      expect(fila.deletedAt).not.toBeNull();
      const filas = await auditoriaDe(res);
      expect(filas).toHaveLength(1);
      expect(filas[0]).toMatchObject({
        action: 'DELETE',
        entityType: 'branches',
        entityId: original.id,
        oldValues: { deletedAt: null },
        newValues: { deletedAt: fila.deletedAt?.toISOString() },
      });

      await leer(original.id).expect(404);
      const lista = await listar({ search: original.code }).expect(200);
      expect(lista.body.pagination.total).toBe(0);
      await editar(original.id, { name: 'X' }).expect(404);
      await anular(original.id).expect(404);
    });

    it('el código de una sede anulada no se puede volver a usar (D1)', async () => {
      const original = await sede();
      await anular(original.id).expect(200);
      const res = await crear({ code: original.code, name: 'Otra' }).expect(
        409,
      );
      expect(res.body.message).toMatch(/anulada/);
    });

    it('404 si la sede no existe; 422 si el id no es un UUID', async () => {
      await anular(NO_EXISTE).expect(404);
      await anular('no-es-un-uuid').expect(422);
    });
  });
});
