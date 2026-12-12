import { InvalidDivisionDataError } from '../errors/division.error';

/** Código interno: letras mayúsculas, dígitos y guiones, hasta 20 (D2). */
export const DIVISION_CODE_PATTERN = /^[A-Z0-9-]{1,20}$/;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type DivisionProps = {
  code: string;
  name: string;
  /** Jefe de la división: un colaborador (D4). `null`, sin jefe. */
  managerEmployeeId: string | null;
};

/**
 * PATCH: solo los campos enviados. `null` quita al jefe y `undefined` (lo que
 * Zod deja en un campo que no llegó) se ignora.
 */
export type DivisionPatch = {
  [K in keyof DivisionProps]?: DivisionProps[K] | undefined;
};

type DivisionState = DivisionProps & {
  id: string;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * División (US-034). La entidad normaliza y valida para cualquier entrada, no
 * solo la que pasa por el schema de Zod: el código en mayúsculas, el nombre
 * sin espacios a los lados y el id del jefe en minúsculas, como lo devuelve
 * Postgres (si no, el mismo id en mayúsculas contaría como un cambio).
 */
export class Division {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly managerEmployeeId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  private constructor(state: DivisionState) {
    this.id = state.id;
    this.code = state.code.trim().toUpperCase();
    this.name = state.name.trim();
    this.managerEmployeeId =
      state.managerEmployeeId === null
        ? null
        : state.managerEmployeeId.trim().toLowerCase();
    this.createdAt = state.createdAt;
    this.updatedAt = state.updatedAt;
    this.validate();
  }

  /** División nueva. Al guardarla, la base pone sus propias fechas. */
  static create(props: DivisionProps, id: string, now: Date): Division {
    return new Division({ ...props, id, createdAt: now, updatedAt: now });
  }

  static fromPersistence(state: DivisionState): Division {
    return new Division(state);
  }

  /** Devuelve una división nueva con el PATCH aplicado, ya validada. */
  withPatch(patch: DivisionPatch): Division {
    const sent = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    ) as Partial<DivisionProps>;
    return new Division({
      ...this.toProps(),
      ...sent,
      id: this.id,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    });
  }

  /** Los datos editables, sin id ni fechas: es lo que se compara para auditar. */
  toProps(): DivisionProps {
    return {
      code: this.code,
      name: this.name,
      managerEmployeeId: this.managerEmployeeId,
    };
  }

  private validate(): void {
    if (!DIVISION_CODE_PATTERN.test(this.code)) {
      throw new InvalidDivisionDataError(
        'El código debe tener de 1 a 20 caracteres: letras, dígitos o guiones',
      );
    }
    if (!this.name || this.name.length > 200) {
      throw new InvalidDivisionDataError(
        'El nombre es obligatorio y admite hasta 200 caracteres',
      );
    }
    // La columna es uuid: un valor mal formado llegaría a Postgres como 22P02
    // y saldría un 500.
    if (
      this.managerEmployeeId !== null &&
      !UUID_PATTERN.test(this.managerEmployeeId)
    ) {
      throw new InvalidDivisionDataError('El jefe debe ser un UUID');
    }
  }
}
