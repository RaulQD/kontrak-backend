import { randomUUID } from 'node:crypto';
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
 * US-034: divisiones con jefe (lectura, alta y edición).
 *
 * Los colaboradores se crean con Prisma: la API todavía no cesa (US-022) ni
 * cambia el estado (US-030). Su marca es el apellido paterno, y se borran al
 * terminar para que employees.e2e encuentre la tabla sin colaboradores ajenos.
 */
const ROLES = ['HR_ADMIN', 'HR_ANALYST', 'MANAGER', 'EMPLOYEE'] as const;
type Rol = (typeof ROLES)[number];
const emailDe = (rol: Rol) => `e2e-divisions-${rol.toLowerCase()}@test.local`;

// Códigos únicos por corrida: el código no se reutiliza ni tras anular (D2).
const RUN = `E2E${Date.now().toString(36).slice(-5).toUpperCase()}`;
let seq = 0;
const nuevoCodigo = () => `${RUN}-${String(++seq).padStart(2, '0')}`;

const MARCA = 'E2E-DIVISIONES';
const URL = '/api/organization/divisions';
const NO_EXISTE = '00000000-0000-4000-8000-000000000000';

type Estado = 'ACTIVO' | 'CESADO' | 'VACACIONES';
let dni = 0;
/** Crea un colaborador con Prisma y devuelve su id. DNIs 640000xx. */
const colaborador = async (
  firstNames: string,
  status: Estado = 'ACTIVO',
  anulado = false,
): Promise<string> => {
  dni += 1;
  const row = await prisma.employee.create({
    data: {
      documentType: 'DNI',
      documentNumber: String(64000000 + dni),
      firstNames,
      lastNameFather: MARCA,
      lastNameMother: 'TORRES',
      corporateEmail: `jefe.${dni}@e2e-divisiones.test`,
      hireDate: new Date('2026-01-05'),
      status,
      terminationDate: status === 'CESADO' ? new Date('2026-11-30') : null,
      deletedAt: anulado ? new Date() : null,
    },
  });
  return row.id;
};

type DivisionBody = {
  id: string;
  code: string;
  name: string;
  manager: { id: string; fullName: string } | null;
  createdAt: string;
  updatedAt: string;
};

describe('US-034: /api/organization/divisions', () => {
  let app: Express;
  const userIds = {} as Record<Rol, string>;
  const tokens = {} as Record<Rol, string>;
  const jefes = {} as Record<
    'carlos' | 'lucia' | 'cesado' | 'vacaciones' | 'anulado',
    string
  >;

  const auth = (rol: Rol) => ({ Authorization: `Bearer ${tokens[rol]}` });
  const listar = (query: object = {}, rol: Rol = 'HR_ADMIN') =>
    request(app).get(URL).query(query).set(auth(rol));
  const leer = (id: string, rol: Rol = 'HR_ADMIN') =>
    request(app).get(`${URL}/${id}`).set(auth(rol));
  const crear = (body: object, rol: Rol = 'HR_ADMIN') =>
    request(app).post(URL).set(auth(rol)).send(body);
  const editar = (id: string, body: object, rol: Rol = 'HR_ADMIN') =>
    request(app).patch(`${URL}/${id}`).set(auth(rol)).send(body);
  const auditoriaDe = (res: Response) =>
    prisma.auditLog.findMany({
      where: { correlationId: res.headers['x-request-id'] as string },
    });
  /** Crea una división por la API y la devuelve. */
  const division = async (body: object = {}): Promise<DivisionBody> => {
    const res = await crear({
      code: nuevoCodigo(),
      name: 'División e2e',
      ...body,
    }).expect(201);
    return res.body.data as DivisionBody;
  };
  /** Anula con Prisma: el DELETE llega en el PR 2. */
  const anularConPrisma = (id: string) =>
    prisma.division.update({ where: { id }, data: { deletedAt: new Date() } });

  beforeAll(async () => {
    app = buildApp();
    for (const rol of ROLES) {
      userIds[rol] = await crearUsuarioConRol(emailDe(rol), rol);
      tokens[rol] = await loginToken(app, emailDe(rol));
    }
    jefes.carlos = await colaborador('CARLOS ALBERTO');
    jefes.lucia = await colaborador('LUCIA');
    jefes.cesado = await colaborador('PEDRO', 'CESADO');
    jefes.vacaciones = await colaborador('ROSA', 'VACACIONES');
    jefes.anulado = await colaborador('MARIO', 'ACTIVO', true);
  });

  afterAll(async () => {
    // Orden por ON DELETE RESTRICT: las divisiones apuntan a sus jefes.
    await prisma.division.deleteMany({ where: { code: { startsWith: RUN } } });
    await prisma.employee.deleteMany({ where: { lastNameFather: MARCA } });
    const ids = Object.values(userIds);
    await prisma.auditLog.deleteMany({ where: { actorUserId: { in: ids } } });
    await borrarUsuarios(ids);
    await prisma.$disconnect();
  });

  describe('matriz de permisos', () => {
    let fija: DivisionBody;
    beforeAll(async () => {
      fija = await division();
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

    it('sin token responde 401 en las cuatro rutas', async () => {
      await request(app).get(URL).expect(401);
      await request(app).get(`${URL}/${fija.id}`).expect(401);
      await request(app).post(URL).send({}).expect(401);
      await request(app).patch(`${URL}/${fija.id}`).send({}).expect(401);
    });

    it.each(['HR_ANALYST', 'MANAGER', 'EMPLOYEE'] as const)(
      'sin organizacion:crear ni editar (%s): POST y PATCH responden 403 y no escriben',
      async (rol) => {
        const code = nuevoCodigo();
        await crear({ code, name: 'No debe crearse' }, rol).expect(403);
        await editar(fija.id, { name: 'No debe cambiar' }, rol).expect(403);

        expect(
          await prisma.division.findUnique({ where: { code } }),
        ).toBeNull();
        const fila = await prisma.division.findUniqueOrThrow({
          where: { id: fija.id },
        });
        expect(fila.name).toBe('División e2e');
      },
    );
  });

  describe('alta (POST)', () => {
    it('201 con jefe ACTIVO: normaliza, devuelve al jefe con su nombre y audita', async () => {
      const code = nuevoCodigo();
      const res = await crear({
        code: ` ${code.toLowerCase()} `,
        name: '  Valet e2e  ',
        managerEmployeeId: jefes.carlos.toUpperCase(),
      }).expect(201);

      expect(res.body.message).toBe('Se registró la división');
      expect(res.body.data).toEqual({
        id: expect.any(String),
        code,
        name: 'Valet e2e',
        manager: {
          id: jefes.carlos,
          fullName: `CARLOS ALBERTO ${MARCA} TORRES`,
        },
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
      const fila = await prisma.division.findUniqueOrThrow({
        where: { id: res.body.data.id },
      });
      expect(fila.managerEmployeeId).toBe(jefes.carlos);

      const filas = await auditoriaDe(res);
      expect(filas).toHaveLength(1);
      expect(filas[0]).toMatchObject({
        actorUserId: userIds.HR_ADMIN,
        action: 'CREATE',
        entityType: 'divisions',
        entityId: res.body.data.id,
        oldValues: null,
        newValues: { code, name: 'Valet e2e', managerEmployeeId: jefes.carlos },
      });

      const detalle = await leer(res.body.data.id).expect(200);
      expect(detalle.body.data).toEqual(res.body.data);
    });

    it('201 sin jefe, o con managerEmployeeId null: manager null', async () => {
      const sinCampo = await division();
      expect(sinCampo.manager).toBeNull();
      const conNull = await division({ managerEmployeeId: null });
      expect(conNull.manager).toBeNull();
    });

    it('una persona puede dirigir varias divisiones', async () => {
      const a = await division({ managerEmployeeId: jefes.lucia });
      const b = await division({ managerEmployeeId: jefes.lucia });
      expect(a.manager?.id).toBe(jefes.lucia);
      expect(b.manager?.id).toBe(jefes.lucia);
    });

    it('409 si el código ya existe, aunque llegue en minúsculas, y no audita', async () => {
      const existente = await division();
      const res = await crear({
        code: existente.code.toLowerCase(),
        name: 'Duplicada',
      }).expect(409);
      expect(res.body.message).toBe(
        `Ya existe una división con el código ${existente.code}`,
      );
      expect(await auditoriaDe(res)).toHaveLength(0);
    });

    it('409 si el código es de una división anulada (D2)', async () => {
      const anulada = await division();
      await anularConPrisma(anulada.id);
      const res = await crear({ code: anulada.code, name: 'Otra' }).expect(409);
      expect(res.body.message).toBe(
        `El código ${anulada.code} pertenece a una división anulada: usa otro código`,
      );
    });

    it.each([
      [
        'no existe',
        () => NO_EXISTE,
        (id: string) => `El colaborador ${id} no existe`,
      ],
      [
        'está anulado',
        () => jefes.anulado,
        (id: string) => `El colaborador ${id} no existe`,
      ],
      [
        'está CESADO',
        () => jefes.cesado,
        () => 'El jefe debe ser un colaborador ACTIVO',
      ],
      [
        'está de VACACIONES',
        () => jefes.vacaciones,
        () => 'El jefe debe ser un colaborador ACTIVO',
      ],
    ])('422 si el jefe %s (D4), y no crea nada', async (_caso, id, mensaje) => {
      const code = nuevoCodigo();
      const res = await crear({
        code,
        name: 'Sin jefe válido',
        managerEmployeeId: id(),
      }).expect(422);
      expect(res.body.message).toBe(mensaje(id()));
      expect(await prisma.division.findUnique({ where: { code } })).toBeNull();
      expect(await auditoriaDe(res)).toHaveLength(0);
    });

    it.each([
      ['código con espacios', { code: 'VALET 01' }, 'code'],
      ['código con guion bajo', { code: 'VALET_01' }, 'code'],
      ['código de 21 caracteres', { code: 'A'.repeat(21) }, 'code'],
      ['nombre vacío', { name: '   ' }, 'name'],
      ['nombre de 201 caracteres', { name: 'A'.repeat(201) }, 'name'],
      [
        'jefe que no es un UUID',
        { managerEmployeeId: 'carlos' },
        'managerEmployeeId',
      ],
    ])('422 · %s', async (_caso, over, field) => {
      const res = await crear({
        code: nuevoCodigo(),
        name: 'División e2e',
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
        name: 'División e2e',
        isActive: false,
      }).expect(422);
      expect(res.body.errors[0].message).toContain('"isActive"');
    });
  });

  describe('listado y detalle (GET)', () => {
    const PREFIJO = `${RUN}-L`;
    beforeAll(async () => {
      await crear({
        code: `${PREFIJO}2`,
        name: 'Listado dos',
        managerEmployeeId: jefes.carlos,
      }).expect(201);
      await crear({ code: `${PREFIJO}1`, name: 'Listado uno' }).expect(201);
      await crear({
        code: `${PREFIJO}3`,
        name: 'Listado tres',
        managerEmployeeId: jefes.carlos,
      }).expect(201);
    });

    it('paginado, ordenado por código y con el nombre del jefe', async () => {
      const primera = await listar({ search: PREFIJO, limit: 2 }).expect(200);
      expect(primera.body.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });
      expect(
        primera.body.data.map((d: DivisionBody) => [d.code, d.manager]),
      ).toEqual([
        [`${PREFIJO}1`, null],
        [
          `${PREFIJO}2`,
          { id: jefes.carlos, fullName: `CARLOS ALBERTO ${MARCA} TORRES` },
        ],
      ]);
      const segunda = await listar({ search: PREFIJO, limit: 2, page: 2 });
      expect(segunda.body.data).toHaveLength(1);
      expect(segunda.body.data[0].code).toBe(`${PREFIJO}3`);
    });

    it('busca por nombre sin importar mayúsculas', async () => {
      const res = await listar({ search: 'LISTADO TRES' }).expect(200);
      expect(res.body.data.map((d: DivisionBody) => d.code)).toContain(
        `${PREFIJO}3`,
      );
    });

    it('incluye la división del seed (ESTACIONAMIENTOS)', async () => {
      const res = await listar({ search: 'ESTACIONAMIENTOS' }).expect(200);
      expect(res.body.data.map((d: DivisionBody) => d.code)).toContain(
        'ESTACIONAMIENTOS',
      );
    });

    it('una división anulada no aparece en el listado y su detalle responde 404', async () => {
      const anulada = await division();
      await anularConPrisma(anulada.id);
      const res = await listar({ search: anulada.code }).expect(200);
      expect(res.body.pagination.total).toBe(0);
      await leer(anulada.id).expect(404);
    });

    it('los comodines de LIKE se buscan como texto', async () => {
      const res = await listar({ search: '%%' }).expect(200);
      expect(res.body.pagination.total).toBe(0);
    });

    it('404 si no existe; 422 si el id no es un UUID', async () => {
      await leer(NO_EXISTE).expect(404);
      await leer('abc').expect(422);
    });

    it.each([
      ['limit mayor que 100', { limit: 101 }],
      ['page con decimales', { page: 1.5 }],
      ['búsqueda de 1 carácter', { search: 'a' }],
      ['parámetro desconocido', { orden: 'code' }],
    ])('422 · %s', async (_caso, query) => {
      await listar(query).expect(422);
    });
  });

  describe('edición (PATCH)', () => {
    it('200: cambia solo lo enviado y audita solo eso', async () => {
      const actual = await division({ managerEmployeeId: jefes.carlos });
      const res = await editar(actual.id, { name: 'Valet Parking' }).expect(
        200,
      );

      expect(res.body.message).toBe('Se actualizó la división');
      expect(res.body.data).toMatchObject({
        code: actual.code,
        name: 'Valet Parking',
        manager: { id: jefes.carlos },
      });
      const filas = await auditoriaDe(res);
      expect(filas).toHaveLength(1);
      expect(filas[0]).toMatchObject({
        action: 'UPDATE',
        entityType: 'divisions',
        entityId: actual.id,
        oldValues: { name: 'División e2e' },
        newValues: { name: 'Valet Parking' },
      });
    });

    it('200: cambia el jefe y lo audita por id', async () => {
      const actual = await division({ managerEmployeeId: jefes.carlos });
      const res = await editar(actual.id, {
        managerEmployeeId: jefes.lucia,
      }).expect(200);

      expect(res.body.data.manager).toEqual({
        id: jefes.lucia,
        fullName: `LUCIA ${MARCA} TORRES`,
      });
      const [fila] = await auditoriaDe(res);
      expect(fila).toMatchObject({
        oldValues: { managerEmployeeId: jefes.carlos },
        newValues: { managerEmployeeId: jefes.lucia },
      });
    });

    it('200: null quita al jefe (D4)', async () => {
      const actual = await division({ managerEmployeeId: jefes.carlos });
      const res = await editar(actual.id, { managerEmployeeId: null }).expect(
        200,
      );
      expect(res.body.data.manager).toBeNull();
      const fila = await prisma.division.findUniqueOrThrow({
        where: { id: actual.id },
      });
      expect(fila.managerEmployeeId).toBeNull();
    });

    it('200: los mismos datos (código en minúsculas, jefe en mayúsculas) no escriben', async () => {
      const actual = await division({ managerEmployeeId: jefes.carlos });
      const res = await editar(actual.id, {
        code: actual.code.toLowerCase(),
        name: ' División e2e ',
        managerEmployeeId: jefes.carlos.toUpperCase(),
      }).expect(200);
      expect(res.body.data.updatedAt).toBe(actual.updatedAt);
      expect(await auditoriaDe(res)).toHaveLength(0);
    });

    it('un jefe que ya no está ACTIVO no impide editar el nombre (D4)', async () => {
      const temporal = await colaborador('JUANA');
      const actual = await division({ managerEmployeeId: temporal });
      await prisma.employee.update({
        where: { id: temporal },
        data: { status: 'VACACIONES' },
      });

      const res = await editar(actual.id, { name: 'Sigue igual' }).expect(200);
      expect(res.body.data.manager.id).toBe(temporal);
    });

    it('422 si el jefe nuevo no está ACTIVO, y no cambia nada', async () => {
      const actual = await division({ managerEmployeeId: jefes.carlos });
      const res = await editar(actual.id, {
        managerEmployeeId: jefes.cesado,
      }).expect(422);
      expect(res.body.message).toBe('El jefe debe ser un colaborador ACTIVO');
      const fila = await prisma.division.findUniqueOrThrow({
        where: { id: actual.id },
      });
      expect(fila.managerEmployeeId).toBe(jefes.carlos);
    });

    it('409 si el código nuevo es de otra división, vigente o anulada', async () => {
      const otra = await division();
      const anulada = await division();
      await anularConPrisma(anulada.id);
      const actual = await division();

      const vigente = await editar(actual.id, { code: otra.code }).expect(409);
      expect(vigente.body.message).toBe(
        `Ya existe una división con el código ${otra.code}`,
      );
      const deAnulada = await editar(actual.id, {
        code: anulada.code,
      }).expect(409);
      expect(deAnulada.body.message).toContain('anulada');
    });

    it('422 · cuerpo vacío', async () => {
      const actual = await division();
      const res = await editar(actual.id, {}).expect(422);
      expect(res.body.errors).toContainEqual({
        field: 'body',
        message: 'Debe enviar al menos un campo',
      });
    });

    it('422 · null en un campo que no se puede borrar', async () => {
      const actual = await division();
      const res = await editar(actual.id, { name: null }).expect(422);
      expect(res.body.errors).toContainEqual(
        expect.objectContaining({ field: 'name' }),
      );
    });

    it('404 si no existe o está anulada; 422 si el id no es un UUID', async () => {
      await editar(NO_EXISTE, { name: 'X' }).expect(404);
      const anulada = await division();
      await anularConPrisma(anulada.id);
      await editar(anulada.id, { name: 'X' }).expect(404);
      await editar('abc', { name: 'X' }).expect(422);
    });

    it('422 si el jefe nuevo no existe', async () => {
      const actual = await division();
      const res = await editar(actual.id, {
        managerEmployeeId: randomUUID(),
      }).expect(422);
      expect(res.body.message).toMatch(/^El colaborador .+ no existe$/);
    });
  });
});
