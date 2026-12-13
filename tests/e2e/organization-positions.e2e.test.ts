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
const emailDe = (rol: Rol) => `e2e-positions-${rol.toLowerCase()}@test.local`;

// Nombres únicos por corrida: el nombre no se reutiliza ni tras anular (D1).
const RUN = `E2E ${Date.now().toString(36).slice(-5).toUpperCase()}`;
let seq = 0;
const nuevoNombre = () => `${RUN} PUESTO ${String(++seq).padStart(2, '0')}`;

const URL = '/api/organization/positions';
const NO_EXISTE = '00000000-0000-4000-8000-000000000000';

type PuestoApi = {
  id: string;
  code: string;
  name: string;
  updatedAt: string;
};

describe('US-035: /api/organization/positions', () => {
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
  /** Crea un puesto por la API y devuelve sus datos. */
  const puesto = async (body: object = {}) => {
    const res = await crear({ name: nuevoNombre(), ...body }).expect(201);
    return res.body.data as PuestoApi;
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
    await prisma.position.deleteMany({ where: { name: { startsWith: RUN } } });
    const ids = Object.values(userIds);
    await prisma.auditLog.deleteMany({ where: { actorUserId: { in: ids } } });
    await borrarUsuarios(ids);
    await prisma.$disconnect();
  });

  describe('matriz de permisos', () => {
    let fijo: PuestoApi;
    beforeAll(async () => {
      fijo = await puesto();
    });

    it.each(['HR_ADMIN', 'HR_ANALYST', 'MANAGER'] as const)(
      'GET con organizacion:leer (%s) responde 200',
      async (rol) => {
        await listar({}, rol).expect(200);
        await leer(fijo.id, rol).expect(200);
      },
    );

    it('GET sin organizacion:leer (EMPLOYEE) responde 403', async () => {
      await listar({}, 'EMPLOYEE').expect(403);
      await leer(fijo.id, 'EMPLOYEE').expect(403);
    });

    it('sin token responde 401 en las cinco rutas', async () => {
      await request(app).get(URL).expect(401);
      await request(app).get(`${URL}/${fijo.id}`).expect(401);
      await request(app).post(URL).send({}).expect(401);
      await request(app).patch(`${URL}/${fijo.id}`).send({}).expect(401);
      await request(app).delete(`${URL}/${fijo.id}`).expect(401);
    });

    it.each(['HR_ANALYST', 'MANAGER', 'EMPLOYEE'] as const)(
      'sin crear, editar ni anular (%s): POST, PATCH y DELETE responden 403 y no escriben',
      async (rol) => {
        const name = nuevoNombre();
        await crear({ name }, rol).expect(403);
        await editar(fijo.id, { sctrRiskLevel: 'ALTO' }, rol).expect(403);
        await anular(fijo.id, rol).expect(403);

        expect(
          await prisma.position.findUnique({ where: { name } }),
        ).toBeNull();
        const fila = await prisma.position.findUniqueOrThrow({
          where: { id: fijo.id },
        });
        expect(fila).toMatchObject({ sctrRiskLevel: 'BAJO', deletedAt: null });
      },
    );
  });

  describe('alta (POST)', () => {
    it('201 con lo mínimo: normaliza el nombre, genera el código, riesgo BAJO por defecto y audita', async () => {
      const name = nuevoNombre();
      const res = await crear({
        name: `  ${name.toLowerCase().replace(/ /g, '   ')}  `,
      }).expect(201);

      expect(res.body.message).toBe('Se registró el puesto');
      expect(res.body.data).toMatchObject({
        name,
        sctrRiskLevel: 'BAJO',
        requiresSctr: false,
        minSalary: null,
        maxSalary: null,
        sunatOccupationCode: null,
      });
      expect(res.body.data.code).toMatch(/^[A-Z0-9_]{1,15}_[0-9a-f]{4}$/);
      const filas = await auditoriaDe(res);
      expect(filas).toHaveLength(1);
      expect(filas[0]).toMatchObject({
        actorUserId: userIds.HR_ADMIN,
        action: 'CREATE',
        entityType: 'positions',
        entityId: res.body.data.id,
        oldValues: null,
        newValues: {
          code: res.body.data.code,
          name,
          sctrRiskLevel: 'BAJO',
          requiresSctr: false,
        },
      });

      const detalle = await leer(res.body.data.id).expect(200);
      expect(detalle.body.data).toEqual(res.body.data);
    });

    it('201 completo: los sueldos llegan como número o texto y salen como texto con 2 decimales (D4)', async () => {
      const res = await crear({
        name: nuevoNombre(),
        sctrRiskLevel: 'ALTO',
        requiresSctr: true,
        minSalary: 1130,
        maxSalary: '1500.5',
        sunatOccupationCode: '913201',
      }).expect(201);

      expect(res.body.data).toMatchObject({
        sctrRiskLevel: 'ALTO',
        requiresSctr: true,
        minSalary: '1130.00',
        maxSalary: '1500.50',
        sunatOccupationCode: '913201',
      });
      const fila = await prisma.position.findUniqueOrThrow({
        where: { id: res.body.data.id },
      });
      expect(fila.maxSalary?.toFixed(2)).toBe('1500.50');
    });

    it('409 si el nombre ya existe, aunque llegue en minúsculas y con espacios, y no audita', async () => {
      const existente = await puesto();
      const res = await crear({
        name: ` ${existente.name.toLowerCase()} `,
      }).expect(409);
      expect(res.body.message).toBe(
        `Ya existe un puesto con el nombre ${existente.name}`,
      );
      expect(await auditoriaDe(res)).toHaveLength(0);
    });

    it('409 con un puesto del seed escrito en minúsculas', async () => {
      const res = await crear({ name: 'anfitrion(a)' }).expect(409);
      expect(res.body.message).toBe(
        'Ya existe un puesto con el nombre ANFITRION(A)',
      );
    });

    it.each([
      ['nombre vacío', { name: '   ' }, 'name'],
      [
        'nivel de riesgo que no existe',
        { sctrRiskLevel: 'MEDIO' },
        'sctrRiskLevel',
      ],
      [
        'requiresSctr que no es booleano',
        { requiresSctr: 'si' },
        'requiresSctr',
      ],
      ['sueldo negativo', { minSalary: -1 }, 'minSalary'],
      ['sueldo con 3 decimales', { minSalary: '1500.123' }, 'minSalary'],
      ['sueldo que no es un monto', { maxSalary: 'mil' }, 'maxSalary'],
      [
        'código SUNAT de 5 dígitos',
        { sunatOccupationCode: '12345' },
        'sunatOccupationCode',
      ],
      // US-034 (D12): divisionId se acepta, pero tiene que ser un UUID.
      ['división que no es un UUID', { divisionId: 'X' }, 'divisionId'],
    ])('422 · %s', async (_caso, over, field) => {
      const res = await crear({ name: nuevoNombre(), ...over }).expect(422);
      expect(res.body.errors).toContainEqual(
        expect.objectContaining({ field }),
      );
    });

    it('422 si el mínimo supera al máximo, y no crea nada', async () => {
      const name = nuevoNombre();
      const res = await crear({
        name,
        minSalary: '2000',
        maxSalary: 1500,
      }).expect(422);
      expect(res.body.message).toBe(
        'El sueldo mínimo (2000.00) no puede ser mayor que el máximo (1500.00)',
      );
      expect(await prisma.position.findUnique({ where: { name } })).toBeNull();
    });

    it('422 · cuerpo vacío: pide el nombre', async () => {
      const res = await crear({}).expect(422);
      expect(res.body.errors).toContainEqual(
        expect.objectContaining({ field: 'name' }),
      );
    });

    it.each([
      ['code', 'lo genera el servidor (D2)'],
      ['isActive', 'es de US-038'],
    ])('422 · no acepta %s: %s', async (campo) => {
      const res = await crear({
        name: nuevoNombre(),
        [campo]: campo === 'isActive' ? false : 'X',
      }).expect(422);
      expect(res.body.errors[0].message).toContain(`"${campo}"`);
    });
  });

  describe('listado (GET)', () => {
    const PREFIJO = `${RUN} LISTA`;
    beforeAll(async () => {
      for (const [sufijo, sctrRiskLevel, requiresSctr] of [
        ['1', 'BAJO', false],
        ['2', 'ALTO', true],
        ['3', 'ALTO', false],
      ] as const) {
        await crear({
          name: `${PREFIJO} ${sufijo}`,
          sctrRiskLevel,
          requiresSctr,
        }).expect(201);
      }
    });

    it('paginado y ordenado por nombre', async () => {
      const res = await listar({ search: PREFIJO, limit: 2 }).expect(200);
      expect(res.body.pagination).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });
      expect(res.body.data.map((p: PuestoApi) => p.name)).toEqual([
        `${PREFIJO} 1`,
        `${PREFIJO} 2`,
      ]);
    });

    it('filtra por nivel de riesgo y por requiresSctr, y busca sin importar mayúsculas', async () => {
      const altoConSctr = await listar({
        search: PREFIJO.toLowerCase(),
        sctrRiskLevel: 'ALTO',
        requiresSctr: 'true',
      }).expect(200);
      expect(altoConSctr.body.data.map((p: PuestoApi) => p.name)).toEqual([
        `${PREFIJO} 2`,
      ]);
      const altoSinSctr = await listar({
        search: PREFIJO,
        sctrRiskLevel: 'ALTO',
        requiresSctr: 'false',
      }).expect(200);
      expect(altoSinSctr.body.data.map((p: PuestoApi) => p.name)).toEqual([
        `${PREFIJO} 3`,
      ]);
    });

    it('los 95 puestos del seed caben en una página de 100', async () => {
      const res = await listar({ limit: 100 }).expect(200);
      const anfitrion = res.body.data.find(
        (p: PuestoApi) => p.name === 'ANFITRION(A)',
      );
      expect(res.body.pagination.total).toBeGreaterThanOrEqual(95);
      expect(anfitrion).toMatchObject({
        sctrRiskLevel: 'ALTO',
        requiresSctr: true,
      });
    });

    it.each([
      ['limit mayor que 100', { limit: 101 }],
      ['búsqueda de 1 carácter', { search: 'A' }],
      ['requiresSctr que no es true ni false', { requiresSctr: 'si' }],
      ['nivel de riesgo que no existe', { sctrRiskLevel: 'MEDIO' }],
      ['divisionId que no es un UUID', { divisionId: 'X' }],
      ['un parámetro que no existe', { orden: 'name' }],
    ])('422 · %s', async (_caso, query) => {
      await listar(query).expect(422);
    });
  });

  describe('edición (PATCH)', () => {
    it('200: cambia solo lo enviado, null borra un opcional, el código se queda y audita solo eso', async () => {
      const original = await puesto({
        minSalary: '1130',
        sunatOccupationCode: '913201',
      });
      const name = nuevoNombre();

      const res = await editar(original.id, {
        name: name.toLowerCase(),
        sctrRiskLevel: 'ALTO',
        sunatOccupationCode: null,
      }).expect(200);

      expect(res.body.message).toBe('Se actualizó el puesto');
      expect(res.body.data).toMatchObject({
        code: original.code,
        name,
        sctrRiskLevel: 'ALTO',
        requiresSctr: false,
        minSalary: '1130.00',
        sunatOccupationCode: null,
      });
      const filas = await auditoriaDe(res);
      expect(filas).toHaveLength(1);
      expect(filas[0]).toMatchObject({
        action: 'UPDATE',
        entityType: 'positions',
        entityId: original.id,
        oldValues: {
          name: original.name,
          sctrRiskLevel: 'BAJO',
          sunatOccupationCode: '913201',
        },
        newValues: { name, sctrRiskLevel: 'ALTO', sunatOccupationCode: null },
      });
    });

    it('200: los mismos datos (nombre en minúsculas, sueldo sin decimales) no escriben', async () => {
      const original = await puesto({ minSalary: '1130.00' });

      const res = await editar(original.id, {
        name: ` ${original.name.toLowerCase()} `,
        minSalary: 1130,
      }).expect(200);

      expect(res.body.data.updatedAt).toBe(original.updatedAt);
      expect(await auditoriaDe(res)).toHaveLength(0);
    });

    it('409 si el nombre nuevo es de otro puesto', async () => {
      const [uno, otro] = [await puesto(), await puesto()];
      const res = await editar(uno.id, { name: otro.name }).expect(409);
      expect(res.body.message).toBe(
        `Ya existe un puesto con el nombre ${otro.name}`,
      );
    });

    it('409 si el nombre nuevo es de un puesto anulado (D1)', async () => {
      const [vigente, anulado] = [await puesto(), await puesto()];
      await anular(anulado.id).expect(200);
      const res = await editar(vigente.id, { name: anulado.name }).expect(409);
      expect(res.body.message).toMatch(/anulado/);
    });

    it('422 si un solo monto deja el mínimo por encima del máximo guardado', async () => {
      const original = await puesto({ minSalary: 1130, maxSalary: 1500 });
      const res = await editar(original.id, { maxSalary: '1000' }).expect(422);
      expect(res.body.message).toBe(
        'El sueldo mínimo (1130.00) no puede ser mayor que el máximo (1000.00)',
      );
      const fila = await prisma.position.findUniqueOrThrow({
        where: { id: original.id },
      });
      expect(fila.maxSalary?.toFixed(2)).toBe('1500.00');
    });

    it('422 · cuerpo vacío', async () => {
      const original = await puesto();
      const res = await editar(original.id, {}).expect(422);
      expect(res.body.errors[0].message).toBe('Debe enviar al menos un campo');
    });

    it('422 · null en un campo que no se puede borrar', async () => {
      const original = await puesto();
      const res = await editar(original.id, { name: null }).expect(422);
      expect(res.body.errors).toContainEqual(
        expect.objectContaining({ field: 'name' }),
      );
    });

    it('404 si el puesto no existe; 422 si el id no es un UUID', async () => {
      await editar(NO_EXISTE, { sctrRiskLevel: 'ALTO' }).expect(404);
      await editar('no-es-un-uuid', { sctrRiskLevel: 'ALTO' }).expect(422);
    });
  });

  describe('anulación (DELETE)', () => {
    it('409 si algún contrato usa el puesto, y no lo anula ni audita (D6)', async () => {
      const usado = await puesto();
      const [tipo, sede, division] = await Promise.all([
        prisma.contractType.findFirstOrThrow(),
        prisma.branch.findUniqueOrThrow({
          where: { code: 'OFICINA-PRINCIPAL' },
        }),
        prisma.division.findFirstOrThrow(),
      ]);
      const dni = String(10000000 + Math.floor(Math.random() * 80000000));
      const empleado = await prisma.employee.create({
        data: {
          documentNumber: dni,
          firstNames: 'Puesto',
          lastNameFather: 'Con',
          lastNameMother: 'Contrato',
          corporateEmail: `e2e-position-${dni}@test.local`,
          hireDate: new Date('2026-12-01'),
        },
      });
      limpiar.employeeId = empleado.id;
      const contrato = await prisma.contract.create({
        data: {
          employeeId: empleado.id,
          contractTypeId: tipo.id,
          positionId: usado.id,
          branchId: sede.id,
          divisionId: division.id,
          startDate: new Date('2026-12-01'),
          salary: 1500,
          weeklyHours: 48,
          workingCondition: 'Tiempo completo',
        },
      });
      limpiar.contractId = contrato.id;

      const res = await anular(usado.id).expect(409);

      expect(res.body.message).toBe(
        'El puesto tiene contratos o colaboradores asociados: no se puede anular',
      );
      const fila = await prisma.position.findUniqueOrThrow({
        where: { id: usado.id },
      });
      expect(fila.deletedAt).toBeNull();
      expect(await auditoriaDe(res)).toHaveLength(0);
    });

    it('200: anula, audita el DELETE y el puesto desaparece de la API', async () => {
      const original = await puesto();

      const res = await anular(original.id).expect(200);

      expect(res.body.message).toBe('Puesto anulado');
      const fila = await prisma.position.findUniqueOrThrow({
        where: { id: original.id },
      });
      expect(fila.deletedAt).not.toBeNull();
      const filas = await auditoriaDe(res);
      expect(filas).toHaveLength(1);
      expect(filas[0]).toMatchObject({
        action: 'DELETE',
        entityType: 'positions',
        entityId: original.id,
        oldValues: { deletedAt: null },
        newValues: { deletedAt: fila.deletedAt?.toISOString() },
      });

      await leer(original.id).expect(404);
      const lista = await listar({ search: original.name }).expect(200);
      expect(lista.body.pagination.total).toBe(0);
      await editar(original.id, { sctrRiskLevel: 'ALTO' }).expect(404);
      await anular(original.id).expect(404);
    });

    it('el nombre de un puesto anulado no se puede volver a usar (D1)', async () => {
      const original = await puesto();
      await anular(original.id).expect(200);
      const res = await crear({ name: original.name }).expect(409);
      expect(res.body.message).toBe(
        `El nombre ${original.name} pertenece a un puesto anulado: usa otro nombre`,
      );
    });

    it('404 si el puesto no existe; 422 si el id no es un UUID', async () => {
      await anular(NO_EXISTE).expect(404);
      await anular('no-es-un-uuid').expect(422);
    });
  });
});
