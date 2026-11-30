# API de organización (`/api/organization`)

Módulo `modules/organization`. Tiene tres submódulos: los datos del empleador (US-031), las sedes (US-033) y el catálogo de ubigeo (US-029). Divisiones y puestos llegan con US-034 y US-035.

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

Qué puede hacer cada rol del seed:

| Acción | Permiso | SUPER_ADMIN | HR_ADMIN | HR_ANALYST | MANAGER | EMPLOYEE |
| --- | --- | :---: | :---: | :---: | :---: | :---: |
| Ver el empleador y las sedes | `organizacion:leer` | ✓ | ✓ | ✓ | ✓ | — |
| Crear sedes | `organizacion:crear` | ✓ | ✓ | — | — | — |
| Editar el empleador y las sedes | `organizacion:editar` | ✓ | ✓ | — | — | — |
| Anular sedes | `organizacion:anular` | ✓ | ✓ | — | — | — |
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
- **No se puede anular una sede que usa algún contrato**, en cualquier estado: responde 409. Cuando exista `employees.branch_id` (TASK-09), también contarán los colaboradores.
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

**409**: algún contrato usa la sede.

```json
{ "success": false, "message": "La sede tiene contratos asociados: no se puede anular", "code": "CONFLICT" }
```

**404**: no existe o ya estaba anulada. **422**: el id no es un UUID.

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

## Ver la auditoría

```sql
SELECT action, entity_type, entity_id, old_values, new_values, created_at
FROM audit_logs
WHERE entity_type IN ('employer', 'branches')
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

Las sedes validan `ubigeoId` con el mismo repositorio de ubigeo que arma `index.ts`, no con una consulta propia. Colaboradores todavía tiene su propio lector de ubigeo; en TASK-09 pasará a usar el de `organization`.

## Pruebas

- **Unitarias**:
  - `src/modules/organization/employer/**/*.test.ts`: el dígito verificador del RUC, la entidad y los dos casos de uso.
  - `src/modules/organization/branches/**/*.test.ts`: la entidad y los cinco casos de uso, con los fakes de `tests/helpers/branch-fakes.ts`.
  - `src/modules/organization/ubigeo/**/*.test.ts`: el orden en español y los tres casos de uso, incluidos los dos 404.
- **e2e**:
  - `tests/e2e/employer-table.e2e.test.ts`: la base rechaza una segunda fila de empleador.
  - `tests/e2e/organization.e2e.test.ts`: permisos, 422, auditoría y `PUT` sin cambios del empleador.
  - `tests/e2e/branches-table.e2e.test.ts`: la base rechaza un `kind` o un código SUNAT inválidos.
  - `tests/e2e/organization-branches.e2e.test.ts`: la matriz de permisos de las cinco rutas, alta, edición y anulación con su fila de auditoría, los 409 por código y por sede con contrato, los 422 y la paginación.
  - `tests/e2e/organization-ubigeo.e2e.test.ts`: las tres listas con un usuario EMPLOYEE (conteos y orden), los 404, los 422, el 401 y la cabecera `Cache-Control`.
- **Postman** (`docs/postman/Kontrak-API.postman_collection.json`): ejecuta antes la carpeta `1. Auth`.
  - `9. Organización · empleador (US-031)`: el primer request guarda los datos y el último los restaura.
  - `10. Organización · sedes (US-033)`: crea sedes con códigos únicos por corrida y al final las anula.
  - `11. Organización · ubigeo (US-029)`: solo lectura; recorre la cascada Lima → Lima → distritos con el usuario EMPLOYEE.
