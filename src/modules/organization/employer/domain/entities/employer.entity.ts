import { InvalidEmployerDataError } from '../errors/employer.error';
import { isValidRuc } from '../ruc';

/** Documentos aceptados para el representante legal. */
export type LegalRepDocType = 'DNI' | 'CE';

export const LEGAL_REP_DOC_PATTERNS: Record<LegalRepDocType, RegExp> = {
  DNI: /^\d{8}$/,
  CE: /^[0-9A-Z]{9,12}$/,
};

export type EmployerProps = {
  ruc: string;
  legalName: string;
  address: string;
  legalRepName: string;
  legalRepDocType: LegalRepDocType;
  legalRepDocNumber: string;
};

export class Employer {
  readonly ruc: string;
  readonly legalName: string;
  readonly address: string;
  readonly legalRepName: string;
  readonly legalRepDocType: LegalRepDocType;
  readonly legalRepDocNumber: string;
  readonly updatedAt: Date;

  private constructor(props: EmployerProps, updatedAt: Date) {
    this.ruc = props.ruc.trim();
    this.legalName = props.legalName.trim();
    this.address = props.address.trim();
    this.legalRepName = props.legalRepName.trim();
    this.legalRepDocType = props.legalRepDocType;
    this.legalRepDocNumber = props.legalRepDocNumber
      .replace(/\s+/g, '')
      .toUpperCase();
    this.updatedAt = updatedAt;
    this.validate();
  }
  static create(props: EmployerProps, updatedAt: Date): Employer {
    return new Employer(props, updatedAt);
  }
  toProps(): EmployerProps {
    return {
      ruc: this.ruc,
      legalName: this.legalName,
      address: this.address,
      legalRepName: this.legalRepName,
      legalRepDocType: this.legalRepDocType,
      legalRepDocNumber: this.legalRepDocNumber,
    };
  }

  private validate(): void {
    if (!isValidRuc(this.ruc)) {
      throw new InvalidEmployerDataError(
        'El RUC debe tener 11 dígitos y un dígito verificador válido',
      );
    }
    if (!this.legalName || !this.address || !this.legalRepName) {
      throw new InvalidEmployerDataError(
        'La razón social, el domicilio y el representante legal son obligatorios',
      );
    }
    if (
      !LEGAL_REP_DOC_PATTERNS[this.legalRepDocType].test(this.legalRepDocNumber)
    ) {
      throw new InvalidEmployerDataError(
        `El ${this.legalRepDocType} del representante legal no es válido`,
      );
    }
  }
}
