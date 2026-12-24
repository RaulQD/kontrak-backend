import type { EmployeeUpdatePatch } from '../../domain/types';

/**
 * Lo que llega en el PATCH, ya validado por el schema.
 *
 * Se deriva de EmployeeUpdatePatch para no repetir los 19 campos: si el
 * dominio agrega uno, aparece aquí solo. `| undefined` en cada campo por lo
 * mismo que en el alta: así lo infiere Zod con exactOptionalPropertyTypes.
 */
export type EmployeeUpdateInput = {
  [K in keyof EmployeeUpdatePatch]?: EmployeeUpdatePatch[K] | undefined;
} & {
  /**
   * No se cambian por PATCH: los escribe el cese (US-022). Están en el tipo
   * solo para que el caso de uso detecte el intento y responda 403 (D5 de
   * US-020b, D15 de US-022).
   */
  status?: unknown;
  terminationDate?: unknown;
  terminationReason?: unknown;
  terminationReasonDetail?: unknown;
};
/** Los campos que solo escribe el cese: por PATCH responden 403. */
export const TERMINATION_FIELDS = [
  'status',
  'terminationDate',
  'terminationReason',
  'terminationReasonDetail',
] as const satisfies readonly (keyof EmployeeUpdateInput)[];

/**
 * Convierte la entrada en el patch del dominio: quita los campos del cese
 * y las claves en undefined. En el patch, clave ausente = no tocar.
 */
export const toEmployeeUpdatePatch = ({
  status: _status,
  terminationDate: _terminationDate,
  terminationReason: _terminationReason,
  terminationReasonDetail: _terminationReasonDetail,
  ...fields
}: EmployeeUpdateInput): EmployeeUpdatePatch =>
  Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as EmployeeUpdatePatch;
