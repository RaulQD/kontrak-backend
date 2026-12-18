import {
  EmployeeAlreadyTerminatedError,
  FutureTerminationDateError,
  InvalidEmployeeDataError,
} from '../errors/employee.error';
import { buildFullName } from '../full-name';
import {
  DocumentType,
  EmployeeStatus,
  EmployeeUpdatePatch,
  MaritalStatus,
  Sex,
  TerminationReason,
} from '../types';

/** Formato por tipo de documento. Solo DNI tiene respaldo de CHECK en la BD
 *  (ckemployeesdniformat); los otros tres los sostiene únicamente el dominio.
 *  R2: confirmar CE / PASAPORTE / PTP con el contador contra la tabla de SUNAT. */
export const DOCUMENT_PATTERNS: Record<DocumentType, RegExp> = {
  DNI: /^\d{8}$/,
  CE: /^[0-9A-Z]{9,12}$/,
  PASAPORTE: /^[0-9A-Z]{6,12}$/,
  PTP: /^\d{9}$/,
};
const UBIGEO_PATTERN = /^\d{6}$/;
/** El correo corporativo se guarda y se compara sin espacios y en minúsculas. */
const normalizeEmail = (corporateEmail: string): string =>
  corporateEmail.trim().toLowerCase();

/** Asignación vigente del colaborador (TASK-09): ids de sede, puesto y división. */
const ASSIGNMENT_FIELDS = ['branchId', 'positionId', 'divisionId'] as const;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Postgres devuelve los uuid en minúsculas. Se guardan igual para que, al
 * compararlos con el valor actual (D3) o en el diff de auditoría, un mismo id
 * en mayúsculas no cuente como un cambio.
 */
const normalizeId = (id: string | null): string | null =>
  id === null ? null : id.trim().toLowerCase();

/** Longitudes de schema.prisma. Sin esto, POstgres responde 22001 -> 500 opaco */
const MAX = {
  employeeCode: 20,
  documentNumber: 15,
  firstNames: 100,
  lastNameFather: 60,
  lastNameMother: 60,
  nationality: 40,
  corporateEmail: 150,
  personalEmail: 150,
  phone: 20,
  address: 300,
  photoUrl: 500,
  terminationReasonDetail: 300,
} as const;

/** El detalle se guarda sin espacios a los lados; vacío cuenta como sin detalle. */
const normalizeDetail = (detail: string | null): string | null => {
  const trimmed = detail?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
};

export interface EmployeeProps {
  id: string;
  employeeCode: string | null;
  documentType: DocumentType;
  documentNumber: string;
  firstNames: string;
  lastNameFather: string;
  lastNameMother: string;
  sex: Sex | null;
  birthDate: Date | null;
  maritalStatus: MaritalStatus | null;
  nationality: string;
  corporateEmail: string;
  personalEmail: string | null;
  phone: string | null;
  address: string | null;
  ubigeoId: string | null;
  hireDate: Date;
  terminationDate: Date | null;
  status: EmployeeStatus;
  terminationReason: TerminationReason | null;
  terminationReasonDetail: string | null;
  hasChildrenUnder18: boolean;
  essaludLifeInsurance: boolean;
  photoUrl: string | null;
  branchId: string | null;
  positionId: string | null;
  divisionId: string | null;
  createdAt: Date;
  deletedAt: Date | null;
}
export type NewEmployeeProps = Omit<
  EmployeeProps,
  | 'id'
  | 'status'
  | 'terminationDate'
  | 'terminationReason'
  | 'terminationReasonDetail'
  | 'createdAt'
  | 'deletedAt'
>;

/** Lo que registra el cese (US-022). `date` llega a medianoche UTC, como hireDate. */
export interface TerminationInput {
  date: Date;
  reason: TerminationReason;
  reasonDetail: string | null;
}

export class Employee {
  readonly id: string;
  readonly createdAt: Date;
  readonly employeeCode: string | null;
  readonly documentType: DocumentType;
  readonly documentNumber: string;
  readonly firstNames: string;
  readonly lastNameFather: string;
  readonly lastNameMother: string;
  readonly sex: Sex | null;
  readonly birthDate: Date | null;
  readonly maritalStatus: MaritalStatus | null;
  readonly nationality: string;
  readonly corporateEmail: string;
  readonly personalEmail: string | null;
  readonly phone: string | null;
  readonly address: string | null;
  readonly ubigeoId: string | null;
  readonly hireDate: Date;
  readonly terminationDate: Date | null;
  readonly status: EmployeeStatus;
  readonly terminationReason: TerminationReason | null;
  readonly terminationReasonDetail: string | null;
  readonly hasChildrenUnder18: boolean;
  readonly essaludLifeInsurance: boolean;
  readonly photoUrl: string | null;
  readonly branchId: string | null;
  readonly positionId: string | null;
  readonly divisionId: string | null;
  readonly deletedAt: Date | null;

  private constructor(props: EmployeeProps) {
    this.id = props.id;
    this.createdAt = props.createdAt;
    this.employeeCode = props.employeeCode;
    this.documentType = props.documentType;
    this.documentNumber = props.documentNumber;
    this.firstNames = props.firstNames;
    this.lastNameFather = props.lastNameFather;
    this.lastNameMother = props.lastNameMother;
    this.sex = props.sex;
    this.birthDate = props.birthDate;
    this.maritalStatus = props.maritalStatus;
    this.nationality = props.nationality;
    this.corporateEmail = props.corporateEmail;
    this.personalEmail = props.personalEmail;
    this.phone = props.phone;
    this.address = props.address;
    this.ubigeoId = props.ubigeoId;
    this.hireDate = props.hireDate;
    this.terminationDate = props.terminationDate;
    this.status = props.status;
    this.terminationReason = props.terminationReason;
    this.terminationReasonDetail = props.terminationReasonDetail;
    this.hasChildrenUnder18 = props.hasChildrenUnder18;
    this.essaludLifeInsurance = props.essaludLifeInsurance;
    this.photoUrl = props.photoUrl;
    this.branchId = props.branchId;
    this.divisionId = props.divisionId;
    this.positionId = props.positionId;
    this.deletedAt = props.deletedAt;
  }
  static create(props: NewEmployeeProps, id: string, now: Date): Employee {
    const employee = new Employee({
      ...props,
      corporateEmail: normalizeEmail(props.corporateEmail),
      branchId: normalizeId(props.branchId),
      positionId: normalizeId(props.positionId),
      divisionId: normalizeId(props.divisionId),
      id,
      status: 'ACTIVO',
      terminationDate: null,
      terminationReason: null,
      terminationReasonDetail: null,
      createdAt: now,
      deletedAt: null,
    });
    employee.validate();
    return employee;
  }
  static fromPersistence(props: EmployeeProps): Employee {
    const employee = new Employee(props);
    return employee;
  }

  withPatch(patch: EmployeeUpdatePatch): Employee {
    // Una clave presente con `undefined` significa "no tocar": se descarta
    // para que no pise el valor actual (ver docs/scrum/04 §7.5).
    const changes = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    ) as EmployeeUpdatePatch;
    if (changes.corporateEmail !== undefined) {
      changes.corporateEmail = normalizeEmail(changes.corporateEmail);
    }
    for (const field of ASSIGNMENT_FIELDS) {
      const value = changes[field];
      if (value !== undefined) changes[field] = normalizeId(value);
    }
    const candidate = new Employee({ ...this, ...changes });
    candidate.validate();
    return candidate;
  }
  /**
   * El cese (US-022). `today` es la fecha de hoy en Lima, a medianoche UTC
   * (D4): la calcula el caso de uso con su reloj, para poder probarla.
   */
  terminate(input: TerminationInput, today: Date): Employee {
    // D5: se cesa desde cualquier estado salvo CESADO.
    if (this.status === 'CESADO') {
      throw new EmployeeAlreadyTerminatedError(this.terminationDate);
    }
    if (input.date > today) throw new FutureTerminationDateError();
    const candidate = new Employee({
      ...this,
      status: 'CESADO',
      terminationDate: input.date,
      terminationReason: input.reason,
      terminationReasonDetail: normalizeDetail(input.reasonDetail),
    });
    // La fecha contra el ingreso, el largo del detalle y OTRO sin detalle.
    candidate.validate();
    return candidate;
  }
  markDelete(now: Date): Employee {
    return new Employee({ ...this, deletedAt: now });
  }
  isDeleted(): boolean {
    return this.deletedAt !== null;
  }
  fullName(): string {
    return buildFullName(this);
  }
  private validate(): void {
    this.assertDocument();
    this.assertEmail();
    this.assertLengths();
    this.assertUbigeo();
    this.assertNationality();
    this.assertStatusTerminationCoherence();
    this.assertTerminationReason();
    this.assertDateRange();
    this.assertAssignmentIds();
  }
  private assertDocument(): void {
    const pattern = DOCUMENT_PATTERNS[this.documentType];
    if (!pattern.test(this.documentNumber)) {
      throw new InvalidEmployeeDataError(
        `El número de documento no tiene el formato válido para ${this.documentType}`,
      );
    }
  }
  private assertEmail(): void {
    // El formato lo valida el schema; el dominio garantiza que exista.
    if (this.corporateEmail === '') {
      throw new InvalidEmployeeDataError(
        'El correo corporativo es obligatorio',
      );
    }
  }
  private assertLengths(): void {
    const checks: Array<[keyof typeof MAX, string | null]> = [
      ['employeeCode', this.employeeCode],
      ['documentNumber', this.documentNumber],
      ['firstNames', this.firstNames],
      ['lastNameFather', this.lastNameFather],
      ['lastNameMother', this.lastNameMother],
      ['nationality', this.nationality],
      ['corporateEmail', this.corporateEmail],
      ['personalEmail', this.personalEmail],
      ['phone', this.phone],
      ['address', this.address],
      ['photoUrl', this.photoUrl],
      ['terminationReasonDetail', this.terminationReasonDetail],
    ];
    for (const [field, value] of checks) {
      if (value !== null && value.length > MAX[field]) {
        throw new InvalidEmployeeDataError(
          `El campo ${field} excede ${MAX[field]} caracteres`,
        );
      }
    }
  }

  private assertUbigeo(): void {
    // Es @db.Char(6): con 5 dígitos Postgres rellena con espacios
    // y la FK falla en silencio (§7.3).
    if (this.ubigeoId !== null && !UBIGEO_PATTERN.test(this.ubigeoId)) {
      throw new InvalidEmployeeDataError('El ubigeo debe tener 6 dígitos');
    }
  }

  private assertNationality(): void {
    // El @default("PERUANA") NO aplica si mandás null explícito (§7.3).
    if (this.nationality.trim() === '') {
      throw new InvalidEmployeeDataError(
        'La nacionalidad no puede estar vacía',
      );
    }
  }

  private assertStatusTerminationCoherence(): void {
    // Doble dirección: ni cesados sin fecha, ni activos con fecha de cese.
    if (this.status === 'CESADO' && this.terminationDate === null) {
      throw new InvalidEmployeeDataError(
        'Un colaborador CESADO requiere fecha de cese',
      );
    }
    if (this.status !== 'CESADO' && this.terminationDate !== null) {
      throw new InvalidEmployeeDataError(
        'Solo un colaborador CESADO puede tener fecha de cese',
      );
    }
  }
  private assertTerminationReason(): void {
    // Respalda ck_employees_termination_reason (D3): sin esto sale 500 en vez de 422.
    if (this.status !== 'CESADO' && this.terminationReason !== null) {
      throw new InvalidEmployeeDataError(
        'Solo un colaborador CESADO puede tener motivo de cese',
      );
    }
    if (
      this.terminationReason === null &&
      this.terminationReasonDetail !== null
    ) {
      throw new InvalidEmployeeDataError(
        'El detalle del cese requiere un motivo',
      );
    }
    // D2: OTRO sin explicación no le dice nada a nadie.
    if (
      this.terminationReason === 'OTRO' &&
      this.terminationReasonDetail === null
    ) {
      throw new InvalidEmployeeDataError(
        'Con el motivo OTRO, el detalle es obligatorio',
      );
    }
  }

  private assertDateRange(): void {
    // Respalda ckemployeesterminationrange: sin esto sale 500 en vez de 422.
    if (this.terminationDate !== null && this.terminationDate < this.hireDate) {
      throw new InvalidEmployeeDataError(
        'La fecha de cese no puede ser anterior a la fecha de ingreso',
      );
    }
  }
  private assertAssignmentIds(): void {
    // Las columnas son uuid: un valor mal formado que no pase por Zod (la
    // importación de US-023) llegaría a Postgres como 22P02 y saldría un 500.
    for (const field of ASSIGNMENT_FIELDS) {
      const value = this[field];
      if (value !== null && !UUID_PATTERN.test(value)) {
        throw new InvalidEmployeeDataError(
          `El campo ${field} debe ser un UUID`,
        );
      }
    }
  }
}
