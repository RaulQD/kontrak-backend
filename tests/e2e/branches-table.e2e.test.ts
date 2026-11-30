import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/platform/database/prisma';

// Inserta una sede con SQL directo, sin pasar por la API ni por Prisma.
const insertar = (kind: string, sunatCode: string | null) =>
  prisma.$executeRawUnsafe(
    `INSERT INTO "branches" ("id", "code", "name", "kind", "sunat_establishment_code", "updated_at")
     VALUES (gen_random_uuid(), 'E2E-TABLA', 'Sede e2e', $1::"branch_kind", $2, now())`,
    kind,
    sunatCode,
  );

describe('US-033: la tabla branches valida tipo y código SUNAT', () => {
  afterAll(async () => {
    await prisma.branch.deleteMany({ where: { code: 'E2E-TABLA' } });
    await prisma.$disconnect();
  });

  it('el seed dejó la sede OFICINA-PRINCIPAL con tipo OFICINA', async () => {
    const sede = await prisma.branch.findUniqueOrThrow({
      where: { code: 'OFICINA-PRINCIPAL' },
    });
    expect(sede.kind).toBe('OFICINA');
  });

  // Se comprueba el código SQLSTATE y no el texto, que cambia con lc_messages.
  it('rechaza un tipo que no es PLAYA ni OFICINA: enum branch_kind (22P02)', async () => {
    await expect(insertar('ALMACEN', null)).rejects.toThrow(/22P02/);
  });

  it('rechaza un código SUNAT que no son 4 dígitos: CHECK ck_branches_sunat_code (23514)', async () => {
    await expect(insertar('PLAYA', '12A4')).rejects.toThrow(/23514/);
  });

  it('acepta una sede sin código SUNAT', async () => {
    await expect(insertar('PLAYA', null)).resolves.toBe(1);
  });
});
