import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { Response } from 'supertest';
import type { Express } from 'express';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/platform/database/prisma';
import { todayInLima } from '../../src/shared/utils/lima-date';
import type { AuditEntry } from '../../src/shared/audit/audit-entry';
import { PrismaEmployeeRepository } from '../../src/modules/employees/infrastructure/persistence/repository/employee.repository';
import { EmployeeAlreadyTerminatedError } from '../../src/modules/employees/domain/errors/employee.error';
import { PrismaDivisionRepository } from '../../src/modules/organization/divisions/infrastructure/persistence/repository/divisions.repository';
import {
  borrarUsuarios,
  crearUsuarioConRol,
  E2E_PASSWORD,
  loginToken,
} from '../helpers/auth';

type Rol = 'HR_ADMIN' | 'HR_ANALYST' | 'SELF';
const EMAILS: Record<Rol, string> = {
  HR_ADMIN: 'e2e-cese-hr-admin@test.local',
  HR_ANALYST: 'e2e-cese-hr-analyst@test.local',
  // Un HR_ADMIN vinculado a su propia ficha: para el auto-cese (D6).
  SELF: 'e2e-cese-self@test.local',
};

/**
 * Marca de las filas de este archivo: el apellido paterno. Se borran al
 * empezar y al terminar, para que employees.e2e encuentre la tabla sin
 * colaboradores ajenos a su fixture.
 */
const MARCA = 'E2E-CESE';
// Las divisiones de este archivo (PR 3): código E2E-CESE-<n>.
const DIVISION_PREFIX = 'E2E-CESE-';
// DNIs 620000xx: no chocan con los otros e2e ni contienen "4050".
let secuencia = 0;
const nuevoDni = () => String(62000000 + ++secuencia);
const nuevoCorreo = () => `cese.${secuencia}@e2e-cese.test`;

/** «Hoy» como lo calcula la API: el día de Lima (D4). `offset` en días. */
const dia = (offset = 0): string => {
  const d = todayInLima(new Date());
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

interface Ficha {
  id: string;
  [campo: string]: unknown;
}

describe('US-022: cese del colaborador', () => {
  let app: Express;
  const userIds = {} as Record<Rol, string>;
  // Cuentas de colaboradores que se cesan en los tests del evento (PR 2).
  const cuentasDeCesados: string[] = [];
  const tokens = {} as Record<Rol, string>;
  let selfEmployeeId: string;

  const auth = (rol: Rol) => ({ Authorization: `Bearer ${tokens[rol]}` });
  const cesar = (id: string, body: object, rol: Rol = 'HR_ADMIN') =>
    request(app)
      .post(`/api/employees/${id}/termination`)
      .set(auth(rol))
      .send(body);
  const leer = (id: string, rol: Rol = 'HR_ADMIN') =>
    request(app).get(`/api/employees/${id}`).set(auth(rol));

  const crear = async (): Promise<Ficha> => {
    const res = await request(app)
      .post('/api/employees')
      .set(auth('HR_ADMIN'))
      .send({
        documentType: 'DNI',
        documentNumber: nuevoDni(),
        firstNames: 'ROSA',
        lastNameFather: MARCA,
        lastNameMother: 'HUAMAN',
        hireDate: '2026-08-17',
        corporateEmail: nuevoCorreo(),
      })
      .expect(201);
    return res.body.data as Ficha;
  };

  const cuerpo = (cambios: Record<string, unknown> = {}) => ({
    terminationDate: dia(-1),
    reason: 'RENUNCIA',
    reasonDetail: 'Presentó su carta de renuncia',
    ...cambios,
  });

  const fila = (id: string) =>
    prisma.employee.findUniqueOrThrow({ where: { id } });

  /** Cada respuesta trae X-Request-Id: es el correlationId de su auditoría. */
  const auditoriaDe = (res: Response) =>
    prisma.auditLog.findMany({
      where: { correlationId: res.headers['x-request-id'] as string },
    });

  const borrarFilasDeEsteArchivo = async () => {
    // Primero lo que apunta a las fichas: divisions.manager_employee_id y
    // users.employee_id tienen FK RESTRICT.
    await prisma.division.deleteMany({
      where: { code: { startsWith: DIVISION_PREFIX } },
    });
    await prisma.user.updateMany({
      where: { employee: { lastNameFather: MARCA } },
      data: { employeeId: null },
    });
    await prisma.employee.deleteMany({ where: { lastNameFather: MARCA } });
  };

  beforeAll(async () => {
    app = buildApp();
    await borrarFilasDeEsteArchivo();
    userIds.HR_ADMIN = await crearUsuarioConRol(EMAILS.HR_ADMIN, 'HR_ADMIN');
    userIds.HR_ANALYST = await crearUsuarioConRol(
      EMAILS.HR_ANALYST,
      'HR_ANALYST',
    );
    userIds.SELF = await crearUsuarioConRol(EMAILS.SELF, 'HR_ADMIN');
    tokens.HR_ADMIN = await loginToken(app, EMAILS.HR_ADMIN);
    tokens.HR_ANALYST = await loginToken(app, EMAILS.HR_ANALYST);
    tokens.SELF = await loginToken(app, EMAILS.SELF);

    selfEmployeeId = (await crear()).id;
    await prisma.user.update({
      where: { id: userIds.SELF },
      data: { employeeId: selfEmployeeId },
    });
  });

  afterAll(async () => {
    const ids = [...Object.values(userIds), ...cuentasDeCesados];
    await prisma.auditLog.deleteMany({ where: { actorUserId: { in: ids } } });
    await borrarFilasDeEsteArchivo();
    await borrarUsuarios(ids);
    await prisma.$disconnect();
  });

  describe('cese correcto', () => {
    it('responde 200 con la ficha CESADA, su fecha y su motivo', async () => {
      const { id } = await crear();

      const res = await cesar(id, cuerpo()).expect(200);

      expect(res.body).toMatchObject({
        success: true,
        message: 'Se registró el cese del colaborador correctamente',
        data: {
          id,
          status: 'CESADO',
          terminationDate: dia(-1),
          terminationReason: 'RENUNCIA',
          // HR_ADMIN tiene colaborador:leer_sensible (D13).
          terminationReasonDetail: 'Presentó su carta de renuncia',
        },
      });
      expect(await fila(id)).toMatchObject({
        status: 'CESADO',
        terminationDate: new Date(`${dia(-1)}T00:00:00.000Z`),
        terminationReason: 'RENUNCIA',
        terminationReasonDetail: 'Presentó su carta de renuncia',
      });
    });

    it('audita UPDATE con los cuatro campos, antes y después, en la misma petición (D7)', async () => {
      const { id } = await crear();

      const res = await cesar(id, cuerpo()).expect(200);

      const filas = await auditoriaDe(res);
      expect(filas).toHaveLength(1);
      expect(filas[0]).toMatchObject({
        action: 'UPDATE',
        entityType: 'employees',
        entityId: id,
        actorUserId: userIds.HR_ADMIN,
        oldValues: {
          status: 'ACTIVO',
          terminationDate: null,
          terminationReason: null,
          terminationReasonDetail: null,
        },
        newValues: {
          status: 'CESADO',
          terminationDate: `${dia(-1)}T00:00:00.000Z`,
          terminationReason: 'RENUNCIA',
          terminationReasonDetail: 'Presentó su carta de renuncia',
        },
      });
    });

    it('acepta la fecha de hoy en Lima (D4)', async () => {
      const { id } = await crear();

      const res = await cesar(id, cuerpo({ terminationDate: dia() })).expect(
        200,
      );

      expect(res.body.data.terminationDate).toBe(dia());
    });

    it('sin detalle guarda null; el detalle se guarda sin espacios a los lados', async () => {
      const sinDetalle = await crear();
      const conEspacios = await crear();

      await cesar(sinDetalle.id, {
        terminationDate: dia(-1),
        reason: 'JUBILACION',
      }).expect(200);
      await cesar(
        conEspacios.id,
        cuerpo({ reason: 'OTRO', reasonDetail: '  Cierre de la playa  ' }),
      ).expect(200);

      expect((await fila(sinDetalle.id)).terminationReasonDetail).toBeNull();
      expect((await fila(conEspacios.id)).terminationReasonDetail).toBe(
        'Cierre de la playa',
      );
    });

    it.each(['SUSPENDIDO', 'VACACIONES', 'SUBSIDIADO'] as const)(
      'se puede cesar a un colaborador en %s (D5)',
      async (status) => {
        const { id } = await crear();
        await prisma.employee.update({ where: { id }, data: { status } });

        const res = await cesar(id, cuerpo()).expect(200);

        expect(res.body.data.status).toBe('CESADO');
      },
    );

    it('quien lee fichas sin permiso sensible ve el motivo, no el detalle (D13)', async () => {
      const { id } = await crear();
      await cesar(id, cuerpo({ reason: 'DESPIDO' })).expect(200);

      const res = await leer(id, 'HR_ANALYST').expect(200);

      expect(res.body.data.terminationReason).toBe('DESPIDO');
      expect(res.body.data).not.toHaveProperty('terminationReasonDetail');
    });
  });

  describe('errores', () => {
    it('401 sin token', async () => {
      const { id } = await crear();

      await request(app)
        .post(`/api/employees/${id}/termination`)
        .send(cuerpo())
        .expect(401);
    });

    it('403 para HR_ANALYST, que no tiene colaborador:cesar (D1)', async () => {
      const { id } = await crear();

      await cesar(id, cuerpo(), 'HR_ANALYST').expect(403);

      expect((await fila(id)).status).toBe('ACTIVO');
    });

    it('403 si es su propia ficha (D6)', async () => {
      const res = await cesar(selfEmployeeId, cuerpo(), 'SELF').expect(403);

      expect(res.body.message).toBe('No puedes registrar tu propio cese');
      expect((await fila(selfEmployeeId)).status).toBe('ACTIVO');
    });

    it('otro HR_ADMIN sí puede cesar a ese mismo colaborador', async () => {
      const otro = await crear();
      // El usuario SELF cesa a alguien que no es él: pasa.
      await cesar(otro.id, cuerpo(), 'SELF').expect(200);
    });

    it('404 si no existe', async () => {
      const id = randomUUID();

      const res = await cesar(id, cuerpo()).expect(404);

      expect(res.body.message).toBe(
        `No se encontró un colaborador con el id ${id}`,
      );
    });

    it('404 si está anulado', async () => {
      const { id } = await crear();
      await request(app)
        .delete(`/api/employees/${id}`)
        .set(auth('HR_ADMIN'))
        .expect(200);

      await cesar(id, cuerpo()).expect(404);

      expect(await fila(id)).toMatchObject({ status: 'ACTIVO' });
    });

    it('409 si ya está cesado, sin pisar la fecha ni el motivo (D5)', async () => {
      const { id } = await crear();
      await cesar(id, cuerpo({ terminationDate: dia(-2) })).expect(200);

      const res = await cesar(
        id,
        cuerpo({ reason: 'DESPIDO', terminationDate: dia(-1) }),
      ).expect(409);

      expect(res.body.message).toBe(
        `El colaborador ya está cesado desde el ${dia(-2)}`,
      );
      expect(await fila(id)).toMatchObject({
        terminationDate: new Date(`${dia(-2)}T00:00:00.000Z`),
        terminationReason: 'RENUNCIA',
      });
    });

    it('409 también para un cesado anterior a US-022, sin motivo (D3)', async () => {
      const { id } = await crear();
      await prisma.employee.update({
        where: { id },
        data: { status: 'CESADO', terminationDate: new Date('2026-10-31') },
      });

      const res = await cesar(id, cuerpo()).expect(409);

      expect(res.body.message).toBe(
        'El colaborador ya está cesado desde el 2026-10-31',
      );
    });

    it('si otra petición lo cesó después de leerlo, el UPDATE no lo pisa (D5)', async () => {
      // Dos ceses a la vez: los dos leen la ficha ACTIVA y el primero escribe.
      // Se reproduce sin depender del azar: lectura vieja, cese, y luego el
      // segundo UPDATE con la lectura vieja.
      const { id } = await crear();
      const repository = new PrismaEmployeeRepository(prisma);
      const lecturaVieja = await repository.findById(id);
      if (!lecturaVieja)
        throw new Error('el colaborador recién creado no está');
      await cesar(id, cuerpo()).expect(200);

      const segundo = lecturaVieja.terminate(
        {
          date: new Date(`${dia(-1)}T00:00:00.000Z`),
          reason: 'DESPIDO',
          reasonDetail: null,
        },
        todayInLima(new Date()),
      );
      const audit: AuditEntry = {
        actorUserId: userIds.HR_ADMIN,
        ipAddress: null,
        correlationId: randomUUID(),
        action: 'UPDATE',
        entityType: 'employees',
        entityId: id,
        oldValues: { status: 'ACTIVO' },
        newValues: { status: 'CESADO' },
      };

      await expect(repository.terminate(segundo, audit)).rejects.toThrow(
        EmployeeAlreadyTerminatedError,
      );
      expect((await fila(id)).terminationReason).toBe('RENUNCIA');
      expect(
        await prisma.auditLog.count({
          where: { correlationId: audit.correlationId },
        }),
      ).toBe(0);
    });

    it.each([
      [
        'fecha posterior a hoy',
        () => cuerpo({ terminationDate: dia(1) }),
        'La fecha de cese no puede ser posterior a hoy',
      ],
      [
        'fecha anterior al ingreso',
        () => cuerpo({ terminationDate: '2026-08-16' }),
        'La fecha de cese no puede ser anterior a la fecha de ingreso',
      ],
      [
        'OTRO sin detalle',
        () => ({ terminationDate: dia(-1), reason: 'OTRO' }),
        'Con el motivo OTRO, el detalle es obligatorio',
      ],
    ])('422 por %s, sin cambiar nada', async (_caso, body, mensaje) => {
      const { id } = await crear();

      const res = await cesar(id, body()).expect(422);

      expect(res.body.message).toBe(mensaje);
      expect(await fila(id)).toMatchObject({
        status: 'ACTIVO',
        terminationDate: null,
        terminationReason: null,
      });
    });

    it.each([
      [
        'fecha con otro formato',
        { terminationDate: '16/12/2026' },
        'terminationDate',
      ],
      [
        'fecha que no existe',
        { terminationDate: '2026-02-30' },
        'terminationDate',
      ],
      ['motivo fuera de la lista', { reason: 'DESPIDO_JUSTA_CAUSA' }, 'reason'],
      ['detalle vacío', { reasonDetail: '   ' }, 'reasonDetail'],
      [
        'detalle de 301 caracteres',
        { reasonDetail: 'x'.repeat(301) },
        'reasonDetail',
      ],
      ['un campo de más', { status: 'CESADO' }, ''],
    ])('422 por %s', async (_caso, cambios, campo) => {
      const { id } = await crear();

      const res = await cesar(id, cuerpo(cambios)).expect(422);

      expect(res.body.message).toBe('Validation errors');
      if (campo) {
        expect(
          (res.body.errors as { field: string }[]).map((e) => e.field),
        ).toContain(campo);
      }
      expect((await fila(id)).status).toBe('ACTIVO');
    });

    it('422 si el id no es un UUID', async () => {
      await cesar('no-es-uuid', cuerpo()).expect(422);
    });
  });

  describe('la cuenta del cesado: EmployeeTerminated → auth (PR 2, D11)', () => {
    // bcrypt con costo 12 tarda ~250 ms por login, y aquí hay varios.
    const LENTO = 20_000;
    let n = 0;

    /** Un colaborador nuevo con una cuenta EMPLOYEE vinculada y una sesión abierta. */
    const colaboradorConSesion = async () => {
      const ficha = await crear();
      const email = `e2e-cese-cuenta-${++n}@test.local`;
      const userId = await crearUsuarioConRol(email, 'EMPLOYEE');
      cuentasDeCesados.push(userId);
      await prisma.user.update({
        where: { id: userId },
        data: { employeeId: ficha.id },
      });
      const login = await request(app)
        .post('/api/auth/login')
        .send({ email, password: E2E_PASSWORD })
        .expect(200);
      return {
        ficha,
        email,
        userId,
        accessToken: login.body.data.accessToken as string,
        refreshCookie: login.headers['set-cookie'] as unknown as string[],
      };
    };

    it(
      'al cesarlo pierde el acceso: su token responde 401, el refresh 401 y el login 403',
      async () => {
        const sesion = await colaboradorConSesion();
        const conSuToken = () =>
          request(app)
            .get('/api/employees')
            .set('Authorization', `Bearer ${sesion.accessToken}`);
        // Antes: autenticado, solo le falta el permiso (EMPLOYEE no lee fichas).
        await conSuToken().expect(403);

        await cesar(sesion.ficha.id, cuerpo()).expect(200);

        const despues = await conSuToken().expect(401);
        expect(despues.body.message).toBe(
          'La sesión fue cerrada. Inicia sesión nuevamente',
        );
        await request(app)
          .post('/api/auth/refresh')
          .set('Cookie', sesion.refreshCookie)
          .expect(401);
        const login = await request(app)
          .post('/api/auth/login')
          .send({ email: sesion.email, password: E2E_PASSWORD })
          .expect(403);
        expect(login.body.message).toBe('La cuenta está desactivada');
      },
      LENTO,
    );

    it(
      'la cuenta queda inactiva, con tokensRevokedAt y sin refresh tokens vivos',
      async () => {
        const sesion = await colaboradorConSesion();

        await cesar(sesion.ficha.id, cuerpo()).expect(200);

        const cuenta = await prisma.user.findUniqueOrThrow({
          where: { id: sesion.userId },
        });
        expect(cuenta.isActive).toBe(false);
        expect(cuenta.tokensRevokedAt).not.toBeNull();
        expect(
          await prisma.refreshToken.count({
            where: { userId: sesion.userId, revokedAt: null },
          }),
        ).toBe(0);
      },
      LENTO,
    );

    it(
      'la auditoría une el cese y la cuenta con el mismo correlationId y el mismo actor',
      async () => {
        const sesion = await colaboradorConSesion();

        const res = await cesar(sesion.ficha.id, cuerpo()).expect(200);

        const filas = await auditoriaDe(res);
        expect(filas.map((f) => f.entityType).sort()).toEqual([
          'employees',
          'users',
        ]);
        expect(filas.find((f) => f.entityType === 'users')).toMatchObject({
          action: 'UPDATE',
          entityId: sesion.userId,
          actorUserId: userIds.HR_ADMIN,
          oldValues: { isActive: true },
          newValues: { isActive: false },
        });
      },
      LENTO,
    );

    it(
      'si la cuenta ya estaba inactiva, el cese responde 200 y no la audita otra vez',
      async () => {
        const sesion = await colaboradorConSesion();
        await prisma.user.update({
          where: { id: sesion.userId },
          data: { isActive: false },
        });

        const res = await cesar(sesion.ficha.id, cuerpo()).expect(200);

        expect((await auditoriaDe(res)).map((f) => f.entityType)).toEqual([
          'employees',
        ]);
      },
      LENTO,
    );

    it('sin cuenta vinculada, el cese responde 200 y solo audita la ficha', async () => {
      const { id } = await crear();

      const res = await cesar(id, cuerpo()).expect(200);

      expect((await auditoriaDe(res)).map((f) => f.entityType)).toEqual([
        'employees',
      ]);
    });

    it(
      'las cuentas de otros colaboradores no se tocan',
      async () => {
        const cesado = await colaboradorConSesion();
        const otro = await colaboradorConSesion();

        await cesar(cesado.ficha.id, cuerpo()).expect(200);

        const cuentaDelOtro = await prisma.user.findUniqueOrThrow({
          where: { id: otro.userId },
        });
        expect(cuentaDelOtro).toMatchObject({
          isActive: true,
          tokensRevokedAt: null,
        });
      },
      LENTO,
    );
  });

  describe('el jefe cesado: EmployeeTerminated → organization (PR 3, D12)', () => {
    let n = 0;
    const division = (
      managerEmployeeId: string | null,
      extra: { isActive?: boolean; deletedAt?: Date } = {},
    ) =>
      prisma.division.create({
        data: {
          code: `${DIVISION_PREFIX}${++n}`,
          name: `División de prueba ${n}`,
          managerEmployeeId,
          ...extra,
        },
      });
    const jefeDe = async (id: string) =>
      (await prisma.division.findUniqueOrThrow({ where: { id } }))
        .managerEmployeeId;

    it('deja sin jefe a sus divisiones vigentes, también a las inactivas', async () => {
      const jefe = await crear();
      const activa = await division(jefe.id);
      const inactiva = await division(jefe.id, { isActive: false });

      await cesar(jefe.id, cuerpo()).expect(200);

      expect(await jefeDe(activa.id)).toBeNull();
      expect(await jefeDe(inactiva.id)).toBeNull();
      const res = await request(app)
        .get(`/api/organization/divisions/${activa.id}`)
        .set(auth('HR_ADMIN'))
        .expect(200);
      expect(res.body.data.manager).toBeNull();
    });

    it('una división anulada conserva su jefe: es historia', async () => {
      const jefe = await crear();
      const anulada = await division(jefe.id, { deletedAt: new Date() });

      await cesar(jefe.id, cuerpo()).expect(200);

      expect(await jefeDe(anulada.id)).toBe(jefe.id);
    });

    it('las divisiones de otros jefes no se tocan', async () => {
      const jefe = await crear();
      const otroJefe = await crear();
      await division(jefe.id);
      const ajena = await division(otroJefe.id);

      await cesar(jefe.id, cuerpo()).expect(200);

      expect(await jefeDe(ajena.id)).toBe(otroJefe.id);
    });

    it('audita una fila por división, con el mismo correlationId y actor que el cese', async () => {
      const jefe = await crear();
      const una = await division(jefe.id);
      const otra = await division(jefe.id);

      const res = await cesar(jefe.id, cuerpo()).expect(200);

      const filas = await auditoriaDe(res);
      const deDivisiones = filas.filter((f) => f.entityType === 'divisions');
      expect(deDivisiones.map((f) => f.entityId).sort()).toEqual(
        [una.id, otra.id].sort(),
      );
      for (const fila of deDivisiones) {
        expect(fila).toMatchObject({
          action: 'UPDATE',
          actorUserId: userIds.HR_ADMIN,
          oldValues: { managerEmployeeId: jefe.id },
          newValues: { managerEmployeeId: null },
        });
      }
      expect(filas.filter((f) => f.entityType === 'employees')).toHaveLength(1);
    });

    it('si otra petición ya le puso otro jefe, esa división no cambia ni se audita', async () => {
      // El consumidor lee las divisiones y luego escribe: en el medio, alguien
      // pudo asignar otro jefe. Se reproduce llamando al repositorio con una
      // lista vieja.
      const jefe = await crear();
      const nuevoJefe = await crear();
      const reasignada = await division(jefe.id);
      const repository = new PrismaDivisionRepository(prisma);
      const listaVieja = await repository.findManagedBy(jefe.id);
      await prisma.division.update({
        where: { id: reasignada.id },
        data: { managerEmployeeId: nuevoJefe.id },
      });
      const correlationId = randomUUID();

      const cambiadas = await repository.clearManager(
        jefe.id,
        listaVieja.map((d) => ({
          actorUserId: userIds.HR_ADMIN,
          ipAddress: null,
          correlationId,
          action: 'UPDATE' as const,
          entityType: 'divisions',
          entityId: d.id,
          oldValues: { managerEmployeeId: jefe.id },
          newValues: { managerEmployeeId: null },
        })),
      );

      expect(cambiadas).toBe(0);
      expect(await jefeDe(reasignada.id)).toBe(nuevoJefe.id);
      expect(await prisma.auditLog.count({ where: { correlationId } })).toBe(0);
    });
  });

  describe('el PATCH no cesa (D15)', () => {
    it.each([
      ['terminationReason', { terminationReason: 'RENUNCIA' }],
      ['terminationReasonDetail', { terminationReasonDetail: 'Carta' }],
    ])(
      'con %s responde 403 y dice que el cese se registra aparte',
      async (_c, body) => {
        const { id } = await crear();

        const res = await request(app)
          .patch(`/api/employees/${id}`)
          .set(auth('HR_ADMIN'))
          .send(body)
          .expect(403);

        expect(res.body.message).toBe(
          'El estado y los datos del cese no se editan en la ficha: el cese se registra aparte',
        );
        expect((await fila(id)).terminationReason).toBeNull();
      },
    );
  });

  describe('ck_employees_termination_reason (D3)', () => {
    it('la base rechaza un motivo en un colaborador que no está CESADO', async () => {
      const { id } = await crear();

      await expect(
        prisma.employee.update({
          where: { id },
          data: { terminationReason: 'RENUNCIA' },
        }),
      ).rejects.toThrow(/ck_employees_termination_reason/);
    });

    it('la base rechaza un detalle sin motivo', async () => {
      const { id } = await crear();

      await expect(
        prisma.employee.update({
          where: { id },
          data: {
            status: 'CESADO',
            terminationDate: new Date('2026-10-31'),
            terminationReasonDetail: 'Texto suelto',
          },
        }),
      ).rejects.toThrow(/ck_employees_termination_reason/);
    });
  });
});
