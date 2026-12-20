# API de organización (`/api/organization`)

Módulo `modules/organization`. Tiene cinco submódulos: los datos del empleador (US-031), las sedes (US-033), el catálogo de ubigeo (US-029), los puestos (US-035) y las divisiones con su jefe (US-034).

Todas las rutas exigen `Authorization: Bearer <accessToken>` (se obtiene con `POST /api/auth/login`).

## Endpoints y permisos

| Endpoint | Permiso | Éxito | Errores |
| --- | --- | --- | --- |
| `GET /api/organization/employer` | `organizacion:leer` | 200 | 401 · 403 · 404 |
| `PUT /api/organization/employer` | `organizacion:editar` | 200 | 401 · 403 · 404 · 422 |
| `GET /api/organization/branches` | `organizacion:leer` | 200 | 401 · 403 · 422 |
| `GET /api/organization/branches/:id` | `organizacion:leer` | 200 | 401 · 403 · 404 · 422 |
| `POST /api/organization/branches` | `organizacion:crear` | 201 | 401 · 403 · 409 · 422 |
| `PATCH /api/organization/branches/:id` | `organizacion:editar` | 200 | 401 · 403 · 404 · 409 · 422 |
| `DELETE /api/organization/branches/:id` | `organizacion:anular` | 200 | 401 · 403 · 404 · 409 · 422 |
| `GET /api/organization/ubigeo/departments` | — (solo login) | 200 | 401 |
| `GET /api/organization/ubigeo/departments/:departmentId/provinces` | — (solo login) | 200 | 401 · 404 · 422 |
| `GET /api/organization/ubigeo/provinces/:provinceId/districts` | — (solo login) | 200 | 401 · 404 · 422 |
| `GET /api/organization/positions` | `organizacion:leer` | 200 | 401 · 403 · 422 |
| `GET /api/organization/positions/:id` | `organizacion:leer` | 200 | 401 · 403 · 404 · 422 |
| `POST /api/organization/positions` | `organizacion:crear` | 201 | 401 · 403 · 409 · 422 |
| `PATCH /api/organization/positions/:id` | `organizacion:editar` | 200 | 401 · 403 · 404 · 409 · 422 |
| `DELETE /api/organization/positions/:id` | `organizacion:anular` | 200 | 401 · 403 · 404 · 409 · 422 |
| `GET /api/organization/divisions` | `organizacion:leer` | 200 | 401 · 403 · 422 |
| `GET /api/organization/divisions/:id` | `organizacion:leer` | 200 | 401 · 403 · 404 · 422 |
| `POST /api/organization/divisions` | `organizacion:crear` | 201 | 401 · 403 · 409 · 422 |
| `PATCH /api/organization/divisions/:id` | `organizacion:editar` | 200 | 401 · 403 · 404 · 409 · 422 |
| `DELETE /api/organization/divisions/:id` | `organizacion:anular` | 200 | 401 · 403 · 404 · 409 · 422 |

Qué puede hacer cada rol del seed:

| Acción | Permiso | SUPER_ADMIN | HR_ADMIN | HR_ANALYST | MANAGER | EMPLOYEE |
| --- | --- | :---: | :---: | :---: | :---: | :---: |
| Ver el empleador, las sedes, los puestos y las divisiones | `organizacion:leer` | ✓ | ✓ | ✓ | ✓ | — |
| Crear sedes, puestos y divisiones | `organizacion:crear` | ✓ | ✓ | — | — | — |
| Editar el empleador, las sedes, los puestos y las divisiones | `organizacion:editar` | ✓ | ✓ | — | — | — |
| Anular sedes, puestos y divisiones | `organizacion:anular` | ✓ | ✓ | — | — | — |
| Consultar el catálogo de ubigeo | — (solo login) | ✓ | ✓ | ✓ | ✓ | ✓ |

Sin token responde 401 (`"Token de acceso requerido"`). Sin el permiso responde 403, con un mensaje por permiso:

| Permiso que falta | `message` del 403 |
| --- | --- |
| `organizacion:leer` | No tienes permisos para consultar la estructura organizacional |
| `organizacion:crear` | No tienes permisos para crear elementos de la estructura organizacional |
| `organizacion:editar` | No tienes permisos para editar la estructura organizacional |
| `organizacion:anular` | No tienes permisos para anular elementos de la estructura organizacional |

Los permisos viajan en el access token: después de cambiar los roles o de correr el seed, hay que volver a hacer login.

---

## Empleador (US-031)

### El empleador es una sola fila

La tabla `employer` tiene una sola fila, con `id = 1`. La base garantiza que no haya otra con el CHECK `employer_single_row`. Por eso las rutas no llevan `:id`, y no hay `POST` ni `DELETE`.

El seed crea la fila con la constante `EMPLOYER` de `prisma/seed.ts` solo si falta. Una vez editada por la API, volver a correr el seed no la cambia.

Si la fila no existe (base sin seed), las dos rutas responden 404:

```json
{ "success": false, "message": "Los datos del empleador no están cargados: corre pnpm prisma db seed", "code": "NOT_FOUND" }
```

### Campos del empleador

| Campo | Tipo | Reglas |
| --- | --- | --- |
| `ruc` | string | 11 dígitos y dígito verificador válido (módulo 11 de SUNAT) |
| `legalName` | string | Razón social. Obligatoria, máximo 200 caracteres |
| `address` | string | Domicilio fiscal. Obligatorio, máximo 300 caracteres |
| `legalRepName` | string | Nombre del representante legal. Obligatorio, máximo 150 caracteres |
| `legalRepDocType` | `"DNI"` \| `"CE"` | Documento del representante legal |
| `legalRepDocNumber` | string | DNI: 8 dígitos. CE: de 9 a 12 letras o dígitos |
| `updatedAt` | string ISO 8601 | Solo respuesta: última edición |

Los textos se guardan sin espacios al inicio ni al final. El número de documento se guarda sin espacios y en mayúsculas: `" 00a 123456 "` queda `"00A123456"`.

### `GET /api/organization/employer`

```http
GET /api/organization/employer
Authorization: Bearer <accessToken>
```

**200**

```json
{
  "success": true,
  "message": "Success",
  "data": {
    "ruc": "20603381697",
    "legalName": "INVERSIONES URBANÍSTICAS OPERADORA S.A.",
    "address": "Calle Dean Valdivia N° 148 Int. 1401 Urb. Jardín (Edificio Platinium), San Isidro, Lima",
    "legalRepName": "Catherine Susan Chang López",
    "legalRepDocType": "DNI",
    "legalRepDocNumber": "42933662",
    "updatedAt": "2026-11-28T16:04:38.173Z"
  }
}
```

### `PUT /api/organization/employer`

`PUT` reemplaza los datos completos, así que el cuerpo lleva los seis campos. Un campo que falta o uno que no existe responde 422.

```http
PUT /api/organization/employer
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "ruc": "20603381697",
  "legalName": "INVERSIONES URBANÍSTICAS OPERADORA S.A.",
  "address": "Calle Dean Valdivia N° 148 Int. 1401 Urb. Jardín (Edificio Platinium), San Isidro, Lima",
  "legalRepName": "Catherine Susan Chang López",
  "legalRepDocType": "DNI",
  "legalRepDocNumber": "42933662"
}
```

**200**: los datos guardados, con el mismo formato que el `GET` y el mensaje `"Se actualizaron los datos del empleador"`.

**422**: un error por cada campo inválido. Con un RUC que termina en 8 (el verificador correcto es 7), la razón social en `"   "` y un campo `telefono` de más:

```json
{
  "message": "Validation errors",
  "errors": [
    { "field": "ruc", "message": "El RUC debe tener 11 dígitos y un dígito verificador válido" },
    { "field": "legalName", "message": "Es obligatorio" },
    { "field": "body", "message": "Unrecognized key: \"telefono\"" }
  ]
}
```

El número de documento se valida contra su tipo solo cuando el resto del cuerpo ya es válido. Un DNI de 7 dígitos responde:

```json
{
  "message": "Validation errors",
  "errors": [{ "field": "legalRepDocNumber", "message": "El DNI debe tener exactamente 8 dígitos" }]
}
```

### Auditoría del empleador

Cada `PUT` que cambia algo escribe una fila en `audit_logs` con `action = UPDATE`, `entity_type = employer` y `entity_id = 1`, en la misma transacción que la edición. `old_values` y `new_values` llevan solo los campos que cambiaron. Un `PUT` con los mismos datos responde 200 sin escribir ni auditar: `updatedAt` no cambia.

---

## Sedes (US-033)

### Reglas

- **El código es único en toda la tabla**, también contra las sedes anuladas: el código de una sede anulada no se vuelve a usar. Se guarda sin espacios a los lados y en mayúsculas, así que `lima-01` y `LIMA-01` son el mismo código.
- **Anular es un soft delete**: la fila queda (con `deleted_at`) para los contratos y reportes que la usan. Una sede anulada no aparece en el listado y su detalle responde 404.
- **No se puede anular una sede en uso**: responde 409 si la usa algún contrato, en cualquier estado, o si está asignada a algún colaborador vigente o cesado (TASK-09). Los colaboradores anulados no cuentan.
- **`isActive` no se expone todavía**: activar y desactivar sedes es US-038. Enviarlo en el cuerpo responde 422.

### Campos de la sede

| Campo | Tipo | Reglas |
| --- | --- | --- |
| `code` | string | Obligatorio. Sin espacios a los lados y en mayúsculas; solo letras, dígitos y guiones; máximo 20 |
| `name` | string | Obligatorio, máximo 200 caracteres |
| `address` | string \| null | Opcional, máximo 300 caracteres. Solo la calle: la ubicación va en `ubigeoId` |
| `ubigeoId` | string \| null | Opcional. Código INEI del distrito (6 dígitos); debe existir en el catálogo. El formulario lo elige con los tres selects del [catálogo de ubigeo](#catálogo-de-ubigeo-us-029) |
| `kind` | `"PLAYA"` \| `"OFICINA"` | Por defecto `PLAYA` |
| `sunatEstablishmentCode` | string \| null | Opcional. Código de establecimiento SUNAT, 4 dígitos |
| `id`, `createdAt`, `updatedAt` | string | Solo respuesta |

Los opcionales aceptan `null` para borrar el valor, pero no un texto vacío. La base también valida `kind` (enum `branch_kind`) y el código SUNAT (CHECK `ck_branches_sunat_code`).

### `GET /api/organization/branches`

Solo sedes vigentes, ordenadas por código.

| Parámetro | Por defecto | Reglas |
| --- | --- | --- |
| `page` | 1 | Entero ≥ 1 |
| `limit` | 20 | Entero de 1 a 100 |
| `search` | — | Al menos 2 caracteres. Busca en código y nombre, sin distinguir mayúsculas; `%` y `_` se buscan como texto |
| `kind` | — | `PLAYA` u `OFICINA` |

Un parámetro desconocido responde 422.

```http
GET /api/organization/branches?search=DOC-9857&limit=2
Authorization: Bearer <accessToken>
```

**200**

```json
{
  "success": true,
  "message": "Success",
  "data": [
    {
      "id": "4e4d5eaf-2c00-4a4d-ade7-2f7ba4d0dfa3",
      "code": "DOC-9857-01",
      "name": "Playa Larcomar",
      "address": "Malecón de la Reserva 610",
      "ubigeoId": "150122",
      "kind": "PLAYA",
      "sunatEstablishmentCode": "0003",
      "createdAt": "2026-11-30T17:30:57.080Z",
      "updatedAt": "2026-11-30T17:30:57.080Z"
    }
  ],
  "pagination": { "page": 1, "limit": 2, "total": 1, "totalPages": 1 }
}
```

### `GET /api/organization/branches/:id`

**200**: la sede, con el mismo formato que cada elemento del listado.

**404**: no existe o está anulada.

```json
{ "success": false, "message": "No se encontró una sede con el id 4e4d5eaf-2c00-4a4d-ade7-2f7ba4d0dfa3", "code": "NOT_FOUND" }
```

**422**: el id no es un UUID.

```json
{ "message": "Validation errors", "errors": [{ "field": "id", "message": "El id debe ser un UUID" }] }
```

### `POST /api/organization/branches`

```http
POST /api/organization/branches
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "code": " doc-9857-01 ",
  "name": "Playa Larcomar",
  "address": "Malecón de la Reserva 610",
  "ubigeoId": "150122",
  "kind": "PLAYA",
  "sunatEstablishmentCode": "0003"
}
```

**201**

```json
{
  "success": true,
  "message": "Se registró la sede",
  "data": {
    "id": "4e4d5eaf-2c00-4a4d-ade7-2f7ba4d0dfa3",
    "code": "DOC-9857-01",
    "name": "Playa Larcomar",
    "address": "Malecón de la Reserva 610",
    "ubigeoId": "150122",
    "kind": "PLAYA",
    "sunatEstablishmentCode": "0003",
    "createdAt": "2026-11-30T17:30:57.080Z",
    "updatedAt": "2026-11-30T17:30:57.080Z"
  }
}
```

**409**: el código ya existe, con un mensaje distinto si es de una sede anulada.

```json
{ "success": false, "message": "Ya existe una sede con el código DOC-9857-01", "code": "CONFLICT" }
```

```json
{ "success": false, "message": "El código DOC-9857-01 pertenece a una sede anulada: usa otro código", "code": "CONFLICT" }
```

**422**: un error por cada campo inválido. Con el código `"LIMA 01"`, el nombre en `"  "`, el tipo `"ALMACEN"`, el código SUNAT `"123"` y un campo `isActive`:

```json
{
  "message": "Validation errors",
  "errors": [
    { "field": "code", "message": "Solo letras, dígitos y guiones" },
    { "field": "name", "message": "Es obligatorio" },
    { "field": "kind", "message": "Debe ser PLAYA u OFICINA" },
    { "field": "sunatEstablishmentCode", "message": "El código de establecimiento SUNAT debe tener 4 dígitos" },
    { "field": "body", "message": "Unrecognized key: \"isActive\"" }
  ]
}
```

Un ubigeo con formato correcto que no existe en el catálogo también responde 422:

```json
{ "success": false, "message": "El ubigeo 999999 no existe", "code": "VALIDATION_ERROR" }
```

### `PATCH /api/organization/branches/:id`

Cambia solo los campos enviados. `address`, `ubigeoId` y `sunatEstablishmentCode` aceptan `null` para borrarlos; `code`, `name` y `kind` no.

```http
PATCH /api/organization/branches/4e4d5eaf-2c00-4a4d-ade7-2f7ba4d0dfa3
Authorization: Bearer <accessToken>
Content-Type: application/json

{ "name": "Playa Larcomar — Nivel 2", "address": null }
```

**200**: la sede guardada, con el mensaje `"Se actualizó la sede"`. Si nada cambió (por ejemplo, el mismo código en minúsculas), responde 200 sin escribir ni auditar: `updatedAt` no cambia.

**409**: el código nuevo es de otra sede, vigente o anulada (mismos mensajes que en el `POST`).

**404**: la sede no existe o está anulada.

**422**: un cuerpo vacío, un campo inválido o un `null` donde no se permite.

```json
{ "message": "Validation errors", "errors": [{ "field": "body", "message": "Debe enviar al menos un campo" }] }
```

### `DELETE /api/organization/branches/:id`

**200**

```json
{ "success": true, "message": "Sede anulada" }
```

**409**: algún contrato usa la sede, o está asignada a un colaborador vigente o cesado. Los colaboradores anulados no cuentan.

```json
{ "success": false, "message": "La sede tiene contratos o colaboradores asociados: no se puede anular", "code": "CONFLICT" }
```

**404**: no existe o ya estaba anulada. **422**: el id no es un UUID.

La anulación no se puede deshacer desde la API: ver [Recuperar registros anulados](#recuperar-registros-anulados).

### Auditoría de sedes

Cada alta, edición y anulación escribe una fila en `audit_logs` en la misma transacción, con `entity_type = branches` y `entity_id` igual al id de la sede:

| Operación | `action` | `old_values` → `new_values` |
| --- | --- | --- |
| `POST` | `CREATE` | `null` → los campos que tienen valor |
| `PATCH` | `UPDATE` | Solo los campos que cambiaron, antes y después |
| `DELETE` | `DELETE` | `{ "deletedAt": null }` → `{ "deletedAt": "<fecha>" }` |

`correlation_id` es el `X-Request-Id` de la petición. Un `PATCH` sin cambios, un 409 o un 422 no escriben auditoría.

---

## Catálogo de ubigeo (US-029)

Tres listas para los selects en cascada de los formularios (sedes y, desde TASK-09, colaboradores): departamento → provincia → distrito. El formulario guarda solo el código del distrito en `ubigeoId`; la dirección (`address`) lleva solo la calle.

### Reglas

- **Basta con estar autenticado**: no pide ningún permiso, porque es el catálogo público del INEI y lo usan varios formularios. Cualquier rol del seed, incluido EMPLOYEE, puede leerlo.
- **Los códigos son jerárquicos** (`DDPPdd`): el departamento son los 2 primeros dígitos del distrito y la provincia, los 4 primeros. La tabla `ubigeo` solo tiene filas de distrito; departamentos y provincias salen de esos prefijos.
- **Orden alfabético en español**, calculado en la aplicación: no depende de la collation de la base. `ÁNCASH` va después de `AMAZONAS` y `CAÑETE` después de `CANTA`. Se ordena por nombre, no por código.
- **Solo lectura**: lo carga el seed (`pnpm prisma db seed`) desde el archivo del INEI. No hay rutas para crear ni editar.
- **Cache del navegador**: las respuestas 200 llevan `Cache-Control: private, max-age=86400` (un día; `private` porque piden login). Los errores no llevan esa cabecera.

Cada elemento de las tres listas tiene la misma forma:

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` | string | Código INEI: 2 dígitos (departamento), 4 (provincia) o 6 (distrito) |
| `name` | string | Nombre en mayúsculas, con tildes |

Flujo del formulario:

1. Al abrirlo, pide `GET /departments` y llena el primer select.
2. Al elegir un departamento, pide sus provincias con el `id` del departamento y vacía los selects de provincia y distrito.
3. Al elegir una provincia, pide sus distritos con el `id` de la provincia.
4. Al guardar, envía el `id` del distrito como `ubigeoId`.

Para editar un registro que ya tiene `ubigeoId`, el formulario saca el departamento y la provincia de los primeros 2 y 4 dígitos y pide las tres listas.

### `GET /api/organization/ubigeo/departments`

```http
GET /api/organization/ubigeo/departments
Authorization: Bearer <accessToken>
```

**200**: los 25 departamentos (recortado aquí):

```json
{
  "success": true,
  "message": "Success",
  "data": [
    { "id": "01", "name": "AMAZONAS" },
    { "id": "02", "name": "ÁNCASH" },
    { "id": "03", "name": "APURÍMAC" },
    { "id": "04", "name": "AREQUIPA" }
  ]
}
```

El último es `{ "id": "25", "name": "UCAYALI" }`.

### `GET /api/organization/ubigeo/departments/:departmentId/provinces`

`departmentId`: 2 dígitos.

```http
GET /api/organization/ubigeo/departments/15/provinces
Authorization: Bearer <accessToken>
```

**200**: las 10 provincias de Lima. `LIMA` (1501) no va primero, porque se ordena por nombre:

```json
{
  "success": true,
  "message": "Success",
  "data": [
    { "id": "1502", "name": "BARRANCA" },
    { "id": "1503", "name": "CAJATAMBO" },
    { "id": "1504", "name": "CANTA" },
    { "id": "1505", "name": "CAÑETE" },
    { "id": "1506", "name": "HUARAL" },
    { "id": "1507", "name": "HUAROCHIRÍ" },
    { "id": "1508", "name": "HUAURA" },
    { "id": "1501", "name": "LIMA" },
    { "id": "1509", "name": "OYÓN" },
    { "id": "1510", "name": "YAUYOS" }
  ]
}
```

**404**: no hay ningún departamento con ese código.

```json
{ "success": false, "message": "No existe el departamento 99", "code": "NOT_FOUND" }
```

**422**: el código no tiene 2 dígitos (`A1`, `150`, `1`).

```json
{ "message": "Validation errors", "errors": [{ "field": "departmentId", "message": "El departamento debe tener 2 dígitos" }] }
```

### `GET /api/organization/ubigeo/provinces/:provinceId/districts`

`provinceId`: 4 dígitos.

```http
GET /api/organization/ubigeo/provinces/1501/districts
Authorization: Bearer <accessToken>
```

**200**: los 43 distritos de la provincia de Lima (recortado aquí):

```json
{
  "success": true,
  "message": "Success",
  "data": [
    { "id": "150102", "name": "ANCÓN" },
    { "id": "150103", "name": "ATE" },
    { "id": "150104", "name": "BARRANCO" },
    { "id": "150105", "name": "BREÑA" }
  ]
}
```

`LIMA` (150101) aparece entre `LA VICTORIA` y `LINCE`.

**404**: no hay ninguna provincia con ese código.

```json
{ "success": false, "message": "No existe la provincia 1599", "code": "NOT_FOUND" }
```

**422**: el código no tiene 4 dígitos (`15`, `15011`, `ABCD`).

```json
{ "message": "Validation errors", "errors": [{ "field": "provinceId", "message": "La provincia debe tener 4 dígitos" }] }
```

---

## Puestos (US-035)

Catálogo de cargos (`CAJERO`, `ANFITRION(A)`, `SUPERVISOR DE PLAYA`…): una fila por cargo, no por colaborador. El puesto decide quién entra en la póliza SCTR, y cada contrato apunta a uno (desde TASK-09, también cada colaborador). Desde US-034, un puesto puede pertenecer a una división.

### Reglas

- **El nombre es único en toda la tabla**, también contra los puestos anulados. Se guarda sin espacios a los lados, con un solo espacio entre palabras y en mayúsculas: `" cajero  nocturno"` y `"CAJERO NOCTURNO"` son el mismo puesto. Es como busca el Excel heredado.
- **El código lo genera el servidor** a partir del nombre: hasta 15 caracteres del nombre y 4 de un hash (`SUPERVISOR_DE_P_36f4`). Es la misma regla con que el seed creó los 95 puestos. No se envía en el cuerpo y no cambia si se renombra el puesto.
- **Los sueldos viajan como texto con 2 decimales** (`"1500.00"`) para no perder precisión. Se pueden enviar como número (`1500.5`) o como texto (`"1500.50"`). El mínimo no puede superar al máximo; en un `PATCH` con un solo monto, se compara contra el que ya estaba guardado.
- **`sctrRiskLevel` y `requiresSctr` son independientes.** Si `requiresSctr` es `false`, los reportes ignoran el nivel de riesgo.
- **Anular es un soft delete**, y responde 409 si el puesto está en uso: algún contrato lo usa, en cualquier estado, o está asignado a algún colaborador vigente o cesado (TASK-09). Los colaboradores anulados no cuentan.
- **La división es opcional (US-034).** Se envía `divisionId` y la respuesta trae `division` con id y nombre, sin el id suelto. Se valida como la asignación del colaborador de TASK-09: una división anulada cuenta como inexistente y una inactiva responde 422, y en un `PATCH` solo se valida si cambia. El id se guarda en minúsculas. Ver [División del puesto](#división-del-puesto-us-034).
- **No se aceptan** `code` (lo genera el servidor) ni `isActive` (activar y desactivar es US-038): enviarlos responde 422.
- **El seed solo crea**: volver a correrlo no pisa lo que se editó por la API.

> **Limitación hasta US-019.** El Excel heredado de SCTR (`POST /api/excel/download-sctr`) todavía lee el nivel de riesgo de la constante `SCTR_RISK_LEVELS` del código, no de esta tabla. Editar el riesgo por la API no cambia ese reporte hasta que US-019 lo genere desde la base.

### Campos del puesto

| Campo | Tipo | Reglas |
| --- | --- | --- |
| `name` | string | Obligatorio, máximo 200 caracteres. Se normaliza (ver las reglas) |
| `sctrRiskLevel` | `"BAJO"` \| `"ALTO"` | Por defecto `BAJO` |
| `requiresSctr` | boolean | Por defecto `false` |
| `minSalary`, `maxSalary` | string \| null | Opcionales. Hasta 10 enteros y 2 decimales, sin signo. Entran como número o texto y salen como texto con 2 decimales |
| `sunatOccupationCode` | string \| null | Opcional. Código de ocupación SUNAT (T-Registro), 6 dígitos |
| `divisionId` | string \| null | Solo entrada, opcional (US-034). UUID de una división que exista y esté activa |
| `division` | `{ id, name }` \| null | Solo respuesta (US-034): la división del puesto |
| `code` | string | Solo respuesta: lo genera el servidor |
| `id`, `createdAt`, `updatedAt` | string | Solo respuesta |

### `GET /api/organization/positions`

| Parámetro | Por defecto | Reglas |
| --- | --- | --- |
| `page` | 1 | Entero ≥ 1 |
| `limit` | 10 | Entero de 1 a 100 |
| `search` | — | Al menos 2 caracteres. Busca en el nombre, sin distinguir mayúsculas; `%` y `_` se buscan como texto |
| `sctrRiskLevel` | — | `BAJO` o `ALTO` |
| `requiresSctr` | — | `true` o `false` |
| `divisionId` | — | UUID: solo los puestos de esa división (US-034) |

Ordena por nombre y no muestra los anulados. Los 95 puestos del seed caben en una página con `limit=100`; para un select en el formulario del colaborador conviene un autocompletado con `search`.

```http
GET /api/organization/positions?search=anfitrion&limit=2
Authorization: Bearer <accessToken>
```

**200**

```json
{
  "success": true,
  "message": "Success",
  "data": [
    {
      "id": "139c738c-e76a-4f3b-aa34-4e2e14d877aa",
      "code": "ANFITRION_bd94",
      "name": "ANFITRION",
      "sctrRiskLevel": "ALTO",
      "requiresSctr": true,
      "minSalary": null,
      "maxSalary": null,
      "sunatOccupationCode": null,
      "division": null,
      "createdAt": "2026-11-24T04:37:38.255Z",
      "updatedAt": "2026-11-30T17:30:38.866Z"
    },
    {
      "id": "950e6407-f19a-444e-b894-7938b1e16c98",
      "code": "ANFITRION_A_b6c4",
      "name": "ANFITRION (A)",
      "sctrRiskLevel": "ALTO",
      "requiresSctr": true,
      "minSalary": null,
      "maxSalary": null,
      "sunatOccupationCode": null,
      "division": null,
      "createdAt": "2026-11-24T04:37:38.249Z",
      "updatedAt": "2026-11-30T17:30:38.852Z"
    }
  ],
  "pagination": { "page": 1, "limit": 2, "total": 20, "totalPages": 10 }
}
```

Las 20 variantes de `ANFITRION` vienen del Excel heredado; unificarlas es US-036 (opcional).

**422**: `limit` mayor que 100, `search` de 1 carácter, un `sctrRiskLevel` o `requiresSctr` inválido, un `divisionId` que no es un UUID, o un parámetro que no existe.

### `GET /api/organization/positions/:id`

**200**: el puesto, con la misma forma que cada elemento del listado.

**404**: no existe o está anulado.

```json
{ "success": false, "message": "No se encontró un puesto con el id f6aa4e11-36a2-4225-9be7-1be179fbc71d", "code": "NOT_FOUND" }
```

**422**: el id no es un UUID.

```json
{ "message": "Validation errors", "errors": [{ "field": "id", "message": "El id debe ser un UUID" }] }
```

### `POST /api/organization/positions`

```http
POST /api/organization/positions
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "name": "  supervisor   de playa ",
  "sctrRiskLevel": "ALTO",
  "requiresSctr": true,
  "minSalary": 1130,
  "maxSalary": "1800.5",
  "sunatOccupationCode": "913201"
}
```

Solo `name` es obligatorio.

**201**

```json
{
  "success": true,
  "message": "Se registró el puesto",
  "data": {
    "id": "f6aa4e11-36a2-4225-9be7-1be179fbc71d",
    "code": "SUPERVISOR_DE_P_36f4",
    "name": "SUPERVISOR DE PLAYA",
    "sctrRiskLevel": "ALTO",
    "requiresSctr": true,
    "minSalary": "1130.00",
    "maxSalary": "1800.50",
    "sunatOccupationCode": "913201",
    "division": null,
    "createdAt": "2026-12-04T14:37:28.157Z",
    "updatedAt": "2026-12-04T14:37:28.157Z"
  }
}
```

**409**: el nombre ya existe. La comparación es después de normalizar, así que `anfitrion(a)` choca con `ANFITRION(A)` del seed.

```json
{ "success": false, "message": "Ya existe un puesto con el nombre ANFITRION(A)", "code": "CONFLICT" }
```

Si el nombre es de un puesto anulado:

```json
{ "success": false, "message": "El nombre SUPERVISOR DE PLAYA pertenece a un puesto anulado: usa otro nombre", "code": "CONFLICT" }
```

**422 del schema**: cada campo con su mensaje.

```json
{
  "message": "Validation errors",
  "errors": [
    { "field": "minSalary", "message": "Debe ser un monto de hasta 10 enteros y 2 decimales, sin signo" },
    { "field": "sunatOccupationCode", "message": "El código de ocupación SUNAT debe tener 6 dígitos" }
  ]
}
```

Un campo que no se acepta (`code`, `isActive`) responde `{ "field": "body", "message": "Unrecognized key: \"code\"" }`.

**422 del rango de sueldos**: lo valida la entidad, con el formato de error de la aplicación.

```json
{ "success": false, "message": "El sueldo mínimo (2000.00) no puede ser mayor que el máximo (1500.00)", "code": "VALIDATION_ERROR" }
```

### `PATCH /api/organization/positions/:id`

Envía solo los campos que cambian. `null` borra `minSalary`, `maxSalary`, `sunatOccupationCode` o `divisionId`; `name`, `sctrRiskLevel` y `requiresSctr` no aceptan `null`. Renombrar no cambia el código.

```http
PATCH /api/organization/positions/f6aa4e11-36a2-4225-9be7-1be179fbc71d
Authorization: Bearer <accessToken>
Content-Type: application/json

{ "sctrRiskLevel": "BAJO", "requiresSctr": false, "sunatOccupationCode": null }
```

**200**: el puesto guardado, con el mensaje `"Se actualizó el puesto"`. Si nada cambió (por ejemplo, el mismo nombre en minúsculas o `1130` contra `"1130.00"`), responde 200 sin escribir ni auditar: `updatedAt` no cambia.

**422**: un solo monto que deja el mínimo por encima del máximo guardado.

```json
{ "success": false, "message": "El sueldo mínimo (1130.00) no puede ser mayor que el máximo (1000.00)", "code": "VALIDATION_ERROR" }
```

Un cuerpo vacío responde `{ "field": "body", "message": "Debe enviar al menos un campo" }`.

**409**: el nombre nuevo es de otro puesto, vigente o anulado. **404**: no existe o está anulado.

### `DELETE /api/organization/positions/:id`

**200**

```json
{ "success": true, "message": "Puesto anulado" }
```

**409**: algún contrato usa el puesto, o está asignado a un colaborador vigente o cesado. Los colaboradores anulados no cuentan.

```json
{ "success": false, "message": "El puesto tiene contratos o colaboradores asociados: no se puede anular", "code": "CONFLICT" }
```

**404**: no existe o ya estaba anulado. **422**: el id no es un UUID.

La anulación no se puede deshacer desde la API: ver [Recuperar registros anulados](#recuperar-registros-anulados).

### División del puesto (US-034)

```http
POST /api/organization/positions
Authorization: Bearer <accessToken>
Content-Type: application/json

{ "name": "cajero de valet", "divisionId": "4e6d79c9-b93c-4716-aab1-54b79015cf7d" }
```

**201**

```json
{
  "success": true,
  "message": "Se registró el puesto",
  "data": {
    "id": "96ddf3ae-4517-49e8-bdac-ac4feacfe6ce",
    "code": "CAJERO_DE_VALET_60e9",
    "name": "CAJERO DE VALET",
    "sctrRiskLevel": "BAJO",
    "requiresSctr": false,
    "minSalary": null,
    "maxSalary": null,
    "sunatOccupationCode": null,
    "division": { "id": "4e6d79c9-b93c-4716-aab1-54b79015cf7d", "name": "Valet Parking" },
    "createdAt": "2026-12-13T02:48:51.764Z",
    "updatedAt": "2026-12-13T02:48:51.764Z"
  }
}
```

| Caso | Respuesta |
| --- | --- |
| La división no existe o está anulada | 422 `La división 4e6d79c9-b93c-4716-aab1-54b79015cf7d no existe` |
| La división está inactiva (`is_active = false`) | 422 `La división <id> está inactiva` |
| `divisionId` no es un UUID | 422 del schema: `{ "field": "divisionId", "message": "Debe ser un UUID" }` |
| `PATCH` con `{ "divisionId": null }` | 200: el puesto queda sin división, sin validar nada |
| `PATCH` con la misma división en mayúsculas | 200 sin escribir ni auditar |
| `PATCH` de otro campo cuando la división actual se desactivó | 200: la división actual no se vuelve a validar |

`GET /api/organization/positions?divisionId=<id>` devuelve solo los puestos de esa división, y cada puesto trae su `division` con el nombre. Mientras una división tenga puestos no anulados, no se puede anular (ver [Divisiones](#divisiones-us-034)).

La auditoría guarda la división por id: `{ "divisionId": "<anterior>" }` → `{ "divisionId": "<nueva>" }`.

### Auditoría de puestos

Cada alta, edición y anulación escribe una fila en `audit_logs` en la misma transacción, con `entity_type = positions` y `entity_id` igual al id del puesto:

| Operación | `action` | `old_values` → `new_values` |
| --- | --- | --- |
| `POST` | `CREATE` | `null` → los campos que tienen valor, incluido el `code` generado |
| `PATCH` | `UPDATE` | Solo los campos que cambiaron, antes y después |
| `DELETE` | `DELETE` | `{ "deletedAt": null }` → `{ "deletedAt": "<fecha>" }` |

Un `PATCH` sin cambios, un 409 o un 422 no escriben auditoría.

---

## Divisiones (US-034)

Las áreas de la empresa (`ESTACIONAMIENTOS`, `VALET`, `ADM`…), cada una con un jefe opcional. Los colaboradores (TASK-09), los puestos y los contratos apuntan a una división. El alcance del jefe sobre su división es US-008b.

### Reglas

- **El código es único en toda la tabla**, también contra las divisiones anuladas. Se guarda sin espacios a los lados y en mayúsculas, con letras, dígitos y guiones, hasta 20 caracteres: `" valet "` se guarda como `VALET`. Se puede cambiar con `PATCH`.
- **El nombre no es único**: lo que identifica a la división es el código. En un select conviene mostrar `código · nombre`.
- **El jefe es opcional** y es un colaborador:
  - tiene que existir y no estar anulado; si no, 422 `El colaborador <id> no existe`;
  - tiene que estar `ACTIVO`; si está `CESADO`, `SUSPENDIDO`, `VACACIONES` o `SUBSIDIADO`, 422 `El jefe debe ser un colaborador ACTIVO`;
  - **solo se valida cuando cambia**: un jefe que después deja de estar `ACTIVO` no impide editar el nombre de la división;
  - no tiene que pertenecer a la división que dirige, y una persona puede dirigir varias;
  - el id se guarda en minúsculas: el mismo id en mayúsculas no cuenta como cambio.
- **La respuesta trae al jefe con su nombre**: `manager` con `id` y `fullName`, o `null`. No repite `managerEmployeeId`, que solo se usa para enviar.
- **Anular es un soft delete**, y responde 409 si la división está en uso: algún contrato la usa (en cualquier estado), algún colaborador vigente o cesado la tiene asignada, o algún puesto no anulado pertenece a ella. Los colaboradores y puestos anulados no cuentan. Una división con jefe y sin uso sí se anula.
- **No se puede anular a un colaborador que es jefe** de una división vigente: `DELETE /api/employees/:id` responde 409 (ver `docs/api/employees.md`). Primero hay que cambiar o quitar el jefe.
- **El jefe cesado (US-022):** cuando se registra el cese de un colaborador (`POST /api/employees/:id/termination`), las divisiones no anuladas que dirigía, activas o inactivas, quedan sin jefe (`manager: null`) en la misma petición, cada una con su fila de auditoría. El cese no se bloquea por eso, como sí la anulación: el colaborador dejó de trabajar y hay que registrarlo. Las divisiones anuladas conservan su jefe. Si ya hay reemplazo, conviene asignar primero al jefe nuevo con `PATCH` y después registrar el cese, para que la división nunca quede sin jefe. Una división tiene un solo jefe a la vez (P-11 de `docs/preguntas-rrhh.md`).
- **No se acepta** `isActive` (activar y desactivar es US-038): enviarlo responde 422.
- **El seed solo crea** `ESTACIONAMIENTOS`: volver a correrlo no pisa lo que se editó por la API.

### Campos de la división

| Campo | Tipo | Reglas |
| --- | --- | --- |
| `code` | string | Obligatorio. Letras, dígitos y guiones, hasta 20 caracteres. Se guarda en mayúsculas |
| `name` | string | Obligatorio, máximo 200 caracteres |
| `managerEmployeeId` | string \| null | Solo entrada, opcional. UUID de un colaborador `ACTIVO`. `null` quita al jefe |
| `manager` | `{ id, fullName }` \| null | Solo respuesta: el jefe con su nombre completo |
| `id`, `createdAt`, `updatedAt` | string | Solo respuesta |

### `GET /api/organization/divisions`

| Parámetro | Por defecto | Reglas |
| --- | --- | --- |
| `page` | 1 | Entero ≥ 1 |
| `limit` | 20 | Entero de 1 a 100 |
| `search` | — | Al menos 2 caracteres. Busca en el código y el nombre, sin distinguir mayúsculas; `%` y `_` se buscan como texto |

Ordena por código y no muestra las anuladas. Para el select de división en la ficha del colaborador alcanza con `limit=100`.

```http
GET /api/organization/divisions?limit=3
Authorization: Bearer <accessToken>
```

**200**

```json
{
  "success": true,
  "message": "Success",
  "data": [
    {
      "id": "f665e955-1ab2-41d3-a5a3-d022355ba770",
      "code": "ADM",
      "name": "Administración",
      "manager": null,
      "createdAt": "2026-12-13T02:48:36.148Z",
      "updatedAt": "2026-12-13T02:48:36.148Z"
    },
    {
      "id": "9da60981-72b4-46ad-9868-a9b33d4e2f21",
      "code": "ESTACIONAMIENTOS",
      "name": "Estacionamientos",
      "manager": null,
      "createdAt": "2026-12-13T02:48:05.669Z",
      "updatedAt": "2026-12-13T02:48:05.669Z"
    },
    {
      "id": "4e6d79c9-b93c-4716-aab1-54b79015cf7d",
      "code": "VALET",
      "name": "Valet",
      "manager": { "id": "8d69a270-5750-44fc-ac4f-1dc865addea3", "fullName": "CARLOS ALBERTO RAMIREZ TORRES" },
      "createdAt": "2026-12-13T02:48:36.104Z",
      "updatedAt": "2026-12-13T02:48:36.104Z"
    }
  ],
  "pagination": { "page": 1, "limit": 3, "total": 3, "totalPages": 1 }
}
```

Los nombres de los jefes de toda la página se leen con una sola consulta.

**422**: `limit` mayor que 100, `page` o `limit` con decimales, `search` de 1 carácter, o un parámetro que no existe.

### `GET /api/organization/divisions/:id`

**200**: la división, con la misma forma que cada elemento del listado.

**404**: no existe o está anulada.

```json
{ "success": false, "message": "No se encontró una división con el id 00000000-0000-4000-8000-000000000000", "code": "NOT_FOUND" }
```

**422**: el id no es un UUID.

```json
{ "message": "Validation errors", "errors": [{ "field": "id", "message": "El id debe ser un UUID" }] }
```

### `POST /api/organization/divisions`

```http
POST /api/organization/divisions
Authorization: Bearer <accessToken>
Content-Type: application/json

{ "code": " valet ", "name": "  Valet  ", "managerEmployeeId": "8D69A270-5750-44FC-AC4F-1DC865ADDEA3" }
```

`code` y `name` son obligatorios.

**201**

```json
{
  "success": true,
  "message": "Se registró la división",
  "data": {
    "id": "4e6d79c9-b93c-4716-aab1-54b79015cf7d",
    "code": "VALET",
    "name": "Valet",
    "manager": { "id": "8d69a270-5750-44fc-ac4f-1dc865addea3", "fullName": "CARLOS ALBERTO RAMIREZ TORRES" },
    "createdAt": "2026-12-13T02:48:36.104Z",
    "updatedAt": "2026-12-13T02:48:36.104Z"
  }
}
```

**409**: el código ya existe, aunque llegue en minúsculas.

```json
{ "success": false, "message": "Ya existe una división con el código VALET", "code": "CONFLICT" }
```

Si el código es de una división anulada:

```json
{ "success": false, "message": "El código VALET pertenece a una división anulada: usa otro código", "code": "CONFLICT" }
```

**422 del jefe**: lo valida el caso de uso, con el formato de error de la aplicación.

```json
{ "success": false, "message": "El colaborador 00000000-0000-4000-8000-000000000000 no existe", "code": "VALIDATION_ERROR" }
```

```json
{ "success": false, "message": "El jefe debe ser un colaborador ACTIVO", "code": "VALIDATION_ERROR" }
```

**422 del schema**: cada campo con su mensaje.

```json
{
  "message": "Validation errors",
  "errors": [
    { "field": "code", "message": "Solo letras, dígitos y guiones" },
    { "field": "name", "message": "Es obligatorio" },
    { "field": "managerEmployeeId", "message": "Debe ser un UUID" },
    { "field": "body", "message": "Unrecognized key: \"isActive\"" }
  ]
}
```

### `PATCH /api/organization/divisions/:id`

Envía solo los campos que cambian. `null` en `managerEmployeeId` quita al jefe; `code` y `name` no aceptan `null`.

```http
PATCH /api/organization/divisions/4e6d79c9-b93c-4716-aab1-54b79015cf7d
Authorization: Bearer <accessToken>
Content-Type: application/json

{ "name": "Valet Parking", "managerEmployeeId": null }
```

**200**

```json
{
  "success": true,
  "message": "Se actualizó la división",
  "data": {
    "id": "4e6d79c9-b93c-4716-aab1-54b79015cf7d",
    "code": "VALET",
    "name": "Valet Parking",
    "manager": null,
    "createdAt": "2026-12-13T02:48:36.104Z",
    "updatedAt": "2026-12-13T02:48:41.200Z"
  }
}
```

Si nada cambió (por ejemplo, el mismo código en minúsculas o el mismo jefe en mayúsculas), responde 200 sin escribir ni auditar: `updatedAt` no cambia.

**409**: el código nuevo es de otra división, vigente o anulada.

```json
{ "success": false, "message": "Ya existe una división con el código ADM", "code": "CONFLICT" }
```

**422**: el jefe nuevo no existe, está anulado o no está `ACTIVO`. Un cuerpo vacío responde `{ "field": "body", "message": "Debe enviar al menos un campo" }`. **404**: no existe o está anulada.

### `DELETE /api/organization/divisions/:id`

**200**

```json
{ "success": true, "message": "División anulada" }
```

**409**: algún contrato la usa, o la tiene asignada un colaborador vigente o cesado, o le pertenece un puesto no anulado.

```json
{ "success": false, "message": "La división tiene contratos, colaboradores o puestos asociados: no se puede anular", "code": "CONFLICT" }
```

**404**: no existe o ya estaba anulada. **422**: el id no es un UUID.

Después de anularla, el código sigue ocupado (409 al reutilizarlo) y la división no se puede asignar a un colaborador ni a un puesto (422 `La división <id> no existe`). La anulación no se puede deshacer desde la API: ver [Recuperar registros anulados](#recuperar-registros-anulados).

### Auditoría de divisiones

Cada alta, edición y anulación escribe una fila en `audit_logs` en la misma transacción, con `entity_type = divisions` y `entity_id` igual al id de la división:

| Operación | `action` | `old_values` → `new_values` |
| --- | --- | --- |
| `POST` | `CREATE` | `null` → los campos que tienen valor |
| `PATCH` | `UPDATE` | Solo los campos que cambiaron, antes y después |
| `DELETE` | `DELETE` | `{ "deletedAt": null }` → `{ "deletedAt": "<fecha>" }` |

El jefe se guarda por id, no por nombre. Quitarlo deja:

```json
{
  "action": "UPDATE",
  "oldValues": { "name": "Valet", "managerEmployeeId": "8d69a270-5750-44fc-ac4f-1dc865addea3" },
  "newValues": { "name": "Valet Parking", "managerEmployeeId": null }
}
```

Un `PATCH` sin cambios, un 409 o un 422 no escriben auditoría.

**Por el cese de su jefe (US-022)**, cada división que queda sin jefe escribe una fila `UPDATE` con solo el jefe, y con el mismo actor y el mismo `correlationId` que el cese del colaborador:

```json
{
  "action": "UPDATE",
  "oldValues": { "managerEmployeeId": "8d69a270-5750-44fc-ac4f-1dc865addea3" },
  "newValues": { "managerEmployeeId": null }
}
```

Si otra petición le cambió el jefe a la división un instante antes, esa división no se toca y no escribe fila.

---

## Recuperar registros anulados

La API no tiene una ruta para deshacer una anulación. Queda anotada como US-090 en la bolsa de opcionales (`docs/scrum/07-sprints-etapas-3-6.md` §6.2), y entra si las anulaciones por error pasan seguido o RR. HH. la pide. Mientras tanto:

- **El front pide confirmación antes de anular**, con un mensaje como *«Esta acción no se puede deshacer desde la aplicación»*.
- **Si se anuló por error**, alguien con acceso a la base la recupera con SQL. No hay choques: el código de una sede o de una división y el nombre de un puesto siguen ocupados mientras están anulados, así que nadie pudo tomarlos. La fila vuelve tal cual, con su id y su historial.

1. Buscar el id, las más recientes primero. También está en la fila `DELETE` de `audit_logs`.

   ```sql
   SELECT id, code, name, deleted_at
   FROM branches                          -- o positions, o divisions
   WHERE deleted_at IS NOT NULL
   ORDER BY deleted_at DESC;
   ```

2. Recuperarla y escribir su fila de auditoría en la misma transacción. Para un puesto o una división, cambia `branches` por `positions` o `divisions` en las tres líneas marcadas con `-- ←`.

   ```sql
   BEGIN;
   WITH previous AS (
     SELECT id, deleted_at
     FROM branches                                              -- ←
     WHERE id = '<id>' AND deleted_at IS NOT NULL
   ), restored AS (
     UPDATE branches AS t SET deleted_at = NULL, updated_at = now()   -- ←
     FROM previous WHERE t.id = previous.id
     RETURNING t.id, previous.deleted_at
   )
   INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, old_values, new_values)
   SELECT gen_random_uuid(), NULL, 'UPDATE', 'branches', id::text,     -- ←
          jsonb_build_object('deletedAt', to_char(deleted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
          jsonb_build_object('deletedAt', NULL)
   FROM restored;
   COMMIT;
   ```

   - `INSERT 0 1`: se recuperó.
   - `INSERT 0 0`: el id no existe o no estaba anulado; no cambió nada.

La fila de auditoría queda con `action = UPDATE`, `actor_user_id` nulo (es una operación manual) y `{ "deletedAt": "<fecha>" }` → `{ "deletedAt": null }`. Después de recuperarla, la sede, el puesto o la división vuelven a aparecer en el listado y en `GET /:id`. Una división recuperada conserva el jefe que tenía; si ese colaborador ya no está `ACTIVO`, conviene quitarlo con un `PATCH`.

---

## Ver la auditoría

```sql
SELECT action, entity_type, entity_id, old_values, new_values, created_at
FROM audit_logs
WHERE entity_type IN ('employer', 'branches', 'positions', 'divisions')
ORDER BY created_at DESC
LIMIT 10;
```

## Uso desde otros módulos

Otros módulos leen el empleador con la función que exporta `modules/organization/index.ts`, nunca con Prisma directamente:

```ts
import { readEmployer } from '../organization';

const employer = await readEmployer(); // EmployerOutput; lanza 404 si falta la fila
```

Las plantillas de contrato siguen con sus datos embebidos hasta US-012.

Las sedes validan `ubigeoId` con el mismo repositorio de ubigeo que arma `index.ts`, no con una consulta propia.

Desde TASK-09, `index.ts` exporta además:

| Export | Para qué | Quién lo usa |
| --- | --- | --- |
| `organizationUnits.findUnits(kind, ids)` | Sedes, puestos o divisiones por id (`kind`: `branch`, `position` o `division`), con `name`, `isActive` y `annulled`. Devuelve también las inactivas y las anuladas: el consumidor decide qué acepta | `employees`, para validar la asignación y mostrar los nombres |
| `ubigeoExists(id)` | Si un código de distrito existe en el catálogo | `employees`, para validar `ubigeoId` |
| `buildOrganizationRouter({ employeeUsage })` | Arma el router de `/api/organization` | `src/app.ts` |
| `organizationUnits.findDivisionsManagedBy(employeeId)` (US-034) | Las divisiones vigentes que dirige un colaborador, con `name`. Las anuladas no cuentan | `employees`, para no anular a un jefe; también lo usará US-008b para el alcance del jefe |
| `organizationEventHandlers.onEmployeeTerminated(event)` (US-022) | Consumidor de `EmployeeTerminated`: deja sin jefe las divisiones vigentes del cesado | `src/app.ts`, que lo suscribe al bus como `organization.clearTerminatedManager` (ver `docs/api/events.md`) |

**Lo que `organization` lee de los colaboradores.** `organization` no lee la tabla `employees`, que es de otro módulo: declara sus puertos y `src/app.ts` le inyecta `employeeAssignments`, que exporta `employees`. Por eso el router es una fábrica y no una constante. `organization` nunca importa `employees`; la dependencia va solo de `employees` a `organization`, sin ciclo.

| Puerto de `organization` | Métodos | Para qué |
| --- | --- | --- |
| `IBranchEmployeesReader` (TASK-09) | `hasEmployeesInBranch(id)` | Sede en uso |
| `IPositionEmployeesReader` (TASK-09) | `hasEmployeesInPosition(id)` | Puesto en uso |
| `IDivisionEmployeesReader` (US-034) | `findEmployees(ids)`, `hasEmployeesInDivision(id)` | Validar y nombrar al jefe; división en uso |

Los puestos leen las divisiones con su propio puerto, `IPositionDivisionReader`, que cumple `PrismaDivisionRepository`. Las dos tablas son del mismo módulo, así que se conectan dentro de `organization/index.ts`.

`findManagedBy` y `clearManager` están en `IDivisionRepository` (el puerto de las divisiones) porque los usa un caso de uso del propio módulo, `ClearTerminatedManagerUseCase`. `organization` no conoce a `employees` ni al bus: recibe el evento como un tipo de `shared/events`.

## Pruebas

- **Unitarias**:
  - `src/modules/organization/employer/**/*.test.ts`: el dígito verificador del RUC, la entidad y los dos casos de uso.
  - `src/modules/organization/branches/**/*.test.ts`: la entidad y los cinco casos de uso, con los fakes de `tests/helpers/branch-fakes.ts`. La anulación prueba los contratos, los colaboradores (TASK-09) y que con contratos ya no consulta los colaboradores.
  - `src/modules/organization/ubigeo/**/*.test.ts`: el orden en español y los tres casos de uso, incluidos los dos 404.
  - `src/modules/organization/positions/**/*.test.ts`: la entidad (normalización del nombre, código igual al del seed, sueldos y rango en un `PATCH` parcial, la división en minúsculas) y los cinco casos de uso, con los fakes de `tests/helpers/position-fakes.ts`. La anulación prueba los contratos, los colaboradores (TASK-09) y que con contratos ya no consulta los colaboradores. La división (US-034): los tres 422, que solo se valida si cambia y una sola consulta para nombrar las de una página.
  - `src/modules/organization/divisions/**/*.test.ts` (US-034): la entidad (normalización, invariantes, `withPatch`), los cinco casos de uso con los fakes de `tests/helpers/division-fakes.ts` (el jefe solo se valida si cambia, una sola consulta para los jefes de una página, la anulación sin consultar colaboradores si ya está en uso) y el repositorio, que relanza cualquier error que no sea P2025.
  - El jefe cesado (US-022): `clear-terminated-manager.use-case.test.ts` (una fila de auditoría por división, y nada si no dirigía ninguna) y `divisions.repository.test.ts` (`clearManager` cambia todas en una transacción, devuelve cuántas cambió y no audita la que ya tenía otro jefe).
- **e2e**:
  - `tests/e2e/employer-table.e2e.test.ts`: la base rechaza una segunda fila de empleador.
  - `tests/e2e/organization.e2e.test.ts`: permisos, 422, auditoría y `PUT` sin cambios del empleador.
  - `tests/e2e/branches-table.e2e.test.ts`: la base rechaza un `kind` o un código SUNAT inválidos.
  - `tests/e2e/organization-branches.e2e.test.ts`: la matriz de permisos de las cinco rutas, alta, edición y anulación con su fila de auditoría, los 409 por código y por sede con contrato, los 422 y la paginación.
  - `tests/e2e/organization-ubigeo.e2e.test.ts`: las tres listas con un usuario EMPLOYEE (conteos y orden), los 404, los 422, el 401 y la cabecera `Cache-Control`.
  - `tests/e2e/positions-table.e2e.test.ts`: la base rechaza un código SUNAT inválido, un sueldo negativo y un mínimo mayor que el máximo.
  - `tests/e2e/organization-positions.e2e.test.ts`: la matriz de permisos, alta (sueldos como número o texto), los 409 por nombre vigente o anulado, los 422, filtros y paginación, `PATCH` parcial con el rango de sueldos, y la anulación con contrato, todo con su fila de auditoría.
  - `tests/e2e/organization-in-use-employees.e2e.test.ts` (TASK-09): una sede o un puesto con un colaborador vigente o cesado responde 409, y con uno anulado se anula.
  - `tests/e2e/organization-divisions.e2e.test.ts` (US-034): la matriz de permisos, alta con y sin jefe, los 409 por código vigente o anulado, los 422 del jefe (inexistente, anulado, cesado, de vacaciones) y del schema, listado y detalle con el nombre del jefe, y la edición (cambiar y quitar el jefe, sin cambios no escribe, un jefe que dejó de estar `ACTIVO` no bloquea).
  - `tests/e2e/organization-divisions-in-use.e2e.test.ts` (US-034): la anulación con su auditoría, los 409 por contrato, colaborador vigente o cesado y puesto, lo que no bloquea, y el 409 al anular a un colaborador que es jefe.
  - `tests/e2e/organization-positions-division.e2e.test.ts` (US-034): puestos con división (alta, 422, edición, filtro, detalle) y la división con un puesto que no se puede anular.
  - `tests/e2e/employees-termination.e2e.test.ts` (US-022): al cesar a un jefe, sus divisiones vigentes (también la inactiva) quedan sin jefe, con una fila de auditoría por división con el actor y el `correlationId` del cese; la anulada conserva su jefe, las de otro jefe no cambian, y la que otra petición ya reasignó no se toca.
- **Postman** (`docs/postman/Kontrak-API.postman_collection.json`): ejecuta antes la carpeta `1. Auth`.
  - `9. Organización · empleador (US-031)`: el primer request guarda los datos y el último los restaura.
  - `10. Organización · sedes (US-033)`: crea sedes con códigos únicos por corrida y al final las anula.
  - `11. Organización · ubigeo (US-029)`: solo lectura; recorre la cascada Lima → Lima → distritos con el usuario EMPLOYEE.
  - `12. Organización · puestos (US-035)`: crea puestos con nombres únicos por corrida y al final los anula.
  - `13. Colaboradores · asignación (TASK-09)`: crea sedes, puestos y colaboradores asignados, prueba los 409 por sedes y puestos en uso, y al final lo anula todo.
  - `14. Organización · divisiones (US-034)`: crea dos colaboradores y dos divisiones con códigos únicos por corrida, prueba el jefe, los 403, 409 y 422, un puesto con división, la anulación bloqueada por ese puesto y el 409 al anular a un jefe, y al final lo anula todo.
  - `15. Colaboradores · cese (US-022)`: además del cese, cesa al jefe de una división creada en la corrida, comprueba que queda sin jefe y que el cesado ya no se puede asignar como jefe (422), y al final lo anula todo.
