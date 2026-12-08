import { NOT_FOUND } from '../../../../../shared/constants/http';
import {
  AppError,
  ConflictError,
  ValidationError,
} from '../../../../../shared/utils/app-error-v2';

export class PositionNotFoundError extends AppError {
  readonly statusCode = NOT_FOUND;
  readonly code = 'NOT_FOUND';

  constructor(id: string) {
    super(`No se encontró un puesto con el id ${id}`);
  }
}

export class DuplicatePositionNameError extends ConflictError {
  constructor(name: string, annulled: boolean) {
    super(
      annulled
        ? `El nombre ${name} pertenece a un puesto anulado: usa otro nombre`
        : `Ya existe un puesto con el nombre ${name}`,
    );
  }
}

export class PositionInUseError extends ConflictError {
  constructor() {
    super(
      'El puesto tiene contratos o colaboradores asociados: no se puede anular',
    );
  }
}

/** Invariante del puesto incumplida (nombre, sueldos, código SUNAT, etc.). */
export class InvalidPositionDataError extends ValidationError {}
