/**
 * Contratos de los eventos entre módulos (US-022, D9). Viven en shared y no en
 * el módulo que publica: auth y organization los consumen y no pueden importar
 * employees, porque employees ya los importa a ellos.
 */

/**
 * Motivo del cese (D2): las causas del artículo 16 de la LPCL (D.S. 003-97-TR).
 * Mismo orden y mismos literales que el enum termination_reason de la base.
 */
export const TERMINATION_REASONS = [
  'FALLECIMIENTO',
  'RENUNCIA',
  'TERMINO_CONTRATO_MODAL', // plazo vencido, fin de la obra o del servicio, condición resolutoria
  'MUTUO_DISENSO',
  'INVALIDEZ_ABSOLUTA_PERMANENTE',
  'JUBILACION',
  'DESPIDO',
  'CAUSA_OBJETIVA',
  'NO_SUPERO_PERIODO_PRUEBA',
  'OTRO', // exige detalle
] as const;

export type TerminationReason = (typeof TERMINATION_REASONS)[number];

/**
 * El colaborador quedó cesado (US-022). Se publica después del commit del
 * cese: si un consumidor falla, el cese se mantiene (D10). Las fechas van como
 * texto: Object.freeze no congela un Date, y una fecha sin hora guardada como
 * Date se corre un día al mostrarla en Lima. Sin el detalle del motivo (D9).
 *
 * Consumidores: auth (desactiva la cuenta y revoca las sesiones) y, desde el
 * PR 3, organization (quita al cesado como jefe de sus divisiones).
 */
export type EmployeeTerminated = {
  readonly employeeId: string;
  readonly terminationDate: string; // AAAA-MM-DD
  readonly reason: TerminationReason;
  readonly occurredAt: string; // ISO con hora
};

/**
 * Lo que ve quien publica (los casos de uso), como AuditContextProvider para
 * la auditoría: el tipo vive en shared y lo implementa el bus de
 * platform/events, que se crea en app.ts.
 */
export interface IntegrationEventPublisher {
  publish<K extends keyof IntegrationEvents>(
    name: K,
    payload: IntegrationEvents[K],
  ): Promise<void>;
}
/** Todos los eventos entre módulos: nombre → payload. Uno nuevo se agrega aquí. */
export type IntegrationEvents = {
  EmployeeTerminated: EmployeeTerminated;
};

/**
 * Lo que ve quien publica (los casos de uso), como AuditContextProvider para
 * la auditoría: el tipo vive en shared y lo implementa el bus de
 * platform/events, que se crea en app.ts.
 */
export interface IntegrationEventPublisher {
  publish<K extends keyof IntegrationEvents>(
    name: K,
    payload: IntegrationEvents[K],
  ): Promise<void>;
}
