import type { PermissionCode } from '../../../shared/constants/permissions';
import type { EmployeeProps } from './entities/employee.entity';

export const SENSITIVE_FIELDS = [
  'hasChildrenUnder18',
  'essaludLifeInsurance',
] as const satisfies readonly (keyof EmployeeProps)[];

export type SensitiveField = (typeof SENSITIVE_FIELDS)[number];

/**
 * Lo que se lee solo con colaborador:leer_sensible: los dos campos de arriba,
 * que se registran en el alta y el PATCH, más el detalle del motivo de cese,
 * que solo escribe el cese (US-022, D13).
 */
export const SENSITIVE_READ_FIELDS = [
  ...SENSITIVE_FIELDS,
  'terminationReasonDetail',
] as const satisfies readonly (keyof EmployeeProps)[];

export type SensitiveReadField = (typeof SENSITIVE_READ_FIELDS)[number];

export const READ_SENSITIVE: PermissionCode = 'colaborador:leer_sensible';

export const canReadSensitive = (permissions: readonly string[]): boolean =>
  permissions.includes(READ_SENSITIVE);
