-- TASK-09: asignación vigente del colaborador (sede, división y puesto), la
-- cuenta de usuario de un colaborador y el jefe de cada división.
-- Resuelve D4 de docs/scrum/05 §5: la asignación vigente vive en employees;
-- el historial es US-024 y el contrato conserva su propia copia.
-- Todas las columnas son opcionales: las filas existentes quedan sin asignar.
-- ON DELETE RESTRICT: la API solo anula (soft delete); un borrado físico de
-- algo referenciado debe fallar, igual que en contracts.
--
-- Reversión:
--   DROP INDEX "ux_users_employee_id_active";
--   ALTER TABLE "users" DROP CONSTRAINT "users_employee_id_fkey";
--   ALTER TABLE "users" DROP COLUMN "employee_id";
--   ALTER TABLE "divisions" DROP CONSTRAINT "divisions_manager_employee_id_fkey";
--   ALTER TABLE "divisions" DROP COLUMN "manager_employee_id";
--   DROP INDEX "ix_employees_branch_id";
--   DROP INDEX "ix_employees_position_id";
--   DROP INDEX "ix_employees_division_id";
--   ALTER TABLE "employees" DROP CONSTRAINT "employees_branch_id_fkey";
--   ALTER TABLE "employees" DROP CONSTRAINT "employees_position_id_fkey";
--   ALTER TABLE "employees" DROP CONSTRAINT "employees_division_id_fkey";
--   ALTER TABLE "employees" DROP COLUMN "branch_id", DROP COLUMN "position_id", DROP COLUMN "division_id";

-- Asignación vigente del colaborador.
ALTER TABLE "employees"
    ADD COLUMN "division_id" UUID,
    ADD COLUMN "position_id" UUID,
    ADD COLUMN "branch_id"   UUID;

ALTER TABLE "employees" ADD CONSTRAINT "employees_division_id_fkey"
    FOREIGN KEY ("division_id") REFERENCES "divisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "employees" ADD CONSTRAINT "employees_position_id_fkey"
    FOREIGN KEY ("position_id") REFERENCES "positions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "employees" ADD CONSTRAINT "employees_branch_id_fkey"
    FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Postgres no indexa las FK. US-008b filtra por división, y anular una sede
-- o un puesto pregunta si algún colaborador los usa.
CREATE INDEX "ix_employees_division_id" ON "employees"("division_id");
CREATE INDEX "ix_employees_position_id" ON "employees"("position_id");
CREATE INDEX "ix_employees_branch_id"   ON "employees"("branch_id");

-- Jefe de la división (lo usa US-034).
ALTER TABLE "divisions" ADD COLUMN "manager_employee_id" UUID;
ALTER TABLE "divisions" ADD CONSTRAINT "divisions_manager_employee_id_fkey"
    FOREIGN KEY ("manager_employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Cuenta de usuario del colaborador (la usa US-087). Opcional: el
-- administrador del sistema no es colaborador.
ALTER TABLE "users" ADD COLUMN "employee_id" UUID;
ALTER TABLE "users" ADD CONSTRAINT "users_employee_id_fkey"
    FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Una sola cuenta viva por colaborador; anular la cuenta lo libera (la misma
-- regla que ux_users_email_active). Es parcial: no va en schema.prisma.
CREATE UNIQUE INDEX "ux_users_employee_id_active"
    ON "users"("employee_id") WHERE "deleted_at" IS NULL;