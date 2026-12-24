-- US-033: el tipo de sede pasa a enum y el código SUNAT valida su formato.
-- Antes de aplicarla, los datos deben cumplir las reglas (si no, falla):
--   SELECT DISTINCT kind FROM branches;  -- solo PLAYA u OFICINA
--   SELECT sunat_establishment_code FROM branches
--     WHERE sunat_establishment_code !~ '^[0-9]{4}$';  -- ninguna fila
--
-- Reversión:
--   ALTER TABLE "branches" DROP CONSTRAINT "ck_branches_sunat_code";
--   ALTER TABLE "branches" ALTER COLUMN "kind" DROP DEFAULT;
--   ALTER TABLE "branches" ALTER COLUMN "kind" TYPE VARCHAR(50) USING "kind"::text;
--   ALTER TABLE "branches" ALTER COLUMN "kind" SET DEFAULT 'PLAYA';
--   DROP TYPE "branch_kind";

CREATE TYPE "branch_kind" AS ENUM ('PLAYA', 'OFICINA');

-- El default de texto no se puede convertir solo: se quita y se vuelve a poner.
ALTER TABLE "branches" ALTER COLUMN "kind" DROP DEFAULT;
ALTER TABLE "branches" ALTER COLUMN "kind" TYPE "branch_kind" USING "kind"::"branch_kind";
ALTER TABLE "branches" ALTER COLUMN "kind" SET DEFAULT 'PLAYA';

-- Código de establecimiento SUNAT: opcional, y si viene, 4 dígitos.
ALTER TABLE "branches" ADD CONSTRAINT "ck_branches_sunat_code"
    CHECK ("sunat_establishment_code" IS NULL OR "sunat_establishment_code" ~ '^[0-9]{4}$');