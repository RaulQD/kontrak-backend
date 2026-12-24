/** Perú no tiene horario de verano, pero el huso se pide por nombre, no restando 5 horas. */
const LIMA_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Lima',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * La fecha de hoy en Lima, a medianoche UTC: el mismo formato con que llegan
 * las columnas @db.Date ("2026-12-16" -> 2026-12-16T00:00:00.000Z). Así se
 * compara con ellas sin que el huso corra el día (US-022, D4).
 */
export const todayInLima = (now: Date): Date =>
  new Date(`${LIMA_DATE.format(now)}T00:00:00.000Z`);
