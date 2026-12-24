# Resumen de avance del backend: Kontrak / Apparka HRIS

**Fecha de corte:** 2026-12-22 (US-022 mergeada: PR #65 a #68; por subir, el PR de documentación `doc/us-022-api` y los datos de demostración)
**Rama de referencia:** `develop` en `facc751` (merge del PR #68)
**Repositorio:** `kontrak-backend`

Este documento reúne lo que hemos hecho con Claude hasta ahora: historias terminadas, decisiones, convenciones, errores encontrados y lo que sigue. Sirve para retomar el trabajo sin releer las conversaciones.

---

## 1. Cómo trabajamos

- **Raul** implementa las historias, hace los commits y abre los PR.
- **Claude**:
  - arma el plan de cada historia y propone decisiones;
  - implementa primero en una copia de `develop` contra Postgres real y entrega una guía paso a paso con el código verificado;
  - revisa la implementación de Raul;
  - escribe `docs/api/*.md` y las carpetas de Postman (verificadas con newman);
  - copia los tests y los documentos al repo cuando se le pide, después de comprobar que la copia de Raul es igual a la de `develop` (o a la última versión entregada);
  - marca las casillas de las historias en `docs/scrum/06-sprints-etapas-0-2.md` después del merge.
- Claude **no hace commits**: entrega los comandos y Raul los ejecuta.
- **Verificación de cada PR:**
  - `pnpm type-check` sobre **cada commit**, no solo al final;
  - `pnpm lint`, `pnpm test` y `pnpm test:e2e`.
- Nunca se imprimen ni se copian secretos del `.env`.

---

## 2. Arquitectura y convenciones

### Stack
- Express 5 y TypeScript estricto, con `exactOptionalPropertyTypes`.
- Prisma 7 con `@prisma/adapter-pg`, y el cliente generado en `src/generated/prisma`.
- Zod 4 para validar, y Vitest con supertest para los tests.
- pnpm, ESLint y Prettier. En ESLint, `prettier/prettier` es error.

### Módulos (`docs/scrum/05` §2.1)
- Cada módulo tiene 4 capas: `domain`, `application`, `infrastructure` y `presentation`.
- `index.ts` es su **composition root** y su **única API pública**. Los módulos solo se importan entre sí por `index.ts`.
- Cada tabla tiene **un solo módulo dueño**. `shared` no conoce `platform` ni los módulos.
- **Los puertos son del consumidor.** Ejemplo: `IUbigeoReader` vive en `branches` y lo implementa el catálogo de ubigeo, que lo cumple por tipado estructural sin importar nada de `branches`.

### Módulo `organization`
Tiene 5 submódulos (`employer`, `branches`, `ubigeo`, `positions` y `divisions`) y un solo `organization/index.ts`, que arma cada submódulo y monta sus rutas. Desde US-034, `divisions` tiene CRUD completo y los puestos pueden pertenecer a una división (leen las divisiones con su propio puerto, `IPositionDivisionReader`, que cumple `PrismaDivisionRepository` dentro del mismo módulo).

Desde TASK-09 el router se arma con una **fábrica**, porque anular sedes y puestos necesita saber si hay colaboradores, y `organization` no puede importar `employees` (sería un ciclo). `app.ts` inyecta lo que exporta `employees`:

```ts
// src/app.ts
buildOrganizationRouter({ employeeUsage: employeeAssignments });

// organization/index.ts
export const buildOrganizationRouter = ({ employeeUsage }: OrganizationDeps): Router => {
  // ...sedes y puestos reciben employeeUsage en su DeleteXUseCase
  const router = Router();
  router.use('/employer', employerRouter);
  router.use('/branches', branchRouter);
  router.use('/ubigeo', ubigeoRouter);
  router.use('/positions', positionRouter);
  router.use('/divisions', divisionRouter); // US-034
  return router;
};
```

- Con US-034, `employeeUsage` también cumple `IDivisionEmployeesReader` (`findEmployees(ids)` para validar y nombrar al jefe, y `hasEmployeesInDivision(id)` para anular), y `organizationUnits` exporta `findDivisionsManagedBy(employeeId)`, que usa `employees` para no anular a un jefe (y usará US-008b).

- **Lo que exporta para otros módulos:** `buildOrganizationRouter`, `organizationUnits` (sedes, puestos y divisiones por id, también las inactivas y anuladas), `organizationEventHandlers` (US-022), `ubigeoExists` y `readEmployer`.
- Las rutas de cada submódulo son **relativas** (`'/'`, `'/:id'`). El prefijo lo pone `index.ts`.
- El nombre del parámetro de la ruta (`/:id`) debe ser el mismo que el del schema de Zod (`params: { id }`).

### Convenciones de la API
- **Errores:**
  - 401: sin token, o token inválido o revocado;
  - 403: falta el permiso;
  - 404: no existe o está anulado;
  - 409: conflicto (duplicado o en uso);
  - 422: validación.
- **Dos formatos de error:**
  - error de la aplicación: `{ success: false, message, code }`;
  - 422 del schema: `{ message: "Validation errors", errors: [{ field, message }] }`.
- **Auditoría atómica:** cada escritura llama a `writeAudit(tx, audit)` **dentro de la misma transacción**. `diffAuditValues` guarda solo los campos que cambiaron. Un PATCH o PUT sin cambios responde 200 sin escribir ni auditar.
- **Migraciones escritas a mano**, con la reversa en la cabecera. Se aplican con `pnpm prisma migrate deploy`; nunca con `migrate dev` ni `db push`.
- **Duplicados (P2002):** se identifican por el nombre del índice, leído de `meta.driverAdapterError.cause.originalMessage`, porque con el adaptador pg no viene `meta.target`.
- **Ids y fechas:** los genera la aplicación, no la base, porque la fila de auditoría necesita el id antes del INSERT. Se inyectan con un valor por defecto para poder fijarlos en los tests:
  ```ts
  private readonly newId: () => string = () => crypto.randomUUID(),
  private readonly clock: () => Date = () => new Date(),
  ```

### Eventos entre módulos (US-022)
- **Bus en proceso**, en `src/platform/events/event-bus.ts`: **uno por `buildApp`**, no global (los e2e llaman a `buildApp()` muchas veces y las suscripciones se sumarían).
- Los contratos de los eventos viven en `src/shared/events/integration-events.ts`, para que `auth` y `organization` los usen sin importar `employees`. Quien publica ve solo `IntegrationEventPublisher`.
- **Se publica después del commit.** La petición espera a los consumidores (comparten el actor y el `correlationId` de la auditoría), pero un consumidor que falla no revierte nada: queda en el log y la petición responde 200.
- **Sin outbox:** si el proceso se cae entre el commit y el `publish`, el evento se pierde. Las consultas para encontrar efectos pendientes están en `docs/api/events.md`.
- `employees` arma su router con una fábrica, `buildEmployeesRouter({ events })`, como `organization`.
- **Regla del puerto del repositorio:** un método va en el puerto de un módulo solo si lo usa un caso de uso de ese mismo módulo. `findEmployeeId` está en la clase `PrismaUserRepository` y no en `IUserRepository`, porque lo usa `employees`; `findByEmployeeId` y `deactivate` sí están en el puerto, porque los usa el consumidor de `auth`.

### Soft delete y `deletedAt: null`
Anular pone la fecha en `deleted_at`, sin borrar la fila. Así se conserva el rastro legal y la auditoría, y no se rompen las FK con los contratos. Prisma no oculta los anulados por sí solo.

| Dónde | ¿Lleva `deletedAt: null`? | Por qué |
|---|---|---|
| `list`, `findById` | Sí | El anulado no aparece y responde 404 |
| `where` de `update` y `softDelete` | Sí | Si otra petición lo anuló entre medio, da P2025 y responde 404 |
| `findNameOwner` / `findCodeOwner` | **No** | Un nombre o código anulado sigue ocupado |
| `isInUse` (contratos) | **No** | Los contratos en cualquier estado son rastro legal |
| `existsInBranch` / `existsInPosition` (colaboradores) | Sí, del colaborador | Un colaborador anulado no bloquea; uno cesado sí (TASK-09, D9) |

### Trampas de TypeScript que ya nos pasaron
- **`exactOptionalPropertyTypes`:**
  - un `Partial<T>` no acepta `undefined`, pero Zod produce `campo?: T | undefined`. Usar `{ [K in keyof T]?: T[K] | undefined }`.
  - si un filtro se tipa `string` donde Prisma espera un enum, el error dice "Consider adding 'undefined'", pero la causa real es el tipo. Usar el tipo del dominio (`SctrRiskLevel`).
- **`noUncheckedIndexedAccess` no está activo:** `const [a, b] = s.split('.')` puede dejar `b` en `undefined` sin que TypeScript avise. Usar valores por defecto: `const [a = '0', b = ''] = ...`.
- **Imports basura del autocompletado:** han aparecido `node:repl`, `zod/v4/locales/id.cjs`, `startsWith` de zod y `match` de `assert`. Lint los marca como warnings; quitarlos antes del PR.

### Zona horaria
`@prisma/adapter-pg` enviaba las fechas sin zona horaria, y con la sesión en America/Lima los `timestamptz` quedaban 5 horas adelantados.
- **Arreglo de código (#48):** en `src/platform/database/prisma.ts`, `new PrismaPg({ connectionString, options: '-c timezone=UTC' })`.
- **Arreglo de datos, una vez por base** (desarrollo y `kontrak_test`):
  ```sql
  UPDATE legal_parameters SET valid_from = valid_from - interval '5 hours', valid_to = valid_to - interval '5 hours';
  ```

---

## 3. Permisos y roles

- **Catálogo:** `src/shared/constants/permissions.ts`, cada permiso con `code`, `label` y `description`.
- **Cuándo se calculan:** los códigos viajan en el JWT (el access token dura 15 min) y se recalculan en el login y en cada refresh.
- **Unión de roles:** un usuario puede tener varios roles (`user_roles`) y sus permisos efectivos son la unión de todos.
  - Si se **agrega** un rol, conserva los permisos de los roles que ya tenía.
  - Si se **reemplaza**, pierde los del rol anterior.
  - Recomendación: EMPLOYEE como rol base.
- **Efecto inmediato:** para que un cambio de permisos aplique de inmediato hay que cerrar las sesiones con `DELETE /api/users/:id/sessions`.
- **Organización:**

| Permiso | HR_ADMIN | HR_ANALYST | MANAGER | EMPLOYEE |
|---|:---:|:---:|:---:|:---:|
| `organizacion:leer` | ✓ | ✓ | ✓ | — |
| `organizacion:crear` | ✓ | — | — | — |
| `organizacion:editar` | ✓ | — | — | — |
| `organizacion:anular` | ✓ | — | — | — |

  SUPER_ADMIN los tiene todos. El catálogo de ubigeo no pide permiso: basta con estar autenticado.
- **Limpieza que se hizo una vez:** el seed tenía `organizacion:eliminar` y el catálogo `anular`.
  ```sql
  DELETE FROM role_permissions WHERE permission_id IN (SELECT id FROM permissions WHERE code = 'organizacion:eliminar');
  DELETE FROM permissions WHERE code = 'organizacion:eliminar';
  ```

---

## 4. Historias terminadas

### US-031 · Datos del empleador (PR #47 y #48). DoD 9/9
- **Para qué existe:** es la fuente única de los datos de la empresa (RUC, razón social, representante legal) para plantillas y documentos. No es multitenant: el cliente tiene una sola empresa con un solo RUC. Dos empleadores serían multitenant, que está fuera de alcance.
- **Modelo:** una sola fila (`id = 1`), creada por el seed (de solo alta). Por la API solo hay `GET` y `PUT /api/organization/employer`. Si cambia el empleador, se edita esa fila; los contratos guardan su propia copia en `generation_snapshot`.
- **Para otros módulos:** `readEmployer()` se exporta desde `organization/index.ts`.
- **Errores que se corrigieron en la revisión:**
  - la regex del RUC invertida, y `ruc[0]` en lugar de `ruc[10]`;
  - `isValidRuc` sin llamarse;
  - campos duplicados y `trim` faltantes;
  - un `await` faltante;
  - el schema de Prisma con `Char` y `Timestamp` donde la migración tenía `VarChar` y `Timestamptz`.

### US-033 · Sedes (PR #49 y #50). DoD 4/4
- **Decisiones:**
  - **D1.** `code` es único en toda la tabla, también contra las sedes anuladas (`branches_code_key`).
  - **D2.** `kind` es el enum `branch_kind` (`PLAYA`, `OFICINA`); además, `ck_branches_sunat_code` exige 4 dígitos.
  - **D3.** `code` se guarda sin espacios a los lados y en mayúsculas, con el patrón `^[A-Z0-9-]{1,20}$`.
  - **D4.** La edición usa `PATCH`.
  - **D5.** `DELETE` es un soft delete y se bloquea si algún contrato usa la sede. Desde TASK-09 (PR #57) cuentan también los colaboradores.
- **Seed:** sedes y empleador son de solo alta (`update: {}`).
- **Lección:** el PR #49 salió sin `seed.ts` y ese commit no pasaba el type-check; lo arregló el #50. Desde entonces se corre `pnpm type-check` en cada commit.

### US-029 · Catálogo de ubigeo en cascada (PR #52). DoD 7/7
- **Rutas** (solo piden login; `Cache-Control: private, max-age=86400` en las respuestas 200):
  - `GET /api/organization/ubigeo/departments`
  - `GET /api/organization/ubigeo/departments/:departmentId/provinces`
  - `GET /api/organization/ubigeo/provinces/:provinceId/districts`
- **Datos:** los códigos INEI son jerárquicos (`DDPPdd`), así que departamento y provincia salen del prefijo del distrito.
  - Hay 25 departamentos, 10 provincias en Lima y 43 distritos en la provincia de Lima.
  - Se ordena con `Intl.Collator('es')`, porque con la collation `C.UTF-8` ÁNCASH quedaba al final.
- **Errores:** 404 si el departamento o la provincia no existe; 422 si el código no tiene 2 o 4 dígitos.
- **Reutilización:** el catálogo implementa `exists()`, y sedes lo usa en lugar de su propio lector, que se borró. Desde TASK-09, `employees` usa `ubigeoExists` y su `PrismaUbigeoReader` también se borró (conserva su puerto `IUbigeoReader`).
- **Front:** tres selects en cascada. Solo se guarda el código del distrito en `ubigeoId`; `address` lleva solo la calle. La columna `ubigeo_id` se queda en `employees` y `branches`.
- **Documentación y Postman:** `docs/api/organization.md` y la carpeta 11 (12 requests, 39 aserciones).
- **Pendiente opcional:** nombres con errores en ubigeo (`infrastructure/pertenence`, `domain/error/ubige-error.ts`, `application/ports`, `ProvinceNotFound`). Se renombran desde VS Code para que se actualicen los imports.

### US-035 · Puestos con nivel de riesgo SCTR (PR #53 y #54). DoD 4/4
**Para qué sirven los puestos.** Son un catálogo de cargos (`CAJERO`, `ANFITRION(A)`…), no una fila por empleado.
- Deciden quién entra al **SCTR** (US-018 y US-019).
- El **contrato** exige el puesto.
- Desde TASK-09 son la **asignación actual del colaborador**.
- Alimentan el historial laboral (US-024).
- Dan el código de ocupación **SUNAT** para T-Registro y PLAME (US-071).
- Ordenan las variantes de nombre del Excel (US-036).

**Decisiones**

| | Decisión |
|---|---|
| D1 | `name` es único también contra los anulados. Se normaliza: sin espacios a los lados, uno solo entre palabras y en mayúsculas |
| D2 | `code` lo genera el servidor con `positionCode()`, que está en `positions/domain/position-code.ts` y también lo usa el seed. No se acepta en el body y no cambia al renombrar |
| D3 | `divisionId` queda fuera hasta US-034 |
| D4 | Los sueldos salen como texto con 2 decimales (`"1500.00"`) y entran como número o texto. **Es la convención para todo el dinero** |
| D5 | Las restricciones en la base son `ck_positions_salary_range` (ya existía), `ck_positions_sunat_occupation_code` (6 dígitos) y `ck_positions_salary_nonnegative` |
| D6 | El `DELETE` es un soft delete y responde 409 si algún contrato usa el puesto (desde TASK-09, también si lo usa un colaborador) |
| D7 | `seedPositions` es de solo alta (`update: {}`), así que volver a correr el seed no pisa lo editado |
| D8 | `requiresSctr` y `sctrRiskLevel` son independientes. `isActive` no se expone (es de US-038) |
| D9 | La edición usa `PATCH`. El listado acepta `page`, `limit` (máximo 100), `search`, `sctrRiskLevel` y `requiresSctr`, y se ordena por nombre |

- **PR #53:** la migración `20261130120000_puestos_ocupacion_sunat_y_sueldos`, el seed de solo alta y `tests/e2e/positions-table.e2e.test.ts`.
- **PR #54:** el CRUD en `organization/positions/`, `docs/api/organization.md` y la carpeta 12 de Postman.
- **Limitación documentada:** el Excel heredado de SCTR (`/api/excel/download-sctr`) sigue leyendo la constante `SCTR_RISK_LEVELS` del código hasta US-019. Editar el riesgo por la API no cambia ese reporte.
- **Bugs que encontraron los tests:**
  1. el schema usaba `positionId` y la ruta `/:id`, así que todo `GET`, `PATCH` y `DELETE` con id respondía 422;
  2. `split('.')` sin valor por defecto, así que un sueldo sin decimales causaba un error 500;
  3. `findNameOwner` tenía `deletedAt: null`, así que no detectaba los nombres anulados;
  4. faltaba el tope de 200 caracteres del nombre;
  5. el mensaje decía `'Se registro el puesto.'`.
- **Recomendaciones menores (no bloquean):**
  - en `positions.repository.ts`, `update`: agregar `deletedAt: null` al `where`. Protege de una edición que llegue mientras otra petición anula el puesto;
  - en `validate()`, sacar del `for` la comparación del rango de sueldos (hoy corre dos veces, sin efecto en el resultado).

### TASK-09 · Vínculos del colaborador con la organización (PR #55 a #58). DoD 6/6
**Qué resuelve.** Antes un colaborador solo llegaba a su sede, puesto y división por un contrato. Ahora tiene una asignación vigente propia, que necesitan US-008b (alcance por división), US-022 (cese) y US-087 (cuenta de usuario).

**Entrega**
- **PR #55 · migración** `20261207120000_vinculos_colaborador_organizacion`, con la reversa en la cabecera:
  - `employees.branch_id`, `position_id` y `division_id`, con FK `ON DELETE RESTRICT` e índices `ix_employees_*`;
  - `divisions.manager_employee_id` (FK `RESTRICT`, sin unicidad);
  - `users.employee_id` (FK `RESTRICT`) con el índice único **parcial** `ux_users_employee_id_active` (`WHERE deleted_at IS NULL`). Vive solo en la migración, como los demás índices parciales;
  - `tests/e2e/employee-assignment-table.e2e.test.ts` (11 tests).
- **PR #56 · asignación en `employees`:**
  - `branchId`, `positionId` y `divisionId` en el `POST` y el `PATCH` (en el `PATCH`, `null` quita la asignación);
  - la respuesta trae `branch`, `position` y `division` como `{ id, name }` o `null`, sin los ids sueltos;
  - el puerto `IOrganizationReader` (de `employees`) lo cumple `organizationUnits`; `application/assignment.ts` valida y carga los nombres;
  - `tests/e2e/employees-assignment.e2e.test.ts` (14 tests) y los unitarios de entidad, DTO, casos de uso y `assignment.test.ts`.
- **PR #57 · sedes y puestos en uso cuentan a los colaboradores:**
  - puertos `IBranchEmployeesReader` e `IPositionEmployeesReader` en `organization`;
  - `existsInBranch` y `existsInPosition` en el repositorio de `employees`, expuestos por `employeeAssignments` en `employees/index.ts`;
  - `DeleteBranchUseCase` y `DeletePositionUseCase` preguntan primero por contratos y después por colaboradores (`||`, se corta en el primero);
  - el mensaje del 409: «La sede tiene contratos o colaboradores asociados: no se puede anular» (igual para el puesto);
  - `tests/e2e/organization-in-use-employees.e2e.test.ts` (6 tests).
- **PR #58 · documentación:** sección «Asignación vigente» en `docs/api/employees.md`, reglas del 409 y tabla de exports en `docs/api/organization.md`, y la carpeta 13 de Postman (23 requests).

**Decisiones**

| | Decisión |
|---|---|
| D1 | FKs `ON DELETE RESTRICT` e índices `ix_employees_*` |
| D2 | Una sede, puesto o división **anulada** cuenta como inexistente; una con `is_active = false`, como inactiva. Las dos responden 422 |
| D3 | Solo se valida el id que cambia: un `PATCH` que no toca la sede no falla porque la sede actual se haya desactivado |
| D4 | `null` en el `PATCH` quita la asignación |
| D5 | La salida es `{ id, name }` o `null` (`branch`, `position`, `division`), sin ids planos |
| D6 | Un solo puerto `IOrganizationReader.findUnits(kind, ids)` para los tres tipos |
| D7 | `users.employee_id` es único solo entre cuentas vivas (índice parcial) |
| D8 | `divisions.manager_employee_id` no es único: una persona puede dirigir varias divisiones |
| D9 | «En uso» cuenta los colaboradores no anulados, vigentes y cesados |
| D10 | `buildOrganizationRouter({ employeeUsage })`, inyectado desde `app.ts` para no crear un ciclo |
| D11 | `ubigeoExists` lo exporta `organization`; `employees` borra su lector propio |
| D12 | La auditoría guarda los ids, no los nombres |

- **Ids en minúsculas:** la entidad los normaliza al crear y en `withPatch`, y el caso de uso copia el id normalizado al patch, para que la auditoría y la comparación de cambios usen el mismo valor.
- **Front:** la ficha del colaborador lleva los selects de sede y puesto, que se llenan con `GET /api/organization/branches` y `/positions`. El de división queda fuera hasta US-034, aunque la API ya acepta `divisionId`.

**Lecciones**
- **Un campo de más en `schema.prisma`** (`employeeId` dentro de `Division`) pasó el type-check pero rompió el seed con «column divisions.employeeId does not exist». Si `schema.prisma` no coincide con la migración, se nota al correr el seed o los e2e, y el cliente generado sigue viejo hasta volver a correr `prisma generate`.
- **Un test débil:** con UUIDs de solo dígitos, `toLowerCase()` no cambia nada, así que el test no detectaba que faltaba normalizar en `withPatch`. Desde entonces los tests de ids usan letras, y se comprueba que el test falla al quitar el código que prueba.
- **Postman:** la carpeta 7 cierra las sesiones de HR_ANALYST. La corrida completa con newman se hace sin ella y después se corren aparte la 1 y la 7.
- **Windows:** `git apply` en la carpeta del repo avisa «unable to unlink», pero aplica el parche. `env.test.ts` puede pasar el límite de 5 s de Vitest (lanza `tsx` con `spawnSync`); se arregla con `{ timeout: 20_000 }`.
- **`depcruise`** sigue pendiente de TASK-04, como en el resto de los tickets.

**Pendientes menores (no bloquean):**
- un comentario duplicado y cortado en `employees/index.ts`;
- en `schema.prisma`, `User.employeeId` sin un comentario que remita al índice parcial de la migración.

---

## 5. Sprint 5 (planificado del 11/01 al 22/01): en curso

Orden en `06`: **US-034** (divisiones con jefe, 3 pts) → **US-008b** (alcance por división, 2 pts) → **US-022** (cese con efectos). En la práctica se hizo **US-034 → US-022 → US-008b**, porque US-008b depende del árbol de jefatura que falta confirmar con RR. HH. (más abajo).

| Ticket | Pts | Estado |
|---|---|---|
| US-034 · Divisiones con jefe | 3 | ✓ (PR #60 a #63; la casilla del jefe cesado, con US-022) |
| US-022 · Cese de colaborador | 3 | ✓ salvo la respuesta de RR. HH. sobre ceses con fecha futura (P-01) |
| US-008b · Alcance por división | 2 | Pendiente de las respuestas de RR. HH. (P-05 a P-12) |

### US-034 · Divisiones con jefe (PR #60 a #63). DoD 4/4

La casilla «el caso del jefe cesado» se cerró con US-022 (D10). El plan está en `US-034-plan-de-implementacion.md` (entregado en el chat).

| PR | Contenido | Estado |
|---|---|---|
| #60 | Lectura, alta y edición (`GET`, `GET /:id`, `POST`, `PATCH`), `findRefs` en `employees` y seed de solo alta | Mergeado |
| #61 | Anular (`DELETE`) con «en uso» y el 409 al anular a un colaborador que es jefe (D9) | Mergeado |
| #62 | Puestos con división (D12) | Mergeado |
| #63 | `docs/api/organization.md`, `docs/api/employees.md` y la carpeta 14 de Postman (Claude) | Mergeado |

**Decisiones (todas confirmadas)**

| | Decisión |
|---|---|
| D1 | Sin migración: la tabla ya tiene `divisions_code_key` y `manager_employee_id` |
| D2 | El código como en sedes: mayúsculas, `^[A-Z0-9-]{1,20}$`, único también contra las anuladas, editable por `PATCH` |
| D3 | El nombre no es único |
| D4 | El jefe tiene que estar `ACTIVO` (anulado = no existe; los demás estados, 422), y **solo se valida cuando cambia**. `null` quita al jefe |
| D5 | El jefe no tiene que pertenecer a la división que dirige; una persona puede dirigir varias |
| D6 | Salida `manager: { id, fullName } \| null`, sin `managerEmployeeId` suelto; `fullName` con `buildFullName` |
| D7 | «En uso» si la usan contratos (cualquier estado), colaboradores no anulados (vigentes y cesados) o puestos no anulados |
| D8 | `organization` lee a los colaboradores con su puerto `IDivisionEmployeesReader`, que cumple `employeeAssignments` y conecta `app.ts` |
| D9 | Anular a un colaborador que es jefe de una división vigente responde 409. `organizationUnits.findDivisionsManagedBy` lo reusará US-008b |
| D10 | El jefe cesado queda sin división en US-022, con el evento `EmployeeTerminated` |
| D11 | `seedDivisions` pasa a solo alta (`update: {}`) |
| D12 | Los puestos aceptan `divisionId` (la D3 de US-035 lo había dejado para esta historia) |
| D13 | Auditoría con `entityType: 'divisions'` y el jefe por id |
| D14 | Listado con `page`, `limit` (hasta 100) y `search` (código o nombre), ordenado por código |
| D15 | Anular no se deshace por la API: el front confirma antes de anular, la recuperación es por SQL y la ruta queda como US-090 |

**PR #60, cómo quedó**
- Submódulo completo en `organization/divisions/`. `application/manager.ts` tiene `assertManagerAssignable` y `loadManagers`, que nombra a los jefes de toda una página con una sola consulta y sin ids repetidos.
- `employees`: `findRefs(ids)` en el repositorio (método de la clase, no del puerto) y `findEmployees` en `employeeAssignments`.
- Tests: `tests/helpers/division-fakes.ts`, 4 archivos unitarios (37 tests) y `tests/e2e/organization-divisions.e2e.test.ts` (46 tests; los colaboradores se crean con Prisma, DNIs `640000xx`, apellido `E2E-DIVISIONES`).
- Verificación: `type-check`, Prettier y `lint` limpios; unitarios 46 archivos y 386 tests; e2e 20 archivos y 320 tests, sin dejar filas.
- En el mismo PR entró el renombre de `branches/application/port/branch.repository.port.ts` a `branch.port.ts` (sin cambios de contenido). No pudo ir en un commit propio porque `organization/index.ts` tenía los dos cambios.
- Opcional: el controlador se llama `presentation/controller/divison.controller.ts` (con un error de tipeo en el nombre).

**Lo que encontró la revisión del PR #60** (todo corregido):
1. En el schema del `PATCH` decía `Param:` en vez de `params:`, así que todo `PATCH` respondía 422.
2. A la ruta del `PATCH` le faltaba `controller.update`.
3. El DTO devolvía las fechas como `Date`. Por HTTP se ven igual, pero los demás DTO devuelven texto ISO y los tests lo esperan.
4. A `page` y `limit` les faltaba `.int()`: `?page=1.5` respondía 200. Se agregó un e2e para ese caso.
5. Al mover el controlador de carpeta quedó un import roto en `organization/index.ts`: `type-check` fallaba.
6. Faltaban comas de Prettier y había mensajes con errores de tipeo.

**PR #61 y #62, cómo quedaron**
- `DeleteDivisionUseCase`: contratos y puestos primero (`isInUse`), y solo si no está en uso pregunta a `employees` (`||` con corte). En `employees`, `existsInDivision`, el puerto `IOrganizationReader.findDivisionsManagedBy` y `EmployeeManagesDivisionError` (409, nombra todas las divisiones que dirige).
- Puestos: `application/division.ts` con `assertDivisionAssignable` y `loadDivisionNames`; el DTO saca `divisionId` y pone `division`. Se corrigió de paso el `Omit` de `'canocicalName'` en el mapper (error de tipeo).
- Tests nuevos: `delete-division.use-case.test.ts`, `divisions.repository.test.ts` (relanza todo error que no sea P2025), los de D9 en `delete-employee.use-case.test.ts`, y los e2e `organization-divisions-in-use.e2e.test.ts` (12) y `organization-positions-division.e2e.test.ts` (9).

**Lo que encontró la revisión de los PR #61 y #62** (todo corregido):
1. `DeleteDivisionUseCase` guardaba las dos consultas en constantes, así que siempre consultaba a `employees`. Es el mismo error del PR 3 de TASK-09: con `await` en constantes no hay corte; el `||` tiene que envolver los `await`.
2. `softDelete` de divisiones no relanzaba los errores que no eran P2025: si fallaba la transacción, la API respondía 200 «División anulada» sin anular. Ningún test lo veía; se agregó `divisions.repository.test.ts`.
3. La entidad de puestos no pasaba `divisionId` a minúsculas: un id en mayúsculas no pasaba el patrón de UUID (que solo acepta minúsculas) y respondía 422.
4. Faltaban un `;` y una `,` de Prettier.

**Lecciones**
- Los 9 e2e del `PATCH` detectaron los errores 1 y 2 del PR #60, que el type-check no ve: una clave mal escrita en un schema de Zod compila igual.
- Mover archivos de carpeta rompe imports que no se ven hasta correr `type-check`: correrlo antes de pedir la revisión.
- Un `catch` que solo traduce un caso tiene que relanzar el resto. Los e2e no lo detectan porque la base no falla; hace falta un test unitario con un Prisma que falle.
- Los ids que se comparan o se validan con un patrón se normalizan a minúsculas en la entidad, en `create` y en `withPatch`. Ya pasó en TASK-09, en el jefe de división y en la división del puesto.
- La regla del corte con `||` ya se olvidó dos veces: conviene recordarla en la revisión de cada caso de uso de anular.

**Postman, carpeta 14** (`14. Organización · divisiones (US-034)`): 33 requests y 60 aserciones. Crea dos colaboradores y dos divisiones por corrida, prueba el jefe, los 403/409/422, un puesto con división, la anulación bloqueada por ese puesto y el 409 al anular a un jefe, y al final lo anula todo. Los colaboradores llevan el apellido materno `POSTMAN`.

### US-022 · Cese de colaborador (PR #65 a #68). DoD 4/5

La casilla que falta es la respuesta de RR. HH. sobre los ceses con fecha futura (P-01 de `docs/preguntas-rrhh.md`); está implementado el «no» por defecto. El plan está en `US-022-plan-de-implementacion.md` y las guías de los PR 1 a 3 en `US-022-PR1-guia.md` a `US-022-PR3-guia.md` (entregados en el chat).

| PR | Contenido | Estado |
|---|---|---|
| #65 | El cese sin evento: migración `20261216120000_motivo_de_cese`, `Employee.terminate()`, `TerminateEmployeeUseCase`, `POST /api/employees/:id/termination` y el 403 del `PATCH` a los campos del cese | Mergeado |
| #66 | La tilde de «Se registró el cese…», que llegó después del merge del #65 | Mergeado |
| #67 | `platform/events`, el evento `EmployeeTerminated` y el consumidor de `auth` (desactiva la cuenta y revoca las sesiones) | Mergeado |
| #68 | El consumidor de `organization` (el jefe cesado deja sus divisiones), el arreglo de `env.test.ts` en Windows y la documentación de Claude: `docs/api/employees.md`, `docs/api/events.md`, `docs/api/organization.md` y la carpeta 15 de Postman | Mergeado |
| `doc/us-022-api` | `docs/preguntas-rrhh.md`, el bloque de entrega de `06` y este resumen (Claude) | Por mergear. El primer commit (`6907a6a`) trajo solo este resumen: `docs/preguntas-rrhh.md` y el cambio de `06` van en un segundo commit |

**Decisiones (todas confirmadas)**

| | Decisión |
|---|---|
| D1 | Ruta propia, `POST /api/employees/:id/termination`, con `colaborador:cesar`; responde 200 con la ficha |
| D2 | Motivos del art. 16 de la LPCL: `FALLECIMIENTO`, `RENUNCIA`, `TERMINO_CONTRATO_MODAL`, `MUTUO_DISENSO`, `INVALIDEZ_ABSOLUTA_PERMANENTE`, `JUBILACION`, `DESPIDO`, `CAUSA_OBJETIVA`, `NO_SUPERO_PERIODO_PRUEBA` y `OTRO`. `DESPIDO` sin «justa causa»: eso lo decide un juez. Con `OTRO`, el detalle es obligatorio |
| D3 | Enum `termination_reason`, dos columnas y el CHECK `ck_employees_termination_reason` en una sola dirección: hay motivo solo si está `CESADO` (ya hay cesados sin motivo) |
| D4 | La fecha no puede ser anterior al ingreso ni posterior a **hoy en Lima** (`todayInLima`, con reloj inyectado) |
| D5 | Se cesa desde cualquier estado menos `CESADO` (409 con la fecha del cese anterior). El `UPDATE` filtra `status <> 'CESADO'`: de dos ceses a la vez, el segundo da 409 y sale un solo evento |
| D6 | Nadie registra su propio cese (403). `employees` pregunta a `auth` con `userEmployeeLinks.findEmployeeIdOfUser` |
| D7 | Auditoría `UPDATE` con los cuatro campos del cese, antes y después |
| D8 | Bus genérico y tipado, uno por `buildApp`; `publish` usa `allSettled`, nunca lanza, registra cada fallo y entrega el payload congelado |
| D9 | El contrato del evento vive en `shared/events`. Payload `{ employeeId, terminationDate, reason, occurredAt }`, sin el detalle |
| D10 | Se publica después del commit; la respuesta espera a los consumidores, pero responde 200 aunque fallen |
| D11 | Consumidor de `auth`: desactiva la cuenta, marca `tokensRevokedAt`, revoca los refresh tokens y audita `users`, en una transacción. Sin cuenta o ya inactiva, no hace nada. Es la primera auditoría de `auth` |
| D12 | Consumidor de `organization`: quita al cesado como jefe de sus divisiones vigentes, una fila de auditoría por división, con el `UPDATE` filtrado por el jefe actual |
| D13 | `terminationReason` lo ve quien lee fichas; `terminationReasonDetail` es sensible (`colaborador:leer_sensible`) |
| D14 | `buildEmployeesRouter({ events })`: el router de `employees` pasa a ser una fábrica |
| D15 | El `PATCH` responde 403 a `status`, `terminationDate`, `terminationReason` y `terminationReasonDetail`, con un mensaje para el usuario final que no nombra la ruta: *«El estado y los datos del cese no se editan en la ficha: el cese se registra aparte»* |

**Cómo quedó**
- `src/shared/utils/lima-date.ts` (`todayInLima`, con `Intl` y `America/Lima`), los errores del dominio (`EmployeeAlreadyTerminatedError` 409, `FutureTerminationDateError` 422, `SelfTerminationError` 403) y `terminationReasonDetail` en `SENSITIVE_READ_FIELDS`.
- `auth`: `IUserRepository.findByEmployeeId` y `deactivate`, `DeactivateEmployeeUserUseCase` y `authEventHandlers`. `organization`: `findManagedBy` y `clearManager` pasaron a `IDivisionRepository`, `ClearTerminatedManagerUseCase` y `organizationEventHandlers`. `app.ts` suscribe los dos como `auth.deactivateEmployeeUser` y `organization.clearTerminatedManager`.
- Prueba manual del PR #67: el token de un EMPLOYEE respondía 403 en una ruta de RR. HH.; después del cese, 401 *«La sesión fue cerrada. Inicia sesión nuevamente»*, y el login, 403 *«La cuenta está desactivada»*. Las filas de auditoría de `employees` y `users` comparten el `correlation_id`.
- Tests nuevos: `event-bus.test.ts`, `lima-date.test.ts`, `terminate-employee.use-case.test.ts`, `deactivate-employee-user.use-case.test.ts`, `clear-terminated-manager.use-case.test.ts`, los de `terminate` en la entidad y los repositorios, y `tests/e2e/employees-termination.e2e.test.ts` (DNIs y apellido propios del archivo).

**Lo que encontró la revisión** (todo corregido):
1. PR #65: el mensaje de éxito quedó sin tilde, y para que pasara el e2e se cambió el test en vez del controlador. El arreglo llegó a la rama después del merge, así que hizo falta el PR #66.
2. PR #65 y #67: faltaban saltos de línea finales y comas de Prettier.
3. PR #67: `IntegrationEventPublisher` estaba declarado dos veces. Con `interface`, TypeScript fusiona las dos declaraciones y no avisa; se quitó en el PR #68.
4. PR #68: `clearManager` hacía `cleared = 1` en vez de `cleared += 1`. El test del repositorio usaba una sola división y no lo veía; ahora usa dos y espera 2.
5. `src/platform/config/env.test.ts` fallaba en Windows: una variable de entorno con valor vacío no llega al proceso hijo, y `dotenv` la completaba desde el `.env`. El test ahora apunta `DOTENV_CONFIG_PATH` a un archivo que no existe y borra la variable cuando prueba que falta.
6. Un e2e de concurrencia de Claude, con `Promise.all`, seguía en verde aunque se quitara el filtro `status <> 'CESADO'`. Se reemplazó por uno determinista que reproduce la lectura vieja.

**Lecciones**
- Los mensajes de error los lee una persona de RR. HH. en el front: no nombran rutas ni detalles técnicos.
- Si un test falla por un texto, primero ver cuál de los dos está mal; el test suele ser la especificación.
- Después del merge, un commit nuevo en la rama no llega a `develop`: hace falta otro PR.
- Un contador probado con un solo elemento no distingue `=` de `+=`: probar con dos.
- Las carreras se prueban reproduciendo el orden a mano, no con `Promise.all`, que casi siempre termina en el mismo orden.
- Para matar el servidor de desarrollo: `pkill -f "src/index.ts"`. Con `"tsx src/index.ts"` queda vivo el proceso hijo, que sigue escuchando en el 3000.

**Postman, carpeta 15** (`15. Colaboradores · cese (US-022)`): 21 requests y 39 aserciones. Crea un colaborador, un jefe y una división con códigos únicos por corrida; prueba los 401, 403, 404, 409 y 422, el cese con el detalle recortado, que HR_ANALYST ve el motivo sin el detalle, el cese del jefe con la división que queda sin jefe y el 422 al volver a asignarlo, y al final lo anula todo. Las fechas se calculan en hora de Lima.

### Datos de demostración (`tests/manual/demo-data.ts`, 2026-12-22)

Un seed aparte para la base de **desarrollo**, para probar el front y los listados con un volumen parecido al real. No es una historia del backlog: es un chore. Rama sugerida: `chore/demo-data`.

- **Qué carga:**
  - 10 sedes además de `OFICINA-PRINCIPAL`: 9 playas activas (Miraflores, Surco, San Isidro, San Miguel, Jesús María, La Molina, Callao, Arequipa y Trujillo) y `PLAYA-BRENA`, inactiva;
  - 10 divisiones: `ESTACIONAMIENTOS` (la del seed), Valet parking, Monitoreo y CCTV, Mantenimiento, Comercial, Administración, Gestión humana, Tecnología y SSOMA, cada una con su jefe `ACTIVO`, y `EVENTOS`, inactiva y sin jefe;
  - 28 puestos con su división: 24 que ya crea el seed y 4 nuevos (CONTADOR GENERAL, ANALISTA CONTABLE, JEFE DE GESTION HUMANA y ANALISTA DE GESTION HUMANA);
  - 70 colaboradores `DEMO-001` a `DEMO-070`, cada uno con sede, puesto y la división de su puesto. Hay 20 en la oficina y 50 en las playas. Por estado: 60 `ACTIVO`, 3 `VACACIONES`, 1 `SUSPENDIDO`, 1 `SUBSIDIADO` y 5 `CESADO`, cada cesado con un motivo distinto. La ficha va completa, con 2 carnés de extranjería y 1 PTP.
- **Cuentas vinculadas** (`users.employee_id`), para probar «mi ficha» y el alcance del jefe en US-008b:
  - `manager@kontrak.local` → DEMO-025, jefe de Valet parking (6 colaboradores en 4 sedes);
  - `employee@kontrak.local` → DEMO-026, un valet de esa división.

  Solo se cambia el vínculo: la contraseña, los roles y si la cuenta está activa siguen siendo cosa de `dev-data`.
- **Orden:** `pnpm prisma migrate deploy` → `pnpm seed` → `pnpm tsx tests/manual/dev-data.ts` → `pnpm tsx tests/manual/demo-data.ts`. **`pnpm seed` no lo corre.** Sin `dev-data`, avisa que no encontró las cuentas y sigue con lo demás.
- **Cómo se comporta:**
  - se puede correr varias veces: actualiza por código (sedes, divisiones y colaboradores) y por nombre (puestos), no borra nada, y los colaboradores conservan su id;
  - va todo en una transacción;
  - escribe directo con Prisma, como `dev-data`, así que no deja auditoría;
  - se niega a correr en producción y en bases `*_test`;
  - toca dos cosas del seed: el jefe de `ESTACIONAMIENTOS`, y la división de los 24 puestos, solo si no tenían ninguna.
- **Datos inventados:** DNIs `982000NN`, correos `@demo.kontrak.local`, correos personales `@example.com`. Ningún nombre lleva «QUISPE» ni ningún documento «9905», porque la carpeta 2 de Postman los busca y espera un solo resultado, el de `dev-data`.
- **Volver al estado inicial:** si se cesa a DEMO-025 o DEMO-026 por la API, su cuenta se desactiva y Valet parking queda sin jefe. Al correr otra vez `dev-data` y `demo-data`, vuelve todo: los colaboradores `ACTIVO`, el jefe en su división y las cuentas activas. Las filas de auditoría del cese quedan como historial.
- **Verificado** sobre una base nueva: `type-check`, ESLint y Prettier; tres corridas sin duplicados y con los mismos ids; el flujo de cese y la vuelta al estado inicial; Postman completo con los datos cargados.
- **Límite:** la API todavía no muestra ni escribe `isActive` en sedes, puestos y divisiones (US-038), así que `PLAYA-BRENA` y `EVENTOS` se ven como las demás. La diferencia aparece al asignarlas: responden 422.

### Preguntas para RR. HH.

Desde US-022 están en `docs/preguntas-rrhh.md`, numeradas (P-01, P-02…), con una sección de pendientes y una tabla de respondidas. Las que surjan al desarrollar se agregan ahí, no en este resumen.

### Árbol de jefatura (pendiente de RR. HH.)

RR. HH. de Apparka confirmó que cada playa tiene su **administrador** y que hay un **jefe de los administradores**. Los rangos del árbol son: supervisor operativo, administrador, jefe de negocio y subgerentes.

- El backlog aprobado (`01` §2) define al `MANAGER` como *«Jefe de Área / Supervisor… scoped a su división»*. Eso cubre una parte del árbol, pero no al administrador de playa.
- **Recomendación (modelo B, «jefatura por estructura»):** cada playa (sede) con su administrador; las playas dentro de una división (el negocio) con su jefe de negocio; y divisiones dentro de otras (la subgerencia). El jefe de un colaborador se deduce de su sede, que ya está en su ficha. Requiere la división padre (hay un `parentId` comentado en `schema.prisma`) y, en `branches`, el administrador y la división.
- **Preguntas pendientes para RR. HH.:** P-05 a P-10 de `docs/preguntas-rrhh.md` (el orden del árbol, las playas de cada jefe de negocio, administradores y playas, subgerentes, personal de oficina, qué ve y qué aprueba cada nivel). Con US-022 se sumaron P-11 (si una división puede tener más de un jefe, por ejemplo en un relevo) y P-12 (quién aprueba en una división sin jefe).
- **No frena los PR 1 a 3 de US-034**: todo lo nuevo se agregaría encima, con columnas opcionales. **Sí frena US-008b** y las aprobaciones de la Etapa 4.
- Es parte de la pregunta abierta n.º 8 de `01` §7 (catálogo real de sedes y divisiones). El seed solo tiene `ESTACIONAMIENTOS`, que es provisional. Las divisiones de los datos de demostración son de ejemplo y solo van en desarrollo.

### Lo que sigue

- **Completar y mergear `doc/us-022-api`:** agregar `docs/preguntas-rrhh.md` y el cambio de `docs/scrum/06`. Hasta entonces, los enlaces a `docs/preguntas-rrhh.md` de `docs/api/employees.md`, `docs/api/organization.md` y `06` no llevan a ningún archivo en `develop`.
- **Subir `tests/manual/demo-data.ts`** en su propia rama (`chore/demo-data`).
- **`docs/scrum/README.md`** enlaza `05-plan-de-implementacion.md` y `jira-import.csv`, que no están en el repo: hay que subirlos o quitar esas dos líneas.
- **Llevar a RR. HH.** `docs/preguntas-rrhh.md`. Sus respuestas destraban US-008b (P-05 a P-12) y la última casilla de US-022 (P-01). Queda propuesta una P-15: el correo corporativo es obligatorio en el alta; ¿todo el personal de playa tiene uno?
- **Siguiente historia.** Falta que Raul confirme si RR. HH. ya respondió:
  - si respondió, US-008b;
  - si no, adelantar el Sprint 6 en este orden:
    - **US-038** (catálogos activos e inactivos, 1 pt): el filtro `?isActive=` en los tres listados (sin él, solo los activos), activar y desactivar por `PATCH`, y mostrar `isActive` en las respuestas. Ya existe el 422 al asignar un catálogo inactivo. La parte de «contrato nuevo» espera al módulo de contratos (Etapa 2).
    - **US-023** (importación del Excel, 5 pts): necesita el Excel del negocio con datos de ejemplo, por sus encabezados y sus columnas. Ojo con el ubigeo: el catálogo es del INEI, y si el Excel trae códigos de RENIEC, hay que convertirlos.
    - **TASK-10** (respaldo y restauración, 2 pts): los scripts y la prueba de restauración se pueden preparar ya, pero hay que saber si el despliegue es en un VPS o en Azure. Va antes de cargar datos reales.
- **Para el front:** propuesto un `GET /api/auth/me` (nombre, roles, colaborador vinculado y permisos), para el encabezado y el menú. Falta que Raul lo confirme.
- **Chore de paginación**, ya se puede hacer: agregar `hasNextPage` y `hasPreviousPage` en `ApiResponse.paginated` (`src/shared/utils/api-response.ts`), que también calcularía `totalPages`, y quitar esa cuenta de los 4 controladores. Toca las aserciones e2e y de Postman que comparan `pagination` completo y los ejemplos de `docs/api`. No rompe el front: solo agrega campos.
- **Limpieza:** borrar las ramas remotas ya mergeadas (`doc/us-034-api`, `doc-task-09-api`, `feature/us-022-cese`, `feature/us-022-evento-cese`, `feature/us-022-jefe-cesado` y, cuando se mergee, `doc/us-022-api`).

---

## 6. Sprint 4 (planificado del 28/12 al 08/01): cerrado el 2026-12-08

| Ticket | Pts | Estado |
|---|---|---|
| US-033 · Sedes | 3 | ✓ (PR #49 y #50) |
| US-029 · Catálogo de ubigeo | 2 | ✓ (PR #52; salió de la bolsa de opcionales y entró a este sprint) |
| US-035 · Puestos | 2 | ✓ (PR #53 y #54) |
| TASK-09 · Vínculos del colaborador con la organización | 3 | ✓ (PR #55 a #58) |

D4 de `05` §5 (vínculo directo del colaborador con la organización) quedó resuelta con TASK-09, y la §7.7 de `docs/diseno_bd_fase0.md` también.

---

## 7. Backlog nuevo: cuentas de usuario, permisos directos y restauración

Está en `docs/scrum/07-sprints-etapas-3-6.md`: las filas en la bolsa de opcionales (§6) y el detalle en §6.1 y §6.2. La bolsa suma ahora 49 puntos, con US-090.

| HU | Qué | Pts | Depende de |
|---|---|---|---|
| US-087 | Cuenta de usuario del colaborador con sus roles (`POST /api/users`, `PUT /api/users/:id/roles` y los `GET`). Sin migración: usa el `users.employee_id` de TASK-09 | 3 | TASK-09 ✓ (ya se puede empezar) |
| US-088 | Contraseña temporal que se muestra una sola vez, `must_change_password`, `POST /api/auth/change-password` y el reinicio por el administrador | 2 | US-087 |
| US-089 | Permisos directos por usuario (`user_permissions`): los efectivos son los del rol más los directos. Solo se otorgan, no se deniegan. Nadie edita los suyos y solo se otorga un permiso que uno ya tiene. Quitar un permiso cierra las sesiones | 3 | US-087 |
| US-090 | Restaurar sedes, puestos y divisiones anuladas (`POST …/:id/restore`, listado con `annulled=true`). Nace el 2026-12-08 de la D15 de US-034. **Entra solo si las anulaciones por error pasan seguido o RR. HH. la pide.** Mientras tanto: el front confirma antes de anular y se recupera con el SQL de `docs/api/organization.md`, que deja su auditoría | 2 | US-034 |

Hay una nota técnica en US-087: `auth` no puede importar `employees`, porque `employees` ya importa `auth`. El puerto se conecta en `app.ts`. Falta elegir sprint para estas historias.

---

## 8. Preguntas que ya resolvimos

- **Validación en la entidad y en Zod:** es defensa en profundidad. Zod valida la forma de la petición y la entidad protege los invariantes con cualquier entrada. El rango de sueldos en un PATCH parcial solo puede validarlo la entidad.
- **`IUbigeoReader` va en cada módulo consumidor**, no en `shared`. Lo que se unifica es la implementación, en el módulo dueño.
- **¿Pasarle el repositorio de `employees` a `DeleteBranchUseCase` rompe la arquitectura?** Sí, si se importa directamente. Por eso el caso de uso depende de un puerto propio de `organization` (`IBranchEmployeesReader`), que `employees` cumple por tipado estructural con `employeeAssignments`, y `app.ts` los conecta. `organization` nunca importa `employees`.
- **¿`existsInBranch` va en `IEmployeeRepository`?** Va en el repositorio de `employees`, porque la tabla es suya, y sale del módulo solo por `employeeAssignments` en `employees/index.ts`.
- **¿Por qué `loadManagers` y no un JOIN de divisiones con el jefe?** Un JOIN rompe la regla 4: `organization` tendría que conocer la tabla `employees`, la fórmula del nombre y qué es un colaborador `ACTIVO`. Con el puerto son dos consultas por página en vez de una, ambas por clave primaria. Guardar el nombre en `divisions`, pedirlo desde el front o usar una vista también se descartaron.
- **¿Un HRIS es solo la planilla?** No. La planilla es un módulo que consume lo que registran los demás: colaboradores, contratos, estructura, asistencia y ausencias. El árbol de jefatura es parte de la estructura y sirve para aprobaciones, privacidad, asistencia y reportes; la planilla lo usa solo de forma indirecta (horas extra aprobadas, centros de costo).
- **¿Un colaborador puede tener dos roles, por ejemplo EMPLOYEE y HR_ANALYST?** Sí: `user_roles` es de muchos a muchos y los permisos efectivos son la unión (§3). Lo que no puede tener es dos cuentas: una cuenta por colaborador (`users.employee_id`).
- **¿Por qué `findEmployeeId` no está en `IUserRepository`?** Porque lo usa `employees`, no un caso de uso de `auth`. Sale del módulo por `userEmployeeLinks` en `auth/index.ts`, como `employeeAssignments` en `employees`.
- **¿Una división puede tener dos jefes durante un relevo?** Hoy no: `divisions.manager_employee_id` es uno solo. El relevo se hace en orden: primero el `PATCH` con el jefe nuevo y después el cese del anterior. Si RR. HH. lo necesita (P-11), la opción es una tabla de jefaturas con vigencia (`division_managers`), a evaluar con US-008b.
- **¿Qué decisiones de US-022 dependen de la ley peruana o de RR. HH.?** D2 (motivos del art. 16 de la LPCL), D4 (fecha futura, P-01), parte de D5 (reingreso, P-04) y D13 (qué es sensible). El resto son decisiones técnicas. La baja en el T-Registro se presenta hasta el día hábil siguiente al cese; la exportación queda para después.
- **¿Qué quiere decir «US-022 completa salvo la P-01»?** Que todo lo que depende del equipo está hecho, y la única casilla abierta de la Definición de Hecho es la respuesta de RR. HH. sobre los ceses con fecha futura. Si dice que no, se marca y listo. Si dice que sí, no basta con quitar la validación: el colaborador quedaría `CESADO` y sin cuenta un mes antes. Haría falta un cese programado que se aplique ese día con un proceso diario, y que se pueda anular. Eso es una historia nueva.
- **¿Se pueden agregar colaboradores hoy?** Sí, de uno en uno, con `POST /api/employees` y el permiso `colaborador:crear` (SUPER_ADMIN y HR_ADMIN). Los obligatorios son `documentType`, `documentNumber`, `firstNames`, `lastNameFather`, `lastNameMother`, `hireDate` y `corporateEmail`. Para asignarlos, primero se crean las sedes, las divisiones y los puestos. La carga masiva es US-023, y los datos personales reales esperan al respaldo (TASK-10).
- **¿Cómo se cargan los ubigeos?** Ya están: `pnpm seed` carga los 1892 distritos del INEI 2026 desde `prisma/data/DISTRITOS-INEI.csv` (US-029). Se puede correr varias veces sin duplicar nada, y no hay ruta para crearlos, porque es un catálogo oficial. En sedes y colaboradores solo se guarda el código del distrito (`ubigeoId`).
- **¿`pnpm seed` carga los datos de demostración?** No: corre solo `prisma/seed.ts`. `demo-data.ts` se corre aparte, después de `dev-data.ts`.
- **¿`nextPage` y `previousPage` en los listados?** No hacen falta: `page` y `totalPages` ya alcanzan. Si se agregan, mejor como booleanos (`hasNextPage`, `hasPreviousPage`) y en un solo lugar, `ApiResponse.paginated`, en un PR aparte (ver «Lo que sigue» en §5).
- **El seed:**
  - no corre solo: se ejecuta con `pnpm prisma db seed`, y `migrate deploy` no lo llama;
  - carga tres grupos:
    - **Catálogos del sistema**, obligatorios: roles, permisos, rol → permisos, tipos de contrato, parámetros legales y ubigeo.
    - **Arranque**, obligatorio: el usuario administrador.
    - **Datos de la empresa**: empleador, sedes, divisiones y puestos. Sedes y puestos ya tienen API, las divisiones la tendrán con US-034, y el empleador se crea con el seed y se edita por la API. Las divisiones pasan a solo alta en el seed (D11 de US-034).
  - existe la opción de una variable `SEED_COMPANY_DATA=false` para omitir los datos de la empresa (sin decidir);
  - recomendación para producción: correrlo completo una vez y desde ahí manejar todo por la API.
- **¿Ya se puede hacer el front?** Sí, de una parte (revisado el 2026-12-20).
  - **Listo y documentado** (`docs/api/*.md` y Postman):
    - la sesión: login, refresh, logout y cerrar sesiones;
    - colaboradores completo: listado con búsqueda, detalle, alta, edición, anulación y cese;
    - organización: empleador, sedes, puestos, divisiones con su jefe y el ubigeo en cascada.
  - **Todavía no:**
    - contratos, adendas y Excel: es el código legacy, sin autenticación, y se muda en la Etapa 2;
    - usuarios y roles (US-087);
    - «mi ficha» y el alcance del jefe (US-008b): las rutas no cambian, solo los datos que ve cada rol;
    - activar y desactivar catálogos (US-038): hasta entonces, el front no puede saber cuáles están inactivos;
    - la importación masiva (US-023).
  - **Reglas para el front:**
    - el access token dura 15 minutos y va en memoria;
    - el refresh va en la cookie httpOnly `refresh_token` (path `/api/auth`), con `credentials: 'include'`; ante un 401, se intenta un refresh una vez;
    - la cookie es `sameSite: strict`, así que el front y la API tienen que estar en el mismo sitio: en local sí (`localhost` con puertos distintos); en producción, subdominios del mismo dominio o un proxy;
    - el origen del front debe estar en `CORS_ORIGINS`;
    - el JWT trae `sub`, `email` y `permissions` (no el nombre ni los roles): sirve para mostrar u ocultar botones, y el backend igual valida;
    - errores con `{ success: false, message, code }` y, en el 422, `errors: [{ field, message }]` para marcar cada campo; el `message` está escrito para el usuario final, y conviene mostrar el `X-Request-Id`;
    - las fechas vienen como `YYYY-MM-DD`, sin pasarlas por `new Date()`, que las corre un día en Lima;
    - en un `PATCH`, solo los campos editados; sin permiso, los campos sensibles no vienen en la respuesta;
    - antes de anular, el front pide confirmación (D15 de US-034).

---

## 9. Pruebas de referencia

| Suite | Antes de US-034 (`05de562`) | Tras US-034 (`c1b1069`) | Tras US-022 (`facc751`) |
|---|---|---|---|
| Unitarios (`pnpm test`) | 42 archivos, 349 tests | 48 archivos, 411 tests | 54 archivos, 463 tests |
| e2e (`pnpm test:e2e`) | 19 archivos, 274 tests | 22 archivos, 342 tests | 23 archivos, 384 tests |

Carpetas de Postman (`docs/postman/Kontrak-API.postman_collection.json`):
- 9: Empleador
- 10: Sedes (24 requests, 65 aserciones)
- 11: Ubigeo (12 requests, 39 aserciones)
- 12: Puestos (25 requests, 57 aserciones)
- 13: Colaboradores · asignación (TASK-09, 23 requests)
- 14: Divisiones (US-034, 33 requests, 60 aserciones)
- 15: Cese (US-022, 21 requests, 39 aserciones)

Corrida completa con newman (todas menos la 7): 279 requests y 566 aserciones en verde. Las carpetas 1 y 7 se corren aparte (12 requests y 12 aserciones), porque la 7 cierra las sesiones de HR_ANALYST. Con los datos de demostración cargados (seed, `dev-data` y `demo-data`), los resultados son los mismos.
