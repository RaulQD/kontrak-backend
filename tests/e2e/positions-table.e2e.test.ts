import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/platform/database/prisma';

const NOMBRE = 'E2E TABLA PUESTOS';

type Fila = {
  sunatCode?: string | null;
  minSalary?: string | null;
  maxSalary?: string | null;
};

// Inserta un puesto con SQL directo, sin pasar por la API ni por Prisma.
const insertar = ({
  sunatCode = null,
  minSalary = null,
  maxSalary = null,
}: Fila = {}) =>
  prisma.$executeRawUnsafe(
    `INSERT INTO "positions" ("id", "code", "name", "sunat_occupation_code", "min_salary", "max_salary", "updated_at")
     VALUES (gen_random_uuid(), 'E2E_TABLA', $1, $2, $3::numeric, $4::numeric, now())`,
    NOMBRE,
    sunatCode,
    minSalary,
    maxSalary,
  );

describe('US-035: la tabla positions valida el código SUNAT y los sueldos', () => {
  afterAll(async () => {
    await prisma.position.deleteMany({ where: { name: NOMBRE } });
    await prisma.$disconnect();
  });

  it('el seed dejó ANFITRION(A) con riesgo ALTO y SCTR obligatorio', async () => {
    const puesto = await prisma.position.findUniqueOrThrow({
      where: { name: 'ANFITRION(A)' },
    });
    expect(puesto).toMatchObject({ sctrRiskLevel: 'ALTO', requiresSctr: true });
  });

  // Se comprueba el código SQLSTATE y no el texto, que cambia con lc_messages.
  it('rechaza un código SUNAT que no son 6 dígitos: CHECK ck_positions_sunat_occupation_code (23514)', async () => {
    await expect(insertar({ sunatCode: '12345' })).rejects.toThrow(/23514/);
    await expect(insertar({ sunatCode: '12345A' })).rejects.toThrow(/23514/);
  });

  it('rechaza un sueldo negativo: CHECK ck_positions_salary_nonnegative (23514)', async () => {
    await expect(insertar({ minSalary: '-1' })).rejects.toThrow(/23514/);
    await expect(insertar({ maxSalary: '-0.01' })).rejects.toThrow(/23514/);
  });

  it('rechaza un mínimo mayor que el máximo: CHECK ck_positions_salary_range (23514)', async () => {
    await expect(
      insertar({ minSalary: '2000', maxSalary: '1500' }),
    ).rejects.toThrow(/23514/);
  });

  it('acepta un puesto con los datos válidos', async () => {
    await expect(
      insertar({ sunatCode: '913201', minSalary: '0', maxSalary: '1500.50' }),
    ).resolves.toBe(1);
  });
});
