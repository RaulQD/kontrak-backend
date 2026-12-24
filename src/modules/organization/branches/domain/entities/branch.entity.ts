import { InvalidBranchDataError } from '../errors/branch.error';

export const BRANCH_KINDS = ['PLAYA', 'OFICINA'] as const;

export type BranchKind = (typeof BRANCH_KINDS)[number];

/** Código interno: letras mayúsculas, dígitos y guiones, hasta 20 (D3). */
export const BRANCH_CODE_PATTERN = /^[A-Z0-9-]{1,20}$/;

/** Código de establecimiento SUNAT: 4 dígitos. */
export const SUNAT_ESTABLISHMENT_CODE_PATTERN = /^\d{4}$/;
const UBIGEO_PATTERN = /^\d{6}$/;

export type BranchProps = {
  code: string;
  name: string;
  address: string | null;
  ubigeoId: string | null;
  kind: BranchKind;
  sunatEstablishmentCode: string | null;
};

/**
 * PATCH: solo los campos enviados. `null` borra los opcionales y `undefined`
 * (lo que Zod deja en un campo que no llegó) se ignora.
 */
export type BranchPatch = {
  [K in keyof BranchProps]?: BranchProps[K] | undefined;
};

type BranchState = BranchProps & {
  id: string;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Sede. La entidad normaliza y valida para cualquier entrada, no solo la que
 * pasa por el schema de Zod: el código en mayúsculas y los textos sin espacios
 * a los lados.
 */
export class Branch {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly address: string | null;
  readonly ubigeoId: string | null;
  readonly kind: BranchKind;
  readonly sunatEstablishmentCode: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  private constructor(state: BranchState) {
    this.id = state.id;
    this.code = state.code.trim().toUpperCase();
    this.name = state.name.trim();
    this.address = state.address === null ? null : state.address.trim();
    this.ubigeoId = state.ubigeoId;
    this.kind = state.kind;
    this.sunatEstablishmentCode =
      state.sunatEstablishmentCode === null
        ? null
        : state.sunatEstablishmentCode.trim();
    this.createdAt = state.createdAt;
    this.updatedAt = state.updatedAt;
    this.validate();
  }
  /** Sede nueva. Al guardarla, la base pone sus propias fechas. */
  static create(props: BranchProps, id: string, now: Date): Branch {
    return new Branch({ ...props, id, createdAt: now, updatedAt: now });
  }
  static fromPersistence(state: BranchState): Branch {
    return new Branch(state);
  }
  /** Devuelve una sede nueva con el PATCH aplicado, ya validada. */
  withPatch(patch: BranchPatch): Branch {
    const sent = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    ) as Partial<BranchProps>;
    return new Branch({
      ...this.toProps(),
      ...sent,
      id: this.id,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    });
  }
  /** Los datos editables, sin id ni fechas: es lo que se compara para auditar. */
  toProps(): BranchProps {
    return {
      code: this.code,
      name: this.name,
      address: this.address,
      ubigeoId: this.ubigeoId,
      kind: this.kind,
      sunatEstablishmentCode: this.sunatEstablishmentCode,
    };
  }

  private validate(): void {
    if (!BRANCH_CODE_PATTERN.test(this.code)) {
      throw new InvalidBranchDataError(
        'El código debe tener de 1 a 20 caracteres: letras, dígitos o guiones',
      );
    }
    if (!this.name || this.name.length > 200) {
      throw new InvalidBranchDataError(
        'El nombre es obligatorio y admite hasta 200 caracteres',
      );
    }
    if (this.address !== null && (!this.address || this.address.length > 300)) {
      throw new InvalidBranchDataError(
        'La dirección no puede estar vacía y admite hasta 300 caracteres',
      );
    }
    if (this.ubigeoId !== null && !UBIGEO_PATTERN.test(this.ubigeoId)) {
      throw new InvalidBranchDataError('El ubigeo debe tener 6 dígitos');
    }
    if (!BRANCH_KINDS.includes(this.kind)) {
      throw new InvalidBranchDataError('El tipo debe ser PLAYA u OFICINA');
    }
    if (
      this.sunatEstablishmentCode !== null &&
      !SUNAT_ESTABLISHMENT_CODE_PATTERN.test(this.sunatEstablishmentCode)
    ) {
      throw new InvalidBranchDataError(
        'El código de establecimiento SUNAT debe tener 4 dígitos',
      );
    }
  }
}
