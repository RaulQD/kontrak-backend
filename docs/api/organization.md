# API de organización (`/api/organization`)

Módulo `modules/organization`. Por ahora solo tiene los datos del empleador (US-031). La estructura organizativa llega con US-033.

Todas las rutas exigen `Authorization: Bearer <accessToken>` (se obtiene con `POST /api/auth/login`).

## Endpoints y permisos

| Endpoint | Permiso | Éxito | Errores |
| --- | --- | --- | --- |
| `GET /api/organization/employer` | `organizacion:leer` | 200 | 401 · 403 · 404 |
| `PUT /api/organization/employer` | `organizacion:editar` | 200 | 401 · 403 · 404 · 422 |

Qué puede hacer cada rol del seed:

| Acción | SUPER_ADMIN | HR_ADMIN | HR_ANALYST | MANAGER | EMPLOYEE |
| --- | :---: | :---: | :---: | :---: | :---: |
| Ver los datos del empleador | ✓ | ✓ | ✓ | ✓ | — |
| Editarlos | ✓ | ✓ | — | — | — |

## El empleador es una sola fila

La tabla `employer` tiene una sola fila, con `id = 1`. La base garantiza que no haya otra con el CHECK `employer_single_row`. Por eso las rutas no llevan `:id`, y no hay `POST` ni `DELETE`.

El seed crea la fila con la constante `EMPLOYER` de `prisma/seed.ts` solo si falta. Una vez editada por la API, volver a correr el seed no la cambia.

Si la fila no existe (base sin seed), las dos rutas responden 404:

```json
{ "success": false, "message": "Los datos del empleador no están cargados: corre pnpm prisma db seed", "code": "NOT_FOUND" }
```

## Campos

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

## `GET /api/organization/employer`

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

**401** (sin token)

```json
{ "success": false, "message": "Token de acceso requerido", "code": "UNAUTHORIZED" }
```

**403** (por ejemplo, con el rol EMPLOYEE)

```json
{ "success": false, "message": "No tienes permisos para consultar la estructura organizacional", "code": "FORBIDDEN" }
```

## `PUT /api/organization/employer`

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

**403** (por ejemplo, con HR_ANALYST o MANAGER, que solo pueden leer)

```json
{ "success": false, "message": "No tienes permisos para editar la estructura organizacional", "code": "FORBIDDEN" }
```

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

## Auditoría

Cada `PUT` que cambia algo escribe una fila en `audit_logs`, en la misma transacción que la edición:

| Columna | Valor |
| --- | --- |
| `action` | `UPDATE` |
| `entity_type` | `employer` |
| `entity_id` | `1` |
| `old_values` / `new_values` | Solo los campos que cambiaron, con el valor anterior y el nuevo |
| `correlation_id` | El `X-Request-Id` de la petición |

Un `PUT` con los mismos datos responde 200 con los datos actuales, sin escribir ni auditar: `updatedAt` no cambia.

Para ver las últimas ediciones:

```sql
SELECT action, old_values, new_values, created_at
FROM audit_logs
WHERE entity_type = 'employer'
ORDER BY created_at DESC
LIMIT 5;
```

## Uso desde otros módulos

Otros módulos leen el empleador con la función que exporta `modules/organization/index.ts`, nunca con Prisma directamente:

```ts
import { readEmployer } from '../organization';

const employer = await readEmployer(); // EmployerOutput; lanza 404 si falta la fila
```

Las plantillas de contrato siguen con sus datos embebidos hasta US-012.

## Pruebas

- **Unitarias**: `src/modules/organization/**/*.test.ts`, con el dígito verificador del RUC, la entidad y los dos casos de uso.
- **e2e**:
  - `tests/e2e/employer-table.e2e.test.ts`: la base rechaza una segunda fila.
  - `tests/e2e/organization.e2e.test.ts`: la matriz de permisos por rol, los 422, la auditoría y que un `PUT` sin cambios no escribe.
- **Postman**: carpeta `9. Organización · empleador (US-031)` de `docs/postman/Kontrak-API.postman_collection.json`. Ejecuta antes la carpeta `1. Auth`. El primer request guarda los datos actuales y el último los restaura.
