-- US-035: el código de ocupación SUNAT valida su formato y los sueldos no son
-- negativos. La tabla y la regla mínimo <= máximo (ck_positions_salary_range)
-- ya existen desde 20260708200637_add_branches_divisions_positions.
-- Antes de aplicarla, los datos deben cumplir las reglas (si no, falla):
--   SELECT sunat_occupation_code FROM positions
--     WHERE sunat_occupation_code !~ '^[0-9]{6}$';  -- ninguna fila
--   SELECT id FROM positions WHERE min_salary < 0 OR max_salary < 0;  -- ninguna fila
--
-- Reversión:
--   ALTER TABLE "positions" DROP CONSTRAINT "ck_positions_salary_nonnegative";
--   ALTER TABLE "positions" DROP CONSTRAINT "ck_positions_sunat_occupation_code";

-- Código de ocupación SUNAT: opcional, y si viene, 6 dígitos.
ALTER TABLE "positions" ADD CONSTRAINT "ck_positions_sunat_occupation_code"
    CHECK ("sunat_occupation_code" IS NULL OR "sunat_occupation_code" ~ '^[0-9]{6}$');

-- Banda salarial: opcional, y si viene, no negativa.
ALTER TABLE "positions" ADD CONSTRAINT "ck_positions_salary_nonnegative"
    CHECK (("min_salary" IS NULL OR "min_salary" >= 0)
       AND ("max_salary" IS NULL OR "max_salary" >= 0));