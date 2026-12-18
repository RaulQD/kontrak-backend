-- US-022: motivo del cese del colaborador.
-- D2: las causas del artículo 16 de la LPCL (D.S. 003-97-TR). OTRO exige detalle
--     (lo valida el dominio: el CHECK no lo repite para no atar el texto del error).
-- D3: el CHECK va en una sola dirección. Un CESADO puede no tener motivo: los
--     cesados anteriores a US-022 y los que traiga la importación del Excel.
--
-- Reversión:
--   ALTER TABLE "employees" DROP CONSTRAINT "ck_employees_termination_reason";
--   ALTER TABLE "employees" DROP COLUMN "termination_reason_detail", DROP COLUMN "termination_reason";
--   DROP TYPE "termination_reason";

CREATE TYPE "termination_reason" AS ENUM (
    'FALLECIMIENTO',
    'RENUNCIA',
    'TERMINO_CONTRATO_MODAL',
    'MUTUO_DISENSO',
    'INVALIDEZ_ABSOLUTA_PERMANENTE',
    'JUBILACION',
    'DESPIDO',
    'CAUSA_OBJETIVA',
    'NO_SUPERO_PERIODO_PRUEBA',
    'OTRO'
);

ALTER TABLE "employees"
    ADD COLUMN "termination_reason" "termination_reason",
    ADD COLUMN "termination_reason_detail" VARCHAR(300);

-- Solo un CESADO tiene motivo, y no hay detalle sin motivo.
ALTER TABLE "employees" ADD CONSTRAINT "ck_employees_termination_reason" CHECK (
    (termination_reason IS NULL OR status = 'CESADO')
    AND (termination_reason_detail IS NULL OR termination_reason IS NOT NULL)
);
