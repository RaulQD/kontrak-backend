# Planificación Scrum — Kontrak HRIS

Planificación completa de la conversión de `kontrak-backend` en un HRIS para Perú, derivada del plan maestro [`../plan_sistema_rrhh_hris.md`](../plan_sistema_rrhh_hris.md) (ver especialmente §7.2 Decisiones resueltas).

| Documento | Contenido | Elaborado por |
|---|---|---|
| [`01-product-backlog.md`](./01-product-backlog.md) | Visión, personas, 15 épicas (EP-01…EP-15), 85 historias de usuario (US-001…US-085) con criterios de aceptación Gherkin, prioridades MoSCoW, RNF, fuera de alcance y preguntas abiertas al cliente | agente `product-manager` |
| [`02-plan-de-sprints.md`](./02-plan-de-sprints.md) | Marco Scrum adaptado a 1 dev, estimación de las 85 US (256 pts), 17 sprints con fechas (2026-07-13 → 2027-04-03), subtareas técnicas de Fases 0–1, DoR/DoD, spikes, riesgos por sprint, métricas e hitos de release | agente `scrum-master` |
| [`03-plan-2-devs.md`](./03-plan-2-devs.md) | Plan paralelo para 2 desarrolladores, Sprints 3 a 5. Vigencia vencida el 2026-09-19 | — |
| [`04-us-020-maestro-empleados.md`](./04-us-020-maestro-empleados.md) | Especificación de US-020 (CRUD de la ficha del empleado) | — |
| [`05-plan-de-implementacion.md`](./05-plan-de-implementacion.md) | **Plan vigente desde el 2026-11-15.** Etapas 0 a 6 sobre monolito modular hexagonal, con criterios de salida. Reemplaza el calendario de `02` §7–8 y de `03` | — |
| [`06-sprints-etapas-0-2.md`](./06-sprints-etapas-0-2.md) | Sprints 1 a 11 (2026-11-16 → 2027-04-16) con cada ticket en detalle: descripción, criterios de aceptación, subtareas y dependencias. Llega hasta el MVP-2 | — |
| [`07-sprints-etapas-3-6.md`](./07-sprints-etapas-3-6.md) | Sprints 12 a 29 (2027-04-19 → 2027-12-24) en detalle medio, más la bolsa de historias opcionales. Proyección que se refina antes de cada etapa | — |
| [`jira-import.csv`](./jira-import.csv) | Los 81 tickets de `06` y `07` más sus 14 épicas, en CSV para el importador de Jira. Se regenera desde los `.md`; no se edita a mano | — |

## Reglas de mantenimiento

- **Detalle progresivo**: las US de Fases 4–6 tienen detalle mínimo y estimación preliminar a propósito; se refinan en el grooming del sprint anterior a su fase. No es un vacío, es la práctica correcta.
- **Velocidad = hipótesis**: los 22 pts/sprint se calibran con la velocidad real de los sprints 1–2. Si tras 3 sprints la desviación supera el 20%, se replanifica el calendario completo y se comunica al dueño.
- **Cambios de alcance**: entran al backlog y se priorizan en el siguiente planning — nunca a mitad de sprint.
- Este directorio es la fuente de verdad de la planificación; el tablero operativo vive en GitHub Projects.

## Empezar hoy

1. Crear el GitHub Project (Kanban) en el repo.
2. Cargar las US del Sprint 1 como Issues con etiqueta `sprint-1` (ver §7 del plan de sprints).
3. Responder las preguntas abiertas al cliente (§7 del backlog) — varias bloquean spikes tempranos.
