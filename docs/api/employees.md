# API de colaboradores (`/api/employees`)

Módulo `modules/employees`. La lectura es US-020a y la escritura US-020b; las decisiones D1–D6 están en `docs/scrum/04-us-020-maestro-empleados.md`. La asignación de sede, puesto y división es TASK-09, y el cese es US-022.

Todas las rutas exigen `Authorization: Bearer <accessToken>` (se obtiene con `POST /api/auth/login`).

## Endpoints y permisos

| Endpoint | Permiso | Éxito | Errores |
| --- | --- | --- | --- |
| `GET /api/employees` | `colaborador:leer` | 200 | 401 · 403 · 422 |
| `GET /api/employees/:id` | `colaborador:leer` | 200 | 401 · 403 · 404 · 422 |
| `POST /api/employees` | `colaborador:crear` | 201 | 401 · 403 · 409 · 422 |
| `PATCH /api/employees/:id` | `colaborador:editar` | 200 | 401 · 403 · 404 · 409 · 422 |
| `DELETE /api/employees/:id` | `colaborador:cesar` | 200 | 401 · 403 · 404 · 409 · 422 |
| `POST /api/employees/:id/termination` | `colaborador:cesar` | 200 | 401 · 403 · 404 · 409 · 422 |

Qué puede hacer cada rol del seed:

| Acción | SUPER_ADMIN | HR_ADMIN | HR_ANALYST | MANAGER | EMPLOYEE |
| --- | :---: | :---: | :---: | :---: | :---: |
| Listar y ver el detalle | ✓ | ✓ | ✓ | ✓ | — |
| Ver los campos sensibles | ✓ | ✓ | — | — | — |
| Dar de alta | ✓ | ✓ | — | — | — |
| Editar | ✓ | ✓ | ✓ (sin campos sensibles) | — | — |
| Anular | ✓ | ✓ | — | — | — |
| Registrar el cese | ✓ | ✓ | — | — | — |

## Formato de las respuestas

**Éxito**

```json
{ "success": true, "message": "…", "data": { "…": "…" } }
```

El listado agrega `pagination`, y la anulación responde sin `data`.

**Error de la aplicación** (permisos, no encontrado, duplicados, reglas de negocio):

```json
{ "success": false, "message": "Ya existe un colaborador con DNI 40506070", "code": "CONFLICT" }
```

| HTTP | `code` | Cuándo |
| --- | --- | --- |
| 401 | `UNAUTHORIZED` | Sin token, token vencido, revocado o de un usuario desactivado |
| 403 | `FORBIDDEN` | Falta el permiso de la ruta, se intenta un cese por PATCH, se escribe un campo sensible sin `colaborador:leer_sensible` o alguien intenta registrar su propio cese |
| 404 | `NOT_FOUND` | El colaborador no existe o está anulado |
| 409 | `CONFLICT` | Documento, código o correo ya registrados; anulación de un colaborador con contratos o que es jefe; cese de un colaborador ya cesado |
| 422 | `VALIDATION_ERROR` | Una regla del dominio (también la fecha y el motivo del cese), un ubigeo que no existe, o una sede, un puesto o una división que no existe o está inactiva |

**Error de validación del schema** (422). Tiene otra forma: lista cada campo con su mensaje.

```json
{
  "message": "Validation errors",
  "errors": [{ "field": "documentNumber", "message": "El DNI debe tener exactamente 8 dígitos" }]
}
```

`field` vale `body` cuando el error es del cuerpo entero: claves no permitidas o cuerpo vacío.

Cada respuesta trae la cabecera `X-Request-Id`. Es el `correlationId` con el que la escritura queda en `audit_logs`, y sirve para buscar los logs de esa petición.

## La ficha del colaborador

Es la misma en el detalle, en cada elemento del listado y en las respuestas de `POST`, `PATCH` y del cese.

| Campo | Tipo | Notas |
| --- | --- | --- |
| `id` | UUID | |
| `employeeCode` | string \| null | Código interno de planilla, hasta 20 caracteres |
| `documentType` | `DNI` \| `CE` \| `PASAPORTE` \| `PTP` | |
| `documentNumber` | string | Sin espacios y en mayúsculas |
| `firstNames`, `lastNameFather`, `lastNameMother` | string | |
| `fullName` | string | Lo calcula la base de datos. Solo lectura |
| `sex` | `MASCULINO` \| `FEMENINO` \| null | |
| `birthDate` | `YYYY-MM-DD` \| null | |
| `maritalStatus` | `SOLTERO` \| `CASADO` \| `DIVORCIADO` \| `CONVIVIENTE` \| `VIUDO` \| null | |
| `nationality` | string \| null | `PERUANA` por defecto en el alta |
| `corporateEmail` | string | Correo corporativo. Siempre tiene valor, en minúsculas. Hasta el PR 1 de US-020c se llamaba `email` |
| `personalEmail` | string \| null | En minúsculas |
| `phone`, `address`, `photoUrl` | string \| null | |
| `ubigeoId` | string \| null | Código INEI de 6 dígitos del distrito |
| `hireDate` | `YYYY-MM-DD` | |
| `terminationDate` | `YYYY-MM-DD` \| null | Último día de trabajo. Solo lo fija el cese (US-022) |
| `status` | `ACTIVO` \| `CESADO` \| `SUSPENDIDO` \| `VACACIONES` \| `SUBSIDIADO` | `ACTIVO` en el alta |
| `terminationReason` | uno de los [motivos de cese](#motivos) \| null | Solo lo fija el cese. Los cesados antes de US-022 pueden tenerlo en `null` |
| `branch` | `{ id, name }` \| null | Sede asignada. Ver [Asignación vigente](#asignación-vigente-task-09) |
| `position` | `{ id, name }` \| null | Puesto asignado |
| `division` | `{ id, name }` \| null | División asignada |
| `createdAt`, `updatedAt` | ISO 8601 con hora | |
| `deletedAt` | ISO 8601 \| null | Siempre `null` en lo que devuelve la API |
| `hasChildrenUnder18` | boolean | **Sensible** |
| `essaludLifeInsurance` | boolean | **Sensible** |
| `terminationReasonDetail` | string \| null | **Sensible.** La explicación del motivo de cese, hasta 300 caracteres. Solo la fija el cese |

**Fechas.** Las de solo día (`hireDate`, `birthDate`, `terminationDate`) viajan como `YYYY-MM-DD` en las dos direcciones, sin hora, para que un front en Lima no muestre el día anterior. Una fecha imposible como `2026-02-31` o con hora como `2026-08-17T00:00:00Z` responde 422.

### Campos sensibles

Son `hasChildrenUnder18` (derechohabientes) y `essaludLifeInsurance` (salud), según D2, y desde US-022 `terminationReasonDetail` (la explicación del motivo de cese: puede describir un despido). El permiso `colaborador:leer_sensible` no da acceso a la ficha: cambia su forma.

- **Lectura.** Sin el permiso, las tres claves **no aparecen** en ninguna respuesta (no llegan en `null`) y ni siquiera se leen de la base de datos. El motivo en sí (`terminationReason`) no es sensible: lo ve cualquiera que lea fichas, porque lo necesitan los reportes de rotación (D13 de US-022).
- **Escritura (D6).** Sin el permiso, enviar `hasChildrenUnder18` o `essaludLifeInsurance` en `POST` o `PATCH` responde 403 con `No tiene permiso para registrar hasChildrenUnder18`. Quien no puede ver un dato tampoco puede escribirlo. `terminationReasonDetail` no se escribe por `POST` ni por `PATCH`: solo lo escribe el cese.

### Asignación vigente (TASK-09)

Cada colaborador puede tener asignada una sede, un puesto y una división: dónde trabaja **hoy**. El historial de cambios es US-024, y cada contrato guarda su propia copia de los tres.

- **Entrada y salida usan nombres distintos.** En `POST` y `PATCH` se envían los ids: `branchId`, `positionId` y `divisionId`. La ficha los devuelve como objetos con id y nombre (`branch`, `position`, `division`) y no repite los ids sueltos.
- **Los tres son opcionales.** Sin asignación, el campo sale en `null`.
- **Qué se puede asignar.** El id debe existir y estar activo:
  - una sede, un puesto o una división **anulados** se tratan como inexistentes: 422 `La sede <id> no existe`;
  - con `is_active = false`: 422 `La sede <id> está inactiva` (`El puesto <id> está inactivo`, `La división <id> está inactiva`).
- **Solo se valida lo que cambia.** Si la sede de un colaborador se desactiva después, la conserva, y un `PATCH` de otro campo responde 200.
- **Mayúsculas.** Los ids se guardan en minúsculas. Enviar el mismo id en mayúsculas no cuenta como cambio.
- **De dónde salen las opciones.** Las sedes, los puestos y las divisiones se eligen de `GET /api/organization/branches`, `GET /api/organization/positions` y `GET /api/organization/divisions` (US-034; ver `docs/api/organization.md`).
- **Efecto en organización.** Una sede, un puesto o una división asignados a un colaborador vigente o cesado no se pueden anular: 409 en el `DELETE` de cada uno. Los colaboradores anulados no cuentan.

```json
"branch": { "id": "e8ee4471-0811-4bd5-8e90-bbf3602ea38f", "name": "Playa Larcomar" },
"position": { "id": "7cd5b0f7-59f6-4b13-b7d6-12441fd81c30", "name": "CAJERO" },
"division": null
```

## `GET /api/employees`: listado

| Parámetro | Valor | Por defecto |
| --- | --- | --- |
| `page` | entero ≥ 1 | 1 |
| `limit` | entero de 1 a 100 | 20 |
| `status` | uno de los estados de la ficha | todos |
| `search` | texto de 2 caracteres o más | sin filtro |

Un parámetro desconocido responde 422. Ordena por `createdAt` descendente y, a igual fecha, por `id`. Los anulados nunca aparecen.

```json
{
  "success": true,
  "message": "…",
  "data": [{ "id": "…", "fullName": "MARIA ELENA QUISPE ROJAS", "status": "ACTIVO", "...": "…" }],
  "pagination": { "page": 2, "limit": 20, "total": 30, "totalPages": 2 }
}
```

**Limitaciones de la búsqueda**

- Busca solo en `fullName` y en `documentNumber`: no en el código, el correo ni el teléfono.
- Es una coincidencia parcial de texto contiguo y sin distinguir mayúsculas. El orden de las palabras importa: `quispe rojas` encuentra a MARIA ELENA QUISPE ROJAS y `rojas quispe` no.
- Distingue tildes: `pérez` no encuentra `PEREZ`.
- `%` y `_` se buscan literalmente: no son comodines.
- La paginación es por OFFSET. Si se crean colaboradores mientras se recorren las páginas, un elemento puede repetirse o saltarse entre una página y la siguiente.

## `GET /api/employees/:id`: detalle

`id` debe ser un UUID (si no, 422). Responde 404 si el colaborador no existe o está anulado.

## `POST /api/employees`: alta

| Campo | Obligatorio | Reglas |
| --- | :---: | --- |
| `documentType` | ✓ | `DNI`, `CE`, `PASAPORTE` o `PTP` |
| `documentNumber` | ✓ | Se quitan los espacios y se pasa a mayúsculas antes de validar. DNI: 8 dígitos · CE: 9 a 12 letras o dígitos · PASAPORTE: 6 a 12 letras o dígitos · PTP: 9 dígitos |
| `firstNames` | ✓ | Hasta 100 caracteres |
| `lastNameFather`, `lastNameMother` | ✓ | Hasta 60 caracteres cada uno |
| `hireDate` | ✓ | `YYYY-MM-DD` |
| `corporateEmail` | ✓ | Correo corporativo válido, hasta 150 caracteres. Se quitan los espacios de los extremos y se guarda en minúsculas |
| `employeeCode` | | Hasta 20 caracteres |
| `sex`, `maritalStatus` | | Valores de la tabla de la ficha |
| `birthDate` | | `YYYY-MM-DD` |
| `nationality` | | Hasta 40 caracteres. Si no se envía, `PERUANA` |
| `personalEmail` | | Correo válido, hasta 150 caracteres. Se guarda en minúsculas |
| `phone` | | Hasta 20 caracteres |
| `address` | | Hasta 300 caracteres |
| `ubigeoId` | | 6 dígitos y debe existir en el catálogo |
| `hasChildrenUnder18`, `essaludLifeInsurance` | | Booleanos, `false` si no se envían. Requieren `colaborador:leer_sensible` |
| `photoUrl` | | Hasta 500 caracteres |
| `branchId`, `positionId`, `divisionId` | | UUID de una sede, un puesto o una división que exista y esté activa (TASK-09) |

- **No se aceptan** `id`, `status`, `terminationDate`, `fullName`, `createdAt`, `updatedAt` ni `deletedAt`: cualquiera de ellos responde 422. El alta siempre queda `ACTIVO`.
- Un texto opcional vacío (`""`) responde 422. Si el campo no tiene valor, se omite.
- **Unicidad.** El documento (tipo y número), el código y el correo corporativo no pueden repetirse entre colaboradores vigentes o cesados. Los de un colaborador anulado sí se pueden volver a usar.
- **El correo se compara sin distinguir mayúsculas.** `Maria.Quispe@Empresa.pe` y `maria.quispe@empresa.pe` son el mismo correo. `personalEmail` no es único.

```http
POST /api/employees
Content-Type: application/json

{
  "documentType": "DNI",
  "documentNumber": "40506070",
  "firstNames": "MARIA ELENA",
  "lastNameFather": "QUISPE",
  "lastNameMother": "ROJAS",
  "hireDate": "2026-08-17",
  "corporateEmail": "maria.quispe@empresa.pe"
}
```

Responde 201 con la ficha creada, igual que el detalle: `status: "ACTIVO"`, `nationality: "PERUANA"`, `hireDate: "2026-08-17"`.

Con asignación, se agregan los ids al mismo cuerpo:

```json
{
  "…": "…",
  "branchId": "e8ee4471-0811-4bd5-8e90-bbf3602ea38f",
  "positionId": "7cd5b0f7-59f6-4b13-b7d6-12441fd81c30",
  "divisionId": "0acd155f-9246-44d7-9931-9d27a0a14923"
}
```

y la respuesta los devuelve con su nombre:

```json
{
  "status": "ACTIVO",
  "branch": { "id": "e8ee4471-0811-4bd5-8e90-bbf3602ea38f", "name": "Playa Larcomar" },
  "position": { "id": "7cd5b0f7-59f6-4b13-b7d6-12441fd81c30", "name": "CAJERO" },
  "division": { "id": "0acd155f-9246-44d7-9931-9d27a0a14923", "name": "Estacionamientos" },
  "…": "…"
}
```

| Error | Respuesta |
| --- | --- |
| Formato del documento, campos obligatorios, longitudes, fechas, claves no permitidas | 422 con `errors` |
| Correo ausente, vacío, solo con espacios o en `null` | 422 con `errors`: `El correo corporativo es obligatorio` |
| Ubigeo que no está en el catálogo | 422 `El ubigeo 999999 no existe` |
| `branchId`, `positionId` o `divisionId` que no es un UUID | 422 con `errors`: `Debe ser un UUID` |
| Sede, puesto o división que no existe o está anulada | 422 `La sede 8f14e45f-ceea-4e7a-9d3b-2c1f6a0b7e91 no existe` |
| Sede, puesto o división inactiva | 422 `El puesto 80d7d197-7832-49a8-9893-7519bad37e1e está inactivo` |
| Documento ya registrado | 409 `Ya existe un colaborador con DNI 40506070` |
| Código ya registrado | 409 `Ya existe un colaborador con el código EMP-001` |
| Correo ya registrado | 409 `Ya existe un colaborador con el correo maria.quispe@empresa.pe` |
| Campo sensible sin `colaborador:leer_sensible` | 403 |

Dos altas simultáneas con el mismo documento o el mismo correo no generan 500: una responde 201 y la otra 409.

## `PATCH /api/employees/:id`: edición parcial

Acepta los mismos campos que el alta, todos opcionales.

- **Campo ausente:** no se toca.
- **`null`:** borra el valor. Solo en `employeeCode`, `sex`, `birthDate`, `maritalStatus`, `personalEmail`, `phone`, `address`, `ubigeoId`, `photoUrl`, `branchId`, `positionId` y `divisionId`. El documento, los nombres, `corporateEmail`, `nationality`, `hireDate` y los campos sensibles se pueden cambiar, pero no borrar.
- **Texto vacío (`""`):** 422 `No puede estar vacío: envía null para borrarlo`.
- **Correo corporativo.** Se cambia, pero no se borra: `null` o `""` en `corporateEmail` responden 422 `El correo corporativo es obligatorio`.
- **Cuerpo vacío:** 422 `Debe enviar al menos un campo`.

```http
PATCH /api/employees/7d0b6c0e-0a0e-4f9b-9a57-2f4b6d1c3e10
Content-Type: application/json

{ "phone": "987654321", "address": "AV. AREQUIPA 123" }
```

Responde 200 con la ficha actualizada.

- **Campos que no se editan.** `id`, `fullName`, `createdAt`, `updatedAt` y `deletedAt` responden 422.
- **Cese.** `status`, `terminationDate`, `terminationReason` o `terminationReasonDetail` responden **403** con `El estado y los datos del cese no se editan en la ficha: el cese se registra aparte`. El cese se registra con [`POST /api/employees/:id/termination`](#post-apiemployeesidtermination-cese-us-022). El mensaje no nombra la ruta porque lo puede leer una persona de RR. HH. en el front.
- **Documento.** Si llegan `documentType` y `documentNumber` juntos, el formato se valida con el campo en `errors`. Si llega solo el número, se valida contra el tipo que ya tiene el colaborador y el 422 no trae `errors`: `El número de documento no tiene el formato válido para DNI`.
- **Reglas de la ficha.** También se validan al editar. Por ejemplo, mover `hireDate` después del `terminationDate` de un cesado responde 422.
- **Unicidad.** El documento, el código y el correo no pueden ser los de **otro** colaborador (409). Volver a enviar los propios, aunque sea el documento con espacios o el correo en mayúsculas, no es un conflicto.
- **Sin cambios.** Si los valores enviados son los que ya tenía, responde 200 sin escribir ni auditar, y `updatedAt` no cambia.
- **Asignación.** Cambiar la sede, el puesto o la división valida el id nuevo; `null` la quita sin validar nada. Mantener el que ya tenía no se valida, aunque hoy esté inactivo:

  ```http
  PATCH /api/employees/7d0b6c0e-0a0e-4f9b-9a57-2f4b6d1c3e10
  Content-Type: application/json

  { "positionId": "80d7d197-7832-49a8-9893-7519bad37e1e", "divisionId": null }
  ```

## `DELETE /api/employees/:id`: anulación registral

La anulación corrige un alta que **no debió existir**: un registro duplicado, una fila mal importada del Excel o alguien que nunca llegó a trabajar. **No es el cese.** Si el colaborador trabajó y dejó de hacerlo, corresponde el [cese](#post-apiemployeesidtermination-cese-us-022), que conserva su historial.

```json
{ "success": true, "message": "Colaborador anulado" }
```

- Solo fija `deletedAt`. La fila no se borra y `status` y `terminationDate` no cambian.
- El colaborador deja de aparecer en el listado, y el detalle, la edición y una segunda anulación responden 404.
- Su documento, su código y su correo quedan libres para volver a registrarlos.
- **Con contratos no se anula.** Si tiene al menos un contrato, anulado o no, responde 409 `El colaborador tiene contratos; si dejó de trabajar, regístralo como cese`, y no cambia nada.
- **Un jefe de división no se anula (US-034).** Si dirige alguna división vigente, responde 409 y no cambia nada. Primero hay que cambiar o quitar el jefe con `PATCH /api/organization/divisions/:id`. Las divisiones anuladas no cuentan. Si además tiene contratos, responde el 409 de contratos.

  ```json
  { "success": false, "message": "El colaborador es jefe de la división Administración: asigna otro jefe antes de anularlo", "code": "CONFLICT" }
  ```

  Si dirige varias, las nombra todas, en el orden de sus códigos: `El colaborador es jefe de las divisiones Administración, Valet Parking: …`.
- Requiere `colaborador:cesar`, el mismo permiso del cese: HR_ANALYST puede editar, pero no anular.

## `POST /api/employees/:id/termination`: cese (US-022)

Registra que el colaborador dejó de trabajar: queda `CESADO`, con su último día y su motivo. Es un acto con efectos en otros módulos (su cuenta, las divisiones que dirigía), por eso tiene su propia ruta y su propio permiso, y no se hace con el `PATCH` (D1). Las decisiones D1–D15 de US-022 están resumidas en `docs/memoria/2026-12-04-resumen-de-avance.md`.

```http
POST /api/employees/9ded692a-0ab2-4518-83f5-23b2a77a815f/termination
Content-Type: application/json

{
  "terminationDate": "2026-12-19",
  "reason": "RENUNCIA",
  "reasonDetail": "Presentó su carta de renuncia"
}
```

| Campo | Obligatorio | Reglas |
| --- | :---: | --- |
| `terminationDate` | ✓ | `YYYY-MM-DD`, el último día de trabajo. No puede ser anterior a `hireDate` ni posterior a hoy |
| `reason` | ✓ | Uno de los [motivos](#motivos) |
| `reasonDetail` | — | Hasta 300 caracteres; se recortan los espacios de los lados. **Obligatorio con `OTRO`.** Si se envía, no puede quedar vacío |

Cualquier otro campo responde 422. Responde 200 con la ficha ya cesada (respuesta real de HR_ADMIN, recortada):

```json
{
  "success": true,
  "message": "Se registró el cese del colaborador correctamente",
  "data": {
    "id": "9ded692a-0ab2-4518-83f5-23b2a77a815f",
    "fullName": "ROSA HUAMAN QUISPE",
    "…": "…",
    "hireDate": "2026-08-17",
    "terminationDate": "2026-12-19",
    "status": "CESADO",
    "terminationReason": "RENUNCIA",
    "…": "…",
    "terminationReasonDetail": "Presentó su carta de renuncia"
  }
}
```

Sin `colaborador:leer_sensible`, la respuesta no trae `terminationReasonDetail` (D13).

### Motivos

Son las causas de extinción del contrato del artículo 16 de la LPCL (D.S. 003-97-TR), según D2. La equivalencia con la Tabla 17 del T-Registro de SUNAT se resuelve al exportar, no aquí.

| `reason` | Cuándo |
| --- | --- |
| `FALLECIMIENTO` | Fallecimiento del colaborador |
| `RENUNCIA` | Renuncia o retiro voluntario |
| `TERMINO_CONTRATO_MODAL` | Vencimiento del plazo, fin de la obra o del servicio, o condición resolutoria cumplida, en un contrato sujeto a modalidad |
| `MUTUO_DISENSO` | Acuerdo entre el colaborador y la empresa |
| `INVALIDEZ_ABSOLUTA_PERMANENTE` | Invalidez absoluta permanente |
| `JUBILACION` | Jubilación |
| `DESPIDO` | Despido. El sistema no califica si fue justo: eso lo decide un juez, y el detalle va en `reasonDetail` |
| `CAUSA_OBJETIVA` | Cese colectivo, caso fortuito o fuerza mayor |
| `NO_SUPERO_PERIODO_PRUEBA` | No superó el periodo de prueba |
| `OTRO` | Cualquier otro caso. Exige `reasonDetail` |

La lista se compara con los motivos que usa RR. HH. (P-02 de `docs/preguntas-rrhh.md`). Agregar un valor es una migración de una línea (`ALTER TYPE termination_reason ADD VALUE …`).

### Reglas

- **La fecha (D4).** No puede ser anterior al ingreso (422 `La fecha de cese no puede ser anterior a la fecha de ingreso`) ni posterior a hoy (422 `La fecha de cese no puede ser posterior a hoy`). «Hoy» es el día de **Lima**, no el de UTC: a las 23:30 del 16 en Lima, el 17 todavía es «mañana». Se puede registrar con una fecha pasada, por ejemplo el 2 de enero con fecha 31 de diciembre. Los ceses con fecha futura son la pregunta P-01 de `docs/preguntas-rrhh.md`; mientras RR. HH. no responda, no se aceptan.
- **Desde qué estado (D5).** Se cesa desde `ACTIVO`, `SUSPENDIDO`, `VACACIONES` o `SUBSIDIADO`. Un colaborador ya cesado responde 409 `El colaborador ya está cesado desde el 2026-12-19` y no cambia nada: ni la fecha ni el motivo originales. Un anulado responde 404, como si no existiera.
- **Dos ceses a la vez.** Si dos personas cesan al mismo colaborador al mismo tiempo, la segunda recibe 409: el `UPDATE` solo escribe si el colaborador todavía no está `CESADO`.
- **Nadie registra su propio cese (D6).** Si el colaborador es el vinculado a la cuenta que hace la petición (`users.employee_id`), responde 403 `No puedes registrar tu propio cese`. Lo registra otra persona de RR. HH.
- **El sistema no revisa si el cese es legal** (por ejemplo, un despido con protección especial): lo registra. Eso es responsabilidad de RR. HH. y de su asesoría legal.

Orden de las respuestas: 401 → 403 (permiso) → 422 (cuerpo) → 404 → 403 (propio cese) → 409 → 422 (fecha y motivo).

| HTTP | Mensaje | Cuándo |
| --- | --- | --- |
| 403 | `No tienes permisos para …` | Sin `colaborador:cesar` (HR_ANALYST, MANAGER, EMPLOYEE) |
| 403 | `No puedes registrar tu propio cese` | Es la ficha del usuario que hace la petición |
| 404 | `No se encontró un colaborador con el id <id>` | No existe o está anulado |
| 409 | `El colaborador ya está cesado desde el <fecha>` | Ya está cesado |
| 422 | `La fecha de cese no puede ser posterior a hoy` | Fecha futura |
| 422 | `La fecha de cese no puede ser anterior a la fecha de ingreso` | Fecha antes del ingreso |
| 422 | `Con el motivo OTRO, el detalle es obligatorio` | `OTRO` sin `reasonDetail` |
| 422 | `Validation errors`, con `errors` | Fecha con otro formato o que no existe, motivo fuera de la lista, detalle vacío o de más de 300 caracteres, un campo de más, o un `id` que no es UUID |

### Efectos en otros módulos

Después de guardar el cese, el sistema publica el evento `EmployeeTerminated` y, en la misma petición, lo procesan:

- **`auth`:** si el colaborador tiene una cuenta, se desactiva y se revocan sus sesiones. Desde ese momento, su token responde 401 `La sesión fue cerrada. Inicia sesión nuevamente`, el refresh responde 401 y un login nuevo responde 403 `La cuenta está desactivada`. Si no tiene cuenta (lo normal en el personal de playa), no pasa nada.
- **`organization`:** si dirigía divisiones vigentes (también inactivas), quedan sin jefe (`manager: null`) hasta que RR. HH. asigne a otro. Las divisiones anuladas conservan su jefe. Ver `docs/api/organization.md`.

Si uno de esos efectos falla, el cese **igual responde 200**: el colaborador dejó de trabajar, y eso ya está guardado. El fallo queda en el log con el `X-Request-Id` de la petición. Cómo funciona el evento, sus límites y cómo detectar un efecto que no se aplicó está en `docs/api/events.md`.

Si el cesado es jefe y ya hay reemplazo, conviene **primero** asignar al jefe nuevo con `PATCH /api/organization/divisions/:id` y **después** registrar el cese: así la división nunca queda sin jefe.

### Corregir un cese registrado por error

La API no deshace un cese ni reactiva a un cesado (el reingreso de un excolaborador es la pregunta P-04 de `docs/preguntas-rrhh.md`). Si fue un error, alguien con acceso a la base lo revierte con SQL, con su fila de auditoría en la misma transacción, igual que la recuperación de registros anulados de `docs/api/organization.md`:

```sql
BEGIN;
WITH previous AS (
  SELECT id, termination_date, termination_reason, termination_reason_detail
  FROM employees
  WHERE id = '<id>' AND status = 'CESADO' AND deleted_at IS NULL
), reverted AS (
  UPDATE employees AS e
  SET status = 'ACTIVO', termination_date = NULL, termination_reason = NULL,
      termination_reason_detail = NULL, updated_at = now()
  FROM previous WHERE e.id = previous.id
  RETURNING e.id, previous.termination_date, previous.termination_reason,
            previous.termination_reason_detail
)
INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, old_values, new_values)
SELECT gen_random_uuid(), NULL, 'UPDATE', 'employees', id::text,
       jsonb_build_object(
         'status', 'CESADO',
         'terminationDate', to_char(termination_date, 'YYYY-MM-DD"T"00:00:00.000"Z"'),
         'terminationReason', termination_reason,
         'terminationReasonDetail', termination_reason_detail),
       jsonb_build_object(
         'status', 'ACTIVO', 'terminationDate', NULL,
         'terminationReason', NULL, 'terminationReasonDetail', NULL)
FROM reverted;
COMMIT;
```

- `INSERT 0 1`: se revirtió. `INSERT 0 0`: el id no existe, está anulado o no estaba cesado; no cambió nada.
- Vuelve a `ACTIVO`. Si antes del cese estaba en otro estado (`VACACIONES`, por ejemplo), cambia `'ACTIVO'` en las dos líneas donde aparece; el estado anterior está en `oldValues` de la fila del cese.
- **Los efectos no se revierten solos.** Si tenía cuenta, se reactiva con `UPDATE users SET is_active = true, updated_at = now() WHERE employee_id = '<id>' AND deleted_at IS NULL;`: sus tokens viejos siguen sin servir (`tokens_revoked_at`), así que tendrá que volver a iniciar sesión. Si dirigía divisiones, se le vuelven a asignar con el `PATCH` de cada una; cuáles eran está en las filas de `divisions` con el mismo `correlationId` que el cese.

## Auditoría

Cada escritura exitosa deja **una** fila en `audit_logs`, en la misma transacción que la escritura: si la auditoría falla, la escritura se revierte; y si la escritura falla, no queda fila.

| Operación | `action` | `oldValues` | `newValues` |
| --- | --- | --- | --- |
| Alta | `CREATE` | `null` | Los campos con valor del colaborador nuevo |
| Edición | `UPDATE` | El valor anterior de los campos que cambiaron | Su valor nuevo |
| Anulación | `DELETE` | `{ "deletedAt": null }` | `{ "deletedAt": "<ISO>" }` |
| Cese | `UPDATE` | `status`, `terminationDate`, `terminationReason` y `terminationReasonDetail` antes del cese | Los mismos cuatro después |

Cada fila guarda además `actorUserId`, `ipAddress` y `correlationId` (el `X-Request-Id` de la respuesta). Las lecturas no se auditan; eso queda para US-009b.

El cese guarda los cuatro campos completos, aunque alguno no cambie, para que la fila muestre el cese entero:

```json
{
  "action": "UPDATE",
  "oldValues": { "status": "ACTIVO", "terminationDate": null, "terminationReason": null, "terminationReasonDetail": null },
  "newValues": { "status": "CESADO", "terminationDate": "2026-12-19T00:00:00.000Z", "terminationReason": "RENUNCIA", "terminationReasonDetail": "Presentó su carta de renuncia" }
}
```

Sus efectos escriben sus propias filas con el **mismo `correlationId`** y el mismo actor: una en `users` (`isActive` de `true` a `false`) si tenía cuenta, y una en `divisions` por cada división que dirigía (`managerEmployeeId` a `null`). Con el `X-Request-Id` del cese se ven todas juntas.

La asignación se audita por id, no por nombre. Cambiar el puesto deja:

```json
{
  "action": "UPDATE",
  "oldValues": { "positionId": "7cd5b0f7-59f6-4b13-b7d6-12441fd81c30" },
  "newValues": { "positionId": "80d7d197-7832-49a8-9893-7519bad37e1e" }
}
```

Los valores sensibles también quedan en `audit_logs`, porque ahí se registra qué cambió. Cuando exista una consulta de auditoría, tendrá que ocultarlos a quien no tenga `colaborador:leer_sensible`.

## Pendiente en otras historias

- **Cese con fecha futura** (P-01 de `docs/preguntas-rrhh.md`) y **reingreso de un excolaborador** (P-04): dependen de RR. HH.
- **Exportación al T-Registro:** la equivalencia de los motivos con la Tabla 17 de SUNAT.
- **Etapas 2 y 3:** los consumidores de `EmployeeTerminated` en contratos y seguros (`docs/api/events.md`).
- **US-008b:** filtrar por división (el alcance del jefe). Hoy el listado no filtra por sede, puesto ni división.
- **US-024:** historial de cambios de puesto, sede y división.
- **US-038:** activar y desactivar sedes, puestos y divisiones (`is_active`). Hasta entonces, el 422 por inactivo solo se ve si se cambia la base a mano.

## Pruebas

- **Unitarias:** `src/modules/employees/**/*.test.ts`. La asignación está en `domain/entities/employee.entity.test.ts`, `application/assignment.test.ts`, los cinco casos de uso, el DTO y el mapper, con el fake de `tests/helpers/organization-reader-fake.ts`. El 409 al anular a un jefe (US-034) está en `delete-employee.use-case.test.ts`.
- **Unitarias del cese (US-022):** `terminate` en `employee.entity.test.ts` (cada estado, doble cese, hoy y mañana, `OTRO`, 300 caracteres, coherencia del motivo); `terminate-employee.use-case.test.ts` (auditoría, «hoy» en Lima, propio cese, y el evento: se publica cuando la transacción ya terminó y no se publica si el cese no se guarda); `employee.repository.test.ts` (el P2025 responde 409 y otro error se relanza); `src/shared/utils/lima-date.test.ts`.
- **e2e:**
  - `tests/e2e/employees.e2e.test.ts`, `employees-write.e2e.test.ts` y `employees-email.e2e.test.ts`: lectura, escritura y correo corporativo.
  - `tests/e2e/employees-assignment.e2e.test.ts` (TASK-09): alta y edición con asignación, los 422 por inexistente, anulada, inactiva o mal formada, la auditoría y que el mismo id en mayúsculas no audita.
  - `tests/e2e/employee-assignment-table.e2e.test.ts` (TASK-09): columnas, FK con `ON DELETE RESTRICT`, índices y `ux_users_employee_id_active`.
  - `tests/e2e/organization-divisions-in-use.e2e.test.ts` (US-034): el 409 al anular a un jefe, y que después de quitarle la jefatura se anula.
  - `tests/e2e/employees-termination.e2e.test.ts` (US-022): el cese correcto con su auditoría, los 401, 403, 404, 409 y 422, el doble cese con una lectura vieja, el `PATCH` que no cesa, el CHECK de la base, la cuenta del cesado (token 401, refresh 401, login 403) y las divisiones del jefe cesado.
- **Postman** (`docs/postman/Kontrak-API.postman_collection.json`): carpetas 2 a 6, la 13 (`Colaboradores · asignación`, TASK-09), la 14 (`Organización · divisiones`, US-034, que incluye el 409 al anular a un jefe) y la 15 (`Colaboradores · cese`, US-022: los errores, el cese, el motivo sin el detalle para HR_ANALYST y el jefe cesado). Ejecuta antes la carpeta `1. Auth`.
