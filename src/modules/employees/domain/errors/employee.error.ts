import { NOT_FOUND } from '../../../../shared/constants/http';
import {
  AppError,
  ConflictError,
  ForbiddenError,
  ValidationError,
} from '../../../../shared/utils/app-error-v2';
import type { AssignmentKind } from '../types';

// No hereda de NotFoundError: ese constructor arma el mensaje en inglés
// (`${resource} not found`) y lo añadiría como sufijo al texto en español.
export class EmployeeNotFoundError extends AppError {
  readonly statusCode = NOT_FOUND;
  readonly code = 'NOT_FOUND';

  constructor(id: string) {
    super(`No se encontró un colaborador con el id ${id}`);
  }
}

export class DuplicateDocumentError extends ConflictError {
  constructor(documentType: string, documentNumber: string) {
    super(`Ya existe un colaborador con ${documentType} ${documentNumber}`);
  }
}

export class DuplicateEmployeeCodeError extends ConflictError {
  constructor(employeeCode: string) {
    super(`Ya existe un colaborador con el código ${employeeCode}`);
  }
}

export class UbigeoNotFoundError extends ValidationError {
  constructor(ubigeoId: string) {
    super(`El ubigeo ${ubigeoId} no existe`);
  }
}

/** Invariante del dominio incumplida (formato de documento, fechas, etc.). */
export class InvalidEmployeeDataError extends ValidationError {
  constructor(message: string) {
    super(message);
  }
}

export class TerminationNotAllowedError extends ForbiddenError {
  constructor(message: string) {
    super(message);
  }
}
/** US-022, D5: no se cesa dos veces; se perderían la fecha y el motivo originales. */
export class EmployeeAlreadyTerminatedError extends ConflictError {
  constructor(terminationDate: Date | null) {
    super(
      terminationDate === null
        ? 'El colaborador ya está cesado'
        : `El colaborador ya está cesado desde el ${terminationDate.toISOString().slice(0, 10)}`,
    );
  }
}

/** US-022, D4: el cese se registra el mismo día o después, no por adelantado. */
export class FutureTerminationDateError extends ValidationError {
  constructor() {
    super('La fecha de cese no puede ser posterior a hoy');
  }
}

/** US-022, D6: quien se va no registra su propia salida. */
export class SelfTerminationError extends ForbiddenError {
  constructor() {
    super('No puedes registrar tu propio cese');
  }
}

export class SensitiveFieldsForbiddenError extends ForbiddenError {
  constructor(fields: readonly string[]) {
    super(`No tiene permiso para registrar ${fields.join(', ')}`);
  }
}

export class EmployeeHasContractsError extends ConflictError {
  constructor(message: string) {
    super(message);
  }
}
/** Dirige divisiones vigentes: primero hay que cambiar el jefe (US-034, D9). */
export class EmployeeManagesDivisionError extends ConflictError {
  constructor(divisionNames: readonly string[]) {
    const which =
      divisionNames.length === 1
        ? `la división ${divisionNames[0]}`
        : `las divisiones ${divisionNames.join(', ')}`;
    super(
      `El colaborador es jefe de ${which}: asigna otro jefe antes de anularlo`,
    );
  }
}

export class DuplicateEmailError extends ConflictError {
  constructor(email: string) {
    super(`Ya existe un colaborador con el correo ${email}`);
  }
}
/** Cómo se nombra cada pieza de la asignación en los mensajes (TASK-09). */
const ASSIGNMENT_LABELS: Record<
  AssignmentKind,
  { noun: string; inactive: string }
> = {
  branch: { noun: 'La sede', inactive: 'inactiva' },
  position: { noun: 'El puesto', inactive: 'inactivo' },
  division: { noun: 'La división', inactive: 'inactiva' },
};

/** La sede, el puesto o la división no existe o está anulada (D2): 422. */
export class AssignmentNotFoundError extends ValidationError {
  constructor(kind: AssignmentKind, id: string) {
    super(`${ASSIGNMENT_LABELS[kind].noun} ${id} no existe`);
  }
}

/** La sede, el puesto o la división existe, pero con is_active = false (D2): 422. */
export class AssignmentInactiveError extends ValidationError {
  constructor(kind: AssignmentKind, id: string) {
    const { noun, inactive } = ASSIGNMENT_LABELS[kind];
    super(`${noun} ${id} está ${inactive}`);
  }
}
