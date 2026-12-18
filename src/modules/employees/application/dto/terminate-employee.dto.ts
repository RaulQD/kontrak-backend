import type { TerminationReason } from '../../domain/types';

/**
 * Lo que llega para registrar el cese, ya validado por el schema (US-022).
 * `| undefined` en el opcional por exactOptionalPropertyTypes, como en el alta.
 */
export interface TerminateEmployeeInput {
  terminationDate: Date; // medianoche UTC, como hireDate
  reason: TerminationReason;
  reasonDetail?: string | undefined;
}
