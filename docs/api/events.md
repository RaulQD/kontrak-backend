# Eventos entre módulos

Desde US-022, un módulo puede avisar a los demás que pasó algo, sin llamarlos ni conocerlos: **publica un evento**, y los módulos que se suscribieron hacen lo suyo. El primero es `EmployeeTerminated`, el cese de un colaborador.

| Qué | Dónde |
| --- | --- |
| El bus (genérico, no sabe de colaboradores ni de cuentas) | `src/platform/events/event-bus.ts` |
| El catálogo de eventos y sus contratos | `src/shared/events/integration-events.ts` |
| Las suscripciones (quién escucha qué) | `src/app.ts`, dentro de `buildApp` |

## Cómo funciona

1. **Un bus por app.** `buildApp` crea el bus y registra a los consumidores. No es una variable global: los e2e llaman a `buildApp()` muchas veces, y con un bus global cada llamada sumaría otra suscripción y los efectos se repetirían.
2. **Se publica después del commit.** El caso de uso guarda su cambio, espera a que la transacción termine y recién entonces publica. Si el cambio no se guardó, no hay evento.
3. **Los consumidores corren en la misma petición.** `publish` los llama a todos a la vez y **espera** a que terminen antes de seguir. Por eso comparten el contexto de la petición: la auditoría que escriben lleva el mismo actor y el mismo `correlationId` que el cambio que publicó el evento.
4. **Un consumidor que falla no corta a los demás ni revierte nada.** `publish` nunca lanza: registra el fallo en el log y la petición responde igual. El cambio que publicó el evento ya está guardado y es un hecho.
5. **El payload llega congelado** (`Object.freeze` sobre una copia): un consumidor no puede cambiarle los datos a otro. Por eso las fechas viajan como texto: `Object.freeze` no congela un `Date`.

Quien publica ve solo `IntegrationEventPublisher` (el método `publish`), declarado en `shared/events`, como `AuditContextProvider` para la auditoría. La capa de aplicación de los módulos nunca importa `platform`.

## Catálogo

### `EmployeeTerminated`

Lo publica `TerminateEmployeeUseCase` (`modules/employees`) después de guardar el cese de un colaborador: `POST /api/employees/:id/termination` (ver `docs/api/employees.md`).

| Campo | Tipo | Ejemplo |
| --- | --- | --- |
| `employeeId` | UUID | `"9ded692a-0ab2-4518-83f5-23b2a77a815f"` |
| `terminationDate` | `YYYY-MM-DD` | `"2026-12-19"`: el último día de trabajo |
| `reason` | uno de los motivos de cese | `"RENUNCIA"` |
| `occurredAt` | ISO 8601 con hora | `"2026-12-20T04:25:33.306Z"`: cuándo se registró |

No lleva `terminationReasonDetail`: los consumidores no lo necesitan y puede contener datos sensibles (D9 de US-022).

| Consumidor (nombre en el log) | Módulo | Qué hace | Auditoría |
| --- | --- | --- | --- |
| `auth.deactivateEmployeeUser` | `auth` (`DeactivateEmployeeUserUseCase`) | Si el colaborador tiene una cuenta viva, la desactiva (`is_active = false`), marca `tokens_revoked_at` y revoca sus refresh tokens, en una transacción. Sin cuenta, o con la cuenta ya inactiva, no hace nada | `users`: `{ "isActive": true }` → `{ "isActive": false }` |
| `organization.clearTerminatedManager` | `organization` (`ClearTerminatedManagerUseCase`) | Quita al cesado como jefe de las divisiones no anuladas que dirigía (`manager_employee_id = null`). Si otra petición ya le puso otro jefe a una, esa no se toca | `divisions`, una fila por división: `{ "managerEmployeeId": "<id>" }` → `{ "managerEmployeeId": null }` |

**Próximos consumidores:** contratos (Etapa 2) y seguros (Etapa 3), según las notas técnicas de US-022 en `docs/scrum/06-sprints-etapas-0-2.md`.

## Cuando un consumidor falla

La petición responde 200 y queda un error en el log con estos datos:

```json
{
  "event": "EmployeeTerminated",
  "handler": "auth.deactivateEmployeeUser",
  "correlationId": "818a6356-cb90-40a8-a07d-751fbf9a70fa",
  "err": { "message": "…" },
  "msg": "Falló un consumidor de evento; el cambio que lo publicó se mantiene"
}
```

El `correlationId` es el `X-Request-Id` de la respuesta y el de las filas de `audit_logs` de esa petición. El efecto que falló se aplica a mano: con las consultas de abajo se encuentra lo que quedó pendiente.

## Límites

- **Sin outbox.** El evento vive en memoria. Si el proceso se cae justo entre el commit y el `publish` (milisegundos), el evento se pierde: el colaborador queda cesado, pero su cuenta sigue activa o sigue como jefe. Si con los consumidores de contratos y seguros esto pasa a ser crítico, el paso siguiente es una tabla *outbox* escrita en la misma transacción que el cambio, y un proceso que la despache.
- **La petición espera a los consumidores.** Hoy son dos transacciones chicas. Un consumidor lento (un correo, una API externa) no debería hacer su trabajo dentro del `publish`: debería encolarlo.
- **Solo dentro de una petición HTTP.** Los consumidores escriben auditoría con `currentAuditContext`, que necesita un actor. Un cese que venga de la importación del Excel (US-023), fuera de una petición, va a necesitar un actor de sistema.

## Encontrar efectos que no se aplicaron

Cuentas activas de colaboradores cesados (el consumidor de `auth` no corrió o falló):

```sql
SELECT u.id AS user_id, u.email, e.id AS employee_id, e.full_name, e.termination_date
FROM users u
JOIN employees e ON e.id = u.employee_id
WHERE e.status = 'CESADO' AND u.is_active AND u.deleted_at IS NULL;
```

Divisiones vigentes con un jefe cesado (el consumidor de `organization` no corrió o falló):

```sql
SELECT d.id, d.code, d.name, e.full_name AS jefe, e.termination_date
FROM divisions d
JOIN employees e ON e.id = d.manager_employee_id
WHERE e.status = 'CESADO' AND d.deleted_at IS NULL;
```

Las dos deberían volver vacías. Una cuenta se desactiva con `UPDATE users SET is_active = false, tokens_revoked_at = now(), updated_at = now() WHERE id = '<user_id>';` (y `UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = '<user_id>' AND revoked_at IS NULL;`). El jefe de una división se cambia o se quita con `PATCH /api/organization/divisions/:id`, que deja su auditoría.

**Un cesado antes de US-022** (por ejemplo, el de `dev-data.ts`, o uno importado del Excel) puede aparecer en estas consultas sin que haya fallado nada: su cese no pasó por la API y no publicó ningún evento.

## Agregar un evento o un consumidor

**Un evento nuevo:**
1. Su contrato en `src/shared/events/integration-events.ts`: un `type` con campos `readonly`, solo texto, números y booleanos (nada de `Date`), y lo mínimo que necesitan los consumidores.
2. Su nombre en el mapa `IntegrationEvents`. Desde ahí, `publish` y `subscribe` exigen el payload correcto.
3. El caso de uso recibe `IntegrationEventPublisher` y publica **después** de que el repositorio terminó su transacción (con `await`).
4. Una sección en este archivo.

**Un consumidor nuevo:**
1. Un caso de uso en el módulo que reacciona, que reciba solo lo que necesita del payload (por ejemplo, el `employeeId`).
2. Que sea idempotente: si el evento llegara dos veces, no tiene que romper nada ni escribir otra fila de auditoría.
3. Exportarlo desde el `index.ts` del módulo, en un objeto `<módulo>EventHandlers`, como `authEventHandlers` y `organizationEventHandlers`.
4. Suscribirlo en `app.ts` con un nombre `<módulo>.<acción>` (sale en el log si falla).
5. Una fila en la tabla de consumidores del evento, en este archivo.

## Pruebas

- **Unitarias:**
  - `src/platform/events/event-bus.test.ts`: entrega a todos los suscriptores del evento, espera a que terminen, un consumidor que falla (con promesa rechazada o con `throw` síncrono) no corta a los demás y queda en el log con su `correlationId`, y el payload llega congelado.
  - `terminate-employee.use-case.test.ts`: el evento se publica una vez, cuando la transacción del cese ya terminó, y no se publica si el cese no se guarda o las reglas lo rechazan.
  - `deactivate-employee-user.use-case.test.ts` y `clear-terminated-manager.use-case.test.ts`: los dos consumidores.
- **e2e:** `tests/e2e/employees-termination.e2e.test.ts`: la cuenta del cesado (token 401, refresh 401, login 403, sin refresh tokens vivos, auditoría con el mismo `correlationId`) y las divisiones del jefe cesado.
- **Postman:** la carpeta 15 (`Colaboradores · cese`) prueba que la división del jefe cesado queda sin jefe. La desactivación de la cuenta no se puede probar desde Postman hasta que exista la API de cuentas (US-087).
