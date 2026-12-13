import { InvalidPositionDataError } from '../errors/position-error';
import { positionCode } from '../position-code';

export const RISK_LEVELS = ['ALTO', 'BAJO'] as const;
export type SctrRiskLevel = (typeof RISK_LEVELS)[number];

export const SUNAT_OCCUPATION_CODE_PATTERN = /^\d{6}$/;

export const SALARY_PATTERN = /^\d{1,10}(\.\d{1,2})?$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/**
 * D1: sin espacios a los lados, uno solo entre palabras y en mayúsculas.
 * Es como busca el Excel heredado (toUpperCase().trim()), así "cajero" y
 * "CAJERO" son el mismo puesto.
 */

export const normalizePositionName = (name: string): string =>
  name.trim().replace(/\s+/g, ' ').toUpperCase();

/**
 * D4: "1500" y "1500.5" pasan a "1500.00" y "1500.50". Un monto con otro
 * formato queda como llegó para que validate() lo rechace.
 */

const formatSalary = (salary: string | null): string | null => {
  if (salary === null) return null;
  const value = salary.trim();
  if (!SALARY_PATTERN.test(value)) return value;
  const [integer = '0', decimal = ''] = value.split('.');
  return `${Number(integer)}.${decimal.padEnd(2, '0')}`;
};

/** En céntimos y como entero: compara montos sin errores de punto flotante. */
const salaryToCents = (salary: string): number =>
  Number(salary.replace('.', ''));

export type PositionProps = {
  name: string;
  sctrRiskLevel: SctrRiskLevel;
  requiresSctr: boolean;
  minSalary: string | null;
  maxSalary: string | null;
  sunatOccupationCode: string | null;
  divisionId: string | null;
};

/**
 * PATCH: solo los campos enviados. `null` borra los opcionales y `undefined`
 * (lo que Zod deja en un campo que no llegó) se ignora.
 */
export type PositionPatch = {
  [K in keyof PositionProps]?: PositionProps[K] | undefined;
};

type PositionState = PositionProps & {
  id: string;
  code: string;
  createdAt: Date;
  updatedAt: Date;
};
export class Position {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly sctrRiskLevel: SctrRiskLevel;
  readonly requiresSctr: boolean;
  readonly minSalary: string | null;
  readonly maxSalary: string | null;
  readonly sunatOccupationCode: string | null;
  readonly divisionId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  private constructor(state: PositionState) {
    this.id = state.id;
    this.code = state.code;
    this.name = normalizePositionName(state.name);
    this.sctrRiskLevel = state.sctrRiskLevel;
    this.requiresSctr = state.requiresSctr;
    this.maxSalary = formatSalary(state.maxSalary);
    this.minSalary = formatSalary(state.minSalary);
    this.sunatOccupationCode =
      state.sunatOccupationCode === null
        ? null
        : state.sunatOccupationCode.trim();
    this.divisionId =
      state.divisionId === null ? null : state.divisionId.trim().toLowerCase();
    this.createdAt = state.createdAt;
    this.updatedAt = state.updatedAt;
    this.validate();
  }
  /**
   * Puesto nuevo. El código sale del nombre ya normalizado (D2); al
   * guardarlo, la base pone sus propias fechas.
   */
  static create(props: PositionProps, id: string, now: Date): Position {
    return new Position({
      ...props,
      id,
      code: positionCode(normalizePositionName(props.name)),
      createdAt: now,
      updatedAt: now,
    });
  }

  static fromPersistence(state: PositionState): Position {
    return new Position(state);
  }

  /** Devuelve un puesto nuevo con el PATCH aplicado, ya validado. El código no cambia. */
  withPatch(patch: PositionPatch): Position {
    const sent = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    ) as Partial<PositionProps>;
    return new Position({
      ...this.toProps(),
      ...sent,
      id: this.id,
      code: this.code,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    });
  }
  /** Los datos editables, sin id, código ni fechas: es lo que se compara para auditar. */
  toProps(): PositionProps {
    return {
      name: this.name,
      sctrRiskLevel: this.sctrRiskLevel,
      requiresSctr: this.requiresSctr,
      minSalary: this.minSalary,
      maxSalary: this.maxSalary,
      sunatOccupationCode: this.sunatOccupationCode,
      divisionId: this.divisionId,
    };
  }

  private validate(): void {
    if (!this.name || this.name.length > 200) {
      throw new InvalidPositionDataError(
        'El nombre es obligatorio y admite hasta 200 caracteres',
      );
    }
    if (!RISK_LEVELS.includes(this.sctrRiskLevel)) {
      throw new InvalidPositionDataError(
        'El nivel de riesgo SCTR debe ser BAJO o ALTO',
      );
    }
    for (const [label, salary] of [
      ['mínimo', this.minSalary],
      ['máximo', this.maxSalary],
    ] as const) {
      if (salary !== null && !SALARY_PATTERN.test(salary)) {
        throw new InvalidPositionDataError(
          `El sueldo ${label} debe ser un monto de hasta 10 enteros y 2 decimales, sin signo`,
        );
      }
    }
    if (
      this.minSalary !== null &&
      this.maxSalary !== null &&
      salaryToCents(this.minSalary) > salaryToCents(this.maxSalary)
    ) {
      throw new InvalidPositionDataError(
        `El sueldo mínimo (${this.minSalary}) no puede ser mayor que el máximo (${this.maxSalary})`,
      );
    }
    if (
      this.sunatOccupationCode !== null &&
      !SUNAT_OCCUPATION_CODE_PATTERN.test(this.sunatOccupationCode)
    ) {
      throw new InvalidPositionDataError(
        'El código de ocupación SUNAT debe tener 6 dígitos',
      );
    }
    if (this.divisionId !== null && !UUID_PATTERN.test(this.divisionId)) {
      throw new InvalidPositionDataError('La división debe ser un UUID');
    }
  }
}
