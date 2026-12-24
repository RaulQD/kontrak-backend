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
 * US-034, PR 3 (D12): el puesto pertenece a una división. Se valida con las
 * reglas de TASK-09 (anulada = no existe, inactiva = 422, solo si cambia), la
 * salida trae `division: { id, name }` y el listado filtra por división.
 */
const EMAIL = 'e2e-positions-division@test.local';
const RUN = `P3E${Date.now().toString(36).slice(-5).toUpperCase()}`;
let seq = 0;
const nuevoCodigo = () => `${RUN}-${String(++seq).padStart(2, '0')}`;
const nuevoNombre = () => `${RUN} PUESTO ${String(++seq).padStart(2, '0')}`;

const DIVISIONS = '/api/organization/divisions';
const POSITIONS = '/api/organization/positions';
const NO_EXISTE = '00000000-0000-4000-8000-000000000000';

type PositionBody = {
  id: string;
  name: string;
  division: { id: string; name: string } | null;
  updatedAt: string;
};

describe('US-034: puestos con división (D12)', () => {
  let app: Express;
  let userId: string;
  let token: string;

  const auth = () => ({ Authorization: `Bearer ${token}` });
  const division = async (name = 'División e2e') => {
    const res = await request(app)
      .post(DIVISIONS)
      .set(auth())
      .send({ code: nuevoCodigo(), name })
      .expect(201);
    return res.body.data as { id: string; code: string; name: string };
  };
  const crearPuesto = (body: object) =>
    request(app)
      .post(POSITIONS)
      .set(auth())
      .send({ name: nuevoNombre(), ...body });
  const puesto = async (body: object = {}) =>
    (await crearPuesto(body).expect(201)).body.data as PositionBody;
  const editarPuesto = (id: string, body: object) =>
    request(app).patch(`${POSITIONS}/${id}`).set(auth()).send(body);
  const auditoriaDe = (res: Response) =>
    prisma.auditLog.findMany({
      where: { correlationId: res.headers['x-request-id'] as string },
    });

  beforeAll(async () => {
    app = buildApp();
    userId = await crearUsuarioConRol(EMAIL, 'HR_ADMIN');
    token = await loginToken(app, EMAIL);
  });

  afterAll(async () => {
    await prisma.position.deleteMany({ where: { name: { startsWith: RUN } } });
    await prisma.division.deleteMany({ where: { code: { startsWith: RUN } } });
    await prisma.auditLog.deleteMany({ where: { actorUserId: userId } });
    await borrarUsuarios([userId]);
    await prisma.$disconnect();
  });

  describe('alta (POST)', () => {
    it('201 con división: la guarda en minúsculas, la audita por id y la devuelve con su nombre', async () => {
      const valet = await division('Valet');

      const res = await crearPuesto({
        divisionId: valet.id.toUpperCase(),
      }).expect(201);

      expect(res.body.data.division).toEqual({ id: valet.id, name: 'Valet' });
      expect(res.body.data).not.toHaveProperty('divisionId');
      const fila = await prisma.position.findUniqueOrThrow({
        where: { id: res.body.data.id },
      });
      expect(fila.divisionId).toBe(valet.id);
      const [audit] = await auditoriaDe(res);
      expect(audit?.newValues).toMatchObject({ divisionId: valet.id });
    });

    it('sin división: division null', async () => {
      const sinDivision = await puesto();
      expect(sinDivision.division).toBeNull();
    });

    it('422 si la división no existe o está anulada, y no crea el puesto', async () => {
      const anulada = await division();
      await request(app)
        .delete(`${DIVISIONS}/${anulada.id}`)
        .set(auth())
        .expect(200);

      for (const id of [NO_EXISTE, anulada.id]) {
        const name = nuevoNombre();
        const res = await crearPuesto({ name, divisionId: id }).expect(422);
        expect(res.body.message).toBe(`La división ${id} no existe`);
        expect(
          await prisma.position.findUnique({ where: { name } }),
        ).toBeNull();
      }
    });

    it('422 si la división está inactiva', async () => {
      const inactiva = await division();
      await prisma.division.update({
        where: { id: inactiva.id },
        data: { isActive: false },
      });

      const res = await crearPuesto({ divisionId: inactiva.id }).expect(422);
      expect(res.body.message).toBe(`La división ${inactiva.id} está inactiva`);
    });
  });

  describe('edición (PATCH)', () => {
    it('cambia la división y la audita por id; null la quita', async () => {
      const a = await division('A');
      const b = await division('B');
      const actual = await puesto({ divisionId: a.id });

      const cambio = await editarPuesto(actual.id, {
        divisionId: b.id,
      }).expect(200);
      expect(cambio.body.data.division).toEqual({ id: b.id, name: 'B' });
      const [audit] = await auditoriaDe(cambio);
      expect(audit).toMatchObject({
        oldValues: { divisionId: a.id },
        newValues: { divisionId: b.id },
      });

      const quitar = await editarPuesto(actual.id, {
        divisionId: null,
      }).expect(200);
      expect(quitar.body.data.division).toBeNull();
    });

    it('la misma división en mayúsculas no es un cambio: no escribe', async () => {
      const a = await division();
      const actual = await puesto({ divisionId: a.id });

      const res = await editarPuesto(actual.id, {
        divisionId: a.id.toUpperCase(),
      }).expect(200);
      expect(res.body.data.updatedAt).toBe(actual.updatedAt);
      expect(await auditoriaDe(res)).toHaveLength(0);
    });

    it('una división que se desactivó no impide editar otro campo', async () => {
      const a = await division();
      const actual = await puesto({ divisionId: a.id });
      await prisma.division.update({
        where: { id: a.id },
        data: { isActive: false },
      });

      const res = await editarPuesto(actual.id, {
        requiresSctr: true,
      }).expect(200);
      expect(res.body.data.division.id).toBe(a.id);
    });
  });

  describe('lectura (GET)', () => {
    it('filtra por división y nombra la división en el listado y en el detalle', async () => {
      const a = await division('Filtro');
      const uno = await puesto({ divisionId: a.id });
      const dos = await puesto({ divisionId: a.id });
      await puesto();

      const res = await request(app)
        .get(POSITIONS)
        .query({ divisionId: a.id, limit: 100 })
        .set(auth())
        .expect(200);
      expect(res.body.pagination.total).toBe(2);
      expect(res.body.data.map((p: PositionBody) => p.id).sort()).toEqual(
        [uno.id, dos.id].sort(),
      );
      expect(
        res.body.data.every((p: PositionBody) => p.division?.name === 'Filtro'),
      ).toBe(true);

      const detalle = await request(app)
        .get(`${POSITIONS}/${uno.id}`)
        .set(auth())
        .expect(200);
      expect(detalle.body.data.division).toEqual({ id: a.id, name: 'Filtro' });
    });
  });

  describe('la división con puestos no se puede anular (criterio de US-034)', () => {
    it('409 mientras tenga un puesto; 200 después de quitarle la división', async () => {
      const a = await division();
      const actual = await puesto({ divisionId: a.id });

      const bloqueada = await request(app)
        .delete(`${DIVISIONS}/${a.id}`)
        .set(auth())
        .expect(409);
      expect(bloqueada.body.message).toBe(
        'La división tiene contratos, colaboradores o puestos asociados: no se puede anular',
      );

      await editarPuesto(actual.id, { divisionId: null }).expect(200);
      await request(app).delete(`${DIVISIONS}/${a.id}`).set(auth()).expect(200);
    });
  });
});
