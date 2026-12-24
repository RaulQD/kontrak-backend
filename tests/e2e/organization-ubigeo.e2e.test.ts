import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/platform/database/prisma';
import {
  borrarUsuarios,
  crearUsuarioConRol,
  loginToken,
} from '../helpers/auth';

const URL = '/api/organization/ubigeo';
// EMPLOYEE no tiene ningún permiso de organización: el catálogo solo pide login.
const EMAIL = 'e2e-ubigeo-employee@test.local';

type Item = { id: string; name: string };

describe('US-029: catálogo de ubigeo en cascada', () => {
  let app: Express;
  let userId: string;
  let token: string;

  const get = (path: string) =>
    request(app).get(`${URL}${path}`).set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    app = buildApp();
    userId = await crearUsuarioConRol(EMAIL, 'EMPLOYEE');
    token = await loginToken(app, EMAIL);
  });

  afterAll(async () => {
    await borrarUsuarios([userId]);
    await prisma.$disconnect();
  });

  describe('departamentos', () => {
    it('devuelve los 25 departamentos ordenados en español, con id de 2 dígitos', async () => {
      const res = await get('/departments').expect(200);
      const data = res.body.data as Item[];

      expect(data).toHaveLength(25);
      expect(data.every((d) => /^\d{2}$/.test(d.id))).toBe(true);
      // ÁNCASH va segundo aunque la base ordene la tilde al final.
      expect(data.slice(0, 3).map((d) => d.name)).toEqual([
        'AMAZONAS',
        'ÁNCASH',
        'APURÍMAC',
      ]);
      expect(data).toContainEqual({ id: '15', name: 'LIMA' });
    });

    it('la respuesta se puede guardar un día en el navegador', async () => {
      const res = await get('/departments').expect(200);
      expect(res.headers['cache-control']).toBe('private, max-age=86400');
    });
  });

  describe('provincias', () => {
    it('Lima (15) tiene 10 provincias, con id de 4 dígitos', async () => {
      const res = await get('/departments/15/provinces').expect(200);
      const data = res.body.data as Item[];

      expect(data).toHaveLength(10);
      expect(data.every((p) => p.id.startsWith('15'))).toBe(true);
      expect(data.map((p) => p.name)).toEqual([
        'BARRANCA',
        'CAJATAMBO',
        'CANTA',
        'CAÑETE',
        'HUARAL',
        'HUAROCHIRÍ',
        'HUAURA',
        'LIMA',
        'OYÓN',
        'YAUYOS',
      ]);
    });

    it('404 si el departamento no existe', async () => {
      const res = await get('/departments/99/provinces').expect(404);
      expect(res.body.message).toBe('No existe el departamento 99');
    });

    it.each(['A1', '150', '1'])('422 si el id es %s', async (id) => {
      const res = await get(`/departments/${id}/provinces`).expect(422);
      expect(res.body.errors).toContainEqual({
        field: 'departmentId',
        message: 'El departamento debe tener 2 dígitos',
      });
    });
  });

  describe('distritos', () => {
    it('la provincia de Lima (1501) tiene 43 distritos, con su ubigeoId', async () => {
      const res = await get('/provinces/1501/districts').expect(200);
      const data = res.body.data as Item[];

      expect(data).toHaveLength(43);
      expect(data.every((d) => /^1501\d{2}$/.test(d.id))).toBe(true);
      expect(data).toContainEqual({ id: '150101', name: 'LIMA' });
      expect(data).toContainEqual({ id: '150122', name: 'MIRAFLORES' });
    });

    it('404 si la provincia no existe', async () => {
      const res = await get('/provinces/1599/districts').expect(404);
      expect(res.body.message).toBe('No existe la provincia 1599');
    });

    it.each(['15', '15011', 'ABCD'])('422 si el id es %s', async (id) => {
      const res = await get(`/provinces/${id}/districts`).expect(422);
      expect(res.body.errors).toContainEqual({
        field: 'provinceId',
        message: 'La provincia debe tener 4 dígitos',
      });
    });
  });

  it('sin token, las tres rutas responden 401', async () => {
    await request(app).get(`${URL}/departments`).expect(401);
    await request(app).get(`${URL}/departments/15/provinces`).expect(401);
    await request(app).get(`${URL}/provinces/1501/districts`).expect(401);
  });
});
