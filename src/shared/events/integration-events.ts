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
