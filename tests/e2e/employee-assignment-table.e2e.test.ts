import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/platform/database/prisma';

// TASK-09: vínculos del colaborador con la organización, de la migración
// 20261207120000_vinculos_colaborador_organizacion.
// ux_users_employee_id_active es parcial y no está en schema.prisma: si un
// `prisma db push` lo borrara, este test lo detecta (docs/scrum/04 §3.3).

const MARCA = 'E2E-TASK09';

// Filas propias: no se toca ni la sede, ni el puesto, ni la división del seed.
const ids = {
  employee: randomUUID(),
  branch: randomUUID(),
  position: randomUUID(),
  division: randomUUID(),
};

// SQL directo, sin pasar por la API ni por Prisma. Se comprueba el código
// SQLSTATE y no el texto, que cambia con lc_messages.
const sql = (query: string, ...values: unknown[]) =>
  prisma.$executeRawUnsafe(query, ...values);

const insertarUsuario = (email: string, employeeId: string) =>
  sql(
    `INSERT INTO "users" ("id", "email", "password_hash", "employee_id", "updated_at")
     VALUES (gen_random_uuid(), $1, 'hash-e2e', $2::uuid, now())`,
    email,
    employeeId,
  );

const borrarDatos = async (): Promise<void> => {
  // Orden por ON DELETE RESTRICT: primero lo que referencia al colaborador.
  await prisma.user.deleteMany({
    where: { email: { startsWith: 'e2e.task09' } },
  });
  await prisma.division.updateMany({
    where: { id: ids.division },
    data: { managerEmployeeId: null },
  });
  await prisma.employee.deleteMany({ where: { lastNameFather: MARCA } });
  await prisma.branch.deleteMany({ where: { id: ids.branch } });
  await prisma.position.deleteMany({ where: { id: ids.position } });
  await prisma.division.deleteMany({ where: { id: ids.division } });
};

describe('TASK-09: la tabla employees guarda la asignación vigente', () => {
  beforeAll(async () => {
    await borrarDatos();
    await prisma.branch.create({
      data: { id: ids.branch, code: 'E2E-T09', name: 'SEDE E2E TASK-09' },
    });
    await prisma.position.create({
      data: { id: ids.position, code: 'E2E_T09', name: 'PUESTO E2E TASK-09' },
    });
    await prisma.division.create({
      data: { id: ids.division, code: 'E2E-T09', name: 'DIVISION E2E TASK-09' },
    });
    await prisma.employee.create({
      data: {
        id: ids.employee,
        documentNumber: '77009009',
        firstNames: 'ANA',
        lastNameFather: MARCA,
        lastNameMother: 'PRUEBA',
        corporateEmail: 'e2e.task09@kontrak.test',
        hireDate: new Date('2026-01-05T00:00:00.000Z'),
      },
    });
  });

  afterAll(async () => {
    await borrarDatos();
    await prisma.$disconnect();
  });

  describe('catálogo de Postgres', () => {
    it('las cinco columnas nuevas son uuid y aceptan NULL', async () => {
      const filas = await prisma.$queryRaw<
        { tabla: string; columna: string; tipo: string; nula: string }[]
      >`
        SELECT table_name AS tabla, column_name AS columna,
               data_type AS tipo, is_nullable AS nula
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND (table_name, column_name) IN (
            ('employees', 'division_id'), ('employees', 'position_id'),
            ('employees', 'branch_id'), ('divisions', 'manager_employee_id'),
            ('users', 'employee_id'))
        ORDER BY table_name, column_name`;

      expect(filas).toEqual([
        {
          tabla: 'divisions',
          columna: 'manager_employee_id',
          tipo: 'uuid',
          nula: 'YES',
        },
        { tabla: 'employees', columna: 'branch_id', tipo: 'uuid', nula: 'YES' },
        {
          tabla: 'employees',
          columna: 'division_id',
          tipo: 'uuid',
          nula: 'YES',
        },
        {
          tabla: 'employees',
          columna: 'position_id',
          tipo: 'uuid',
          nula: 'YES',
        },
        { tabla: 'users', columna: 'employee_id', tipo: 'uuid', nula: 'YES' },
      ]);
    });

    it('las cinco FK existen con ON DELETE RESTRICT', async () => {
      // confdeltype: 'r' = RESTRICT, 'a' = NO ACTION, 'n' = SET NULL, 'c' = CASCADE.
      const filas = await prisma.$queryRaw<
        { nombre: string; referencia: string; alBorrar: string }[]
      >`
        SELECT conname AS nombre, confrelid::regclass::text AS referencia,
               confdeltype::text AS "alBorrar"
        FROM pg_constraint
        WHERE contype = 'f' AND conname IN (
          'employees_division_id_fkey', 'employees_position_id_fkey',
          'employees_branch_id_fkey', 'divisions_manager_employee_id_fkey',
          'users_employee_id_fkey')
        ORDER BY conname`;

      expect(filas).toEqual([
        {
          nombre: 'divisions_manager_employee_id_fkey',
          referencia: 'employees',
          alBorrar: 'r',
        },
        {
          nombre: 'employees_branch_id_fkey',
          referencia: 'branches',
          alBorrar: 'r',
        },
        {
          nombre: 'employees_division_id_fkey',
          referencia: 'divisions',
          alBorrar: 'r',
        },
        {
          nombre: 'employees_position_id_fkey',
          referencia: 'positions',
          alBorrar: 'r',
        },
        {
          nombre: 'users_employee_id_fkey',
          referencia: 'employees',
          alBorrar: 'r',
        },
      ]);
    });

    it('employees tiene un índice por cada columna de asignación', async () => {
      const filas = await prisma.$queryRaw<
        { indexname: string; indexdef: string }[]
      >`
        SELECT indexname, indexdef FROM pg_indexes
        WHERE tablename = 'employees' AND indexname LIKE 'ix_employees_%'
        ORDER BY indexname`;

      expect(filas).toEqual([
        {
          indexname: 'ix_employees_branch_id',
          indexdef: expect.stringContaining('(branch_id)'),
        },
        {
          indexname: 'ix_employees_division_id',
          indexdef: expect.stringContaining('(division_id)'),
        },
        {
          indexname: 'ix_employees_position_id',
          indexdef: expect.stringContaining('(position_id)'),
        },
      ]);
    });

    it('ux_users_employee_id_active es único y parcial', async () => {
      const filas = await prisma.$queryRaw<{ indexdef: string }[]>`
        SELECT indexdef FROM pg_indexes
        WHERE tablename = 'users' AND indexname = 'ux_users_employee_id_active'`;
      const def = filas[0]?.indexdef;

      expect(def).toMatch(/^CREATE UNIQUE INDEX/);
      expect(def).toContain('(employee_id)');
      expect(def).toContain('WHERE (deleted_at IS NULL)');
    });
  });

  describe('comportamiento', () => {
    it('acepta una asignación válida y las relaciones de schema.prisma la leen', async () => {
      await prisma.employee.update({
        where: { id: ids.employee },
        data: {
          branchId: ids.branch,
          positionId: ids.position,
          divisionId: ids.division,
        },
      });

      const colaborador = await prisma.employee.findUniqueOrThrow({
        where: { id: ids.employee },
        select: {
          branch: { select: { name: true } },
          position: { select: { name: true } },
          division: { select: { name: true } },
        },
      });
      expect(colaborador).toEqual({
        branch: { name: 'SEDE E2E TASK-09' },
        position: { name: 'PUESTO E2E TASK-09' },
        division: { name: 'DIVISION E2E TASK-09' },
      });
    });

    it('rechaza una sede, un puesto o una división inexistentes: FK (23503)', async () => {
      for (const columna of ['branch_id', 'position_id', 'division_id']) {
        await expect(
          sql(
            `UPDATE "employees" SET "${columna}" = $1::uuid WHERE "id" = $2::uuid`,
            randomUUID(),
            ids.employee,
          ),
        ).rejects.toThrow(/23503/);
      }
    });

    it('no deja borrar físicamente una sede, un puesto o una división asignados: RESTRICT (23503)', async () => {
      await prisma.employee.update({
        where: { id: ids.employee },
        data: {
          branchId: ids.branch,
          positionId: ids.position,
          divisionId: ids.division,
        },
      });

      await expect(
        sql(`DELETE FROM "branches" WHERE "id" = $1::uuid`, ids.branch),
      ).rejects.toThrow(/23503/);
      await expect(
        sql(`DELETE FROM "positions" WHERE "id" = $1::uuid`, ids.position),
      ).rejects.toThrow(/23503/);
      await expect(
        sql(`DELETE FROM "divisions" WHERE "id" = $1::uuid`, ids.division),
      ).rejects.toThrow(/23503/);
    });

    it('la división acepta un colaborador como jefe y rechaza uno inexistente (23503)', async () => {
      await expect(
        sql(
          `UPDATE "divisions" SET "manager_employee_id" = $1::uuid WHERE "id" = $2::uuid`,
          randomUUID(),
          ids.division,
        ),
      ).rejects.toThrow(/23503/);

      await prisma.division.update({
        where: { id: ids.division },
        data: { managerEmployeeId: ids.employee },
      });
      const division = await prisma.division.findUniqueOrThrow({
        where: { id: ids.division },
        select: { manager: { select: { id: true } } },
      });
      expect(division.manager).toEqual({ id: ids.employee });
    });

    it('users.employee_id rechaza un colaborador inexistente (23503)', async () => {
      await expect(
        insertarUsuario('e2e.task09.fantasma@kontrak.test', randomUUID()),
      ).rejects.toThrow(/23503/);
    });

    it('un colaborador tiene una sola cuenta viva; anular la cuenta lo libera (23505)', async () => {
      await expect(
        insertarUsuario('e2e.task09.a@kontrak.test', ids.employee),
      ).resolves.toBe(1);
      await expect(
        insertarUsuario('e2e.task09.b@kontrak.test', ids.employee),
      ).rejects.toThrow(/23505/);

      await prisma.user.updateMany({
        where: { email: 'e2e.task09.a@kontrak.test' },
        data: { deletedAt: new Date() },
      });
      await expect(
        insertarUsuario('e2e.task09.b@kontrak.test', ids.employee),
      ).resolves.toBe(1);

      const cuentas = await prisma.employee.findUniqueOrThrow({
        where: { id: ids.employee },
        select: { users: { select: { email: true, deletedAt: true } } },
      });
      expect(cuentas.users).toHaveLength(2);
    });

    it('quitar la asignación deja las tres columnas en NULL', async () => {
      await prisma.employee.update({
        where: { id: ids.employee },
        data: { branchId: null, positionId: null, divisionId: null },
      });
      const colaborador = await prisma.employee.findUniqueOrThrow({
        where: { id: ids.employee },
        select: { branchId: true, positionId: true, divisionId: true },
      });
      expect(colaborador).toEqual({
        branchId: null,
        positionId: null,
        divisionId: null,
      });
    });
  });
});
