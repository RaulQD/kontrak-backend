import { NOT_FOUND } from '../../../../../shared/constants/http';
import {
  AppError,
  ValidationError,
} from '../../../../../shared/utils/app-error-v2';

// No hereda de NotFoundError: su constructor arma el mensaje en inglés.
export class EmployerNotConfiguredError extends AppError {
  readonly statusCode = NOT_FOUND;
  readonly code = 'NOT_FOUND';

  constructor() {
    super(
      'Los datos del empleador no están cargados: corre pnpm prisma db seed',
    );
  }
}

export class InvalidEmployerDataError extends ValidationError {}
