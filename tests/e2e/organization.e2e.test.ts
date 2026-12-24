import type { Response } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/platform/database/prisma';
import {
  borrarUsuarios,
  crearUsuarioConRol,
  loginToken,
} from '../helpers/auth';

const ROLES = ['HR_ADMIN', 'HR_ANALYST', 'MANAGER', 'EMPLOYEE'] as const;
type Rol = (typeof ROLES)[number];
const emailDe = (rol: Rol) =>
  `e2e-organization-${rol.toLowerCase()}@test.local`;

const URL = '/api/organization/employer';

// Datos válidos distintos del seed: RUC 20131312955 tiene verificador correcto.
const CUERPO = {
  ruc: '20131312955',
  legalName: 'EMPRESA DE PRUEBA E2E S.A.C.',
  address: 'Av. Prueba 123, Miraflores, Lima',
  legalRepName: 'Representante De Prueba',
  legalRepDocType: 'DNI',
  legalRepDocNumber: '12345678',
};

describe('US-031: GET/PUT /api/organization/employer', () => {
  let app: Express;
  const userIds = {} as Record<Rol, string>;
  const tokens = {} as Record<Rol, string>;
  // La fila del seed: se repone al terminar para no afectar a los demás e2e.
  let original: Awaited<ReturnType<typeof prisma.employer.findUniqueOrThrow>>;

  const leer = (rol?: Rol) => {
    const req = request(app).get(URL);
    return rol ? req.set('Authorization', `Bearer ${tokens[rol]}`) : req;
  };
  const editar = (body: object, rol?: Rol) => {
    const req = request(app).put(URL);
    return (rol ? req.set('Authorization', `Bearer ${tokens[rol]}`) : req).send(
      body,
    );
  };
  const auditoriaDe = (res: Response) =>
    prisma.auditLog.findMany({
      where: { correlationId: res.headers['x-request-id'] as string },
    });

  beforeAll(async () => {
    app = buildApp();
    original = await prisma.employer.findUniqueOrThrow({ where: { id: 1 } });
    for (const rol of ROLES) {
      userIds[rol] = await crearUsuarioConRol(emailDe(rol), rol);
      tokens[rol] = await loginToken(app, emailDe(rol));
    }
  });

  afterAll(async () => {
    const { id: _id, updatedAt: _updatedAt, ...datos } = original;
    await prisma.employer.update({ where: { id: 1 }, data: datos });
    const ids = Object.values(userIds);
    await prisma.auditLog.deleteMany({ where: { actorUserId: { in: ids } } });
    await borrarUsuarios(ids);
    await prisma.$disconnect();
  });

  describe('matriz de permisos', () => {
    it.each(['HR_ADMIN', 'HR_ANALYST', 'MANAGER'] as const)(
      'GET con organizacion:leer (%s) responde 200',
      async (rol) => {
        const res = await leer(rol).expect(200);
        expect(res.body.data).toMatchObject({ ruc: expect.any(String) });
      },
    );

    it('GET sin organizacion:leer (EMPLOYEE) responde 403', async () => {
      await leer('EMPLOYEE').expect(403);
    });

    it('GET sin token responde 401', async () => {
      await leer().expect(401);
    });

    it.each(['HR_ANALYST', 'MANAGER', 'EMPLOYEE'] as const)(
      'PUT sin organizacion:editar (%s) responde 403 y no cambia nada',
      async (rol) => {
        await editar(CUERPO, rol).expect(403);
        const fila = await prisma.employer.findUniqueOrThrow({
          where: { id: 1 },
        });
        expect(fila.ruc).toBe(original.ruc);
      },
    );

    it('PUT sin token responde 401', async () => {
      await editar(CUERPO).expect(401);
    });
  });

  describe('validación (422)', () => {
    it('RUC con dígito verificador inválido', async () => {
      const res = await editar(
        { ...CUERPO, ruc: '20131312956' },
        'HR_ADMIN',
      ).expect(422);
      expect(res.body.errors).toContainEqual({
        field: 'ruc',
        message: 'El RUC debe tener 11 dígitos y un dígito verificador válido',
      });
    });

    it('RUC de 10 dígitos', async () => {
      const res = await editar(
        { ...CUERPO, ruc: '2013131295' },
        'HR_ADMIN',
      ).expect(422);
      expect(res.body.errors).toContainEqual(
        expect.objectContaining({ field: 'ruc' }),
      );
    });

    it('falta un campo (PUT reemplaza todo)', async () => {
      const { address: _sinDomicilio, ...body } = CUERPO;
      const res = await editar(body, 'HR_ADMIN').expect(422);
      expect(res.body.errors).toContainEqual({
        field: 'address',
        message: 'Es obligatorio',
      });
    });

    it('un campo que no existe', async () => {
      await editar({ ...CUERPO, telefono: '999' }, 'HR_ADMIN').expect(422);
    });

    it('DNI del representante con 7 dígitos', async () => {
      const res = await editar(
        { ...CUERPO, legalRepDocNumber: '1234567' },
        'HR_ADMIN',
      ).expect(422);
      expect(res.body.errors).toContainEqual({
        field: 'legalRepDocNumber',
        message: 'El DNI debe tener exactamente 8 dígitos',
      });
    });

    it('ningún 422 escribió en la base ni en la auditoría', async () => {
      const fila = await prisma.employer.findUniqueOrThrow({
        where: { id: 1 },
      });
      expect(fila.ruc).toBe(original.ruc);
      expect(
        await prisma.auditLog.count({
          where: { actorUserId: userIds.HR_ADMIN },
        }),
      ).toBe(0);
    });
  });

  describe('edición con organizacion:editar (HR_ADMIN)', () => {
    it('responde 200 con los datos guardados', async () => {
      const res = await editar(CUERPO, 'HR_ADMIN').expect(200);
      expect(res.body.data).toMatchObject(CUERPO);
      expect(res.body.data.updatedAt).toEqual(expect.any(String));

      const lectura = await leer('HR_ANALYST').expect(200);
      expect(lectura.body.data).toMatchObject(CUERPO);
    });

    it('audita el antes y el después, solo de lo que cambió', async () => {
      const res = await editar(
        { ...CUERPO, legalName: 'OTRA RAZÓN SOCIAL S.A.' },
        'HR_ADMIN',
      ).expect(200);

      const filas = await auditoriaDe(res);
      expect(filas).toHaveLength(1);
      expect(filas[0]).toMatchObject({
        actorUserId: userIds.HR_ADMIN,
        action: 'UPDATE',
        entityType: 'employer',
        entityId: '1',
        oldValues: { legalName: CUERPO.legalName },
        newValues: { legalName: 'OTRA RAZÓN SOCIAL S.A.' },
      });
    });

    it('si nada cambió no audita ni mueve updatedAt', async () => {
      const antes = await prisma.employer.findUniqueOrThrow({
        where: { id: 1 },
      });
      const body = {
        ruc: antes.ruc,
        legalName: antes.legalName,
        address: antes.address,
        legalRepName: antes.legalRepName,
        legalRepDocType: antes.legalRepDocType,
        legalRepDocNumber: antes.legalRepDocNumber,
      };

      const res = await editar(body, 'HR_ADMIN').expect(200);

      expect(await auditoriaDe(res)).toHaveLength(0);
      expect(res.body.data.updatedAt).toBe(antes.updatedAt.toISOString());
    });

    it('normaliza el documento del representante (CE)', async () => {
      const res = await editar(
        { ...CUERPO, legalRepDocType: 'CE', legalRepDocNumber: ' 00a 123456 ' },
        'HR_ADMIN',
      ).expect(200);
      expect(res.body.data.legalRepDocNumber).toBe('00A123456');
    });
  });
});
