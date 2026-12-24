import { NOT_FOUND } from '../../../../../shared/constants/http';
import { AppError } from '../../../../../shared/utils/app-error-v2';

export class DepartmentNotFoundError extends AppError {
  readonly statusCode = NOT_FOUND;
  readonly code = 'NOT_FOUND';

  constructor(departmentId: string) {
    super(`No existe el departamento ${departmentId}`);
  }
}
export class ProvinceNotFound extends AppError {
  readonly statusCode = NOT_FOUND;
  readonly code = 'NOT_FOUND';

  constructor(provinceId: string) {
    super(`No existe la provincia ${provinceId}`);
  }
}
