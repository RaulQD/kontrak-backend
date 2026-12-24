import { NOT_FOUND } from '../../../../../shared/constants/http';
import {
  AppError,
  ConflictError,
  ValidationError,
} from '../../../../../shared/utils/app-error-v2';

export class BranchNotFoundError extends AppError {
  readonly statusCode = NOT_FOUND;
  readonly code = 'NOT_FOUND';

  constructor(id: string) {
    super(`No se encontró una sede con el id ${id}`);
  }
}

export class DuplicateBranchCodeError extends ConflictError {
  constructor(code: string, annulled: boolean) {
    super(
      annulled
        ? `El código ${code} pertenece a una sede anulada: usa otro código`
        : `Ya existe una sede con el código ${code}`,
    );
  }
}
export class BranchInUseError extends ConflictError {
  constructor() {
    super(
      'La sede tiene contratos o colaboradores asociados: no se puede anular',
    );
  }
}

export class UbigeoNotFoundError extends ValidationError {
  constructor(ubigeoId: string) {
    super(`El ubigeo ${ubigeoId} no existe`);
  }
}

/** Invariante de la sede incumplida (formato de código, tipo, etc.). */
export class InvalidBranchDataError extends ValidationError {}
