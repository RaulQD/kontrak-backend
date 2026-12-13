import { NOT_FOUND } from '../../../../../shared/constants/http';
import {
  AppError,
  ConflictError,
  ValidationError,
} from '../../../../../shared/utils/app-error-v2';

export class DivisionNotFoundError extends AppError {
  readonly statusCode = NOT_FOUND;
  readonly code = 'NOT_FOUND';

  constructor(id: string) {
    super(`No se encontró una división con el id ${id}`);
  }
}

/** El código es único también contra las divisiones anuladas (D2). */
export class DuplicateDivisionCodeError extends ConflictError {
  constructor(code: string, annulled: boolean) {
    super(
      annulled
        ? `El código ${code} pertenece a una división anulada: usa otro código`
        : `Ya existe una división con el código ${code}`,
    );
  }
}

/** El jefe no existe o está anulado: anulado cuenta como inexistente (D4). */
export class DivisionManagerNotFoundError extends ValidationError {
  constructor(employeeId: string) {
    super(`El colaborador ${employeeId} no existe`);
  }
}

/** El jefe existe, pero su estado no es ACTIVO (D4). */
export class DivisionManagerInactiveError extends ValidationError {
  constructor() {
    super('El jefe debe ser un colaborador ACTIVO');
  }
}
/** La usan contratos, colaboradores o puestos: no se puede anular (D7). */
export class DivisionInUseError extends ConflictError {
  constructor() {
    super(
      'La división tiene contratos, colaboradores o puestos asociados: no se puede anular',
    );
  }
}
/** Invariante de la división incumplida (formato del código, nombre, etc.). */
export class InvalidDivisionDataError extends ValidationError {}
