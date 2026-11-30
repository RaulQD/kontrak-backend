import { Request, Response } from 'express';
import { ApiResponse } from '../../../../../shared/utils/api-response';
import { catchError } from '../../../../../shared/utils/catch-error';
import { GetEmployerUseCase } from '../../application/use-case/get-employer.use-case';
import { UpdateEmployerUseCase } from '../../application/use-case/update-employer.use-case';
import { UpdateEmployerBody } from '../schemas/employer.schema';

export class EmployerController {
  constructor(
    private readonly getEmployerUseCase: GetEmployerUseCase,
    private readonly updateEmployerUseCase: UpdateEmployerUseCase,
  ) {}

  public getEmployer = catchError(async (_req: Request, res: Response) => {
    const result = await this.getEmployerUseCase.execute();
    return ApiResponse.success(res, result);
  });

  public updateEmployer = catchError(async (req: Request, res: Response) => {
    const result = await this.updateEmployerUseCase.execute(
      req.body as UpdateEmployerBody,
    );
    return ApiResponse.success(
      res,
      result,
      'Se actualizaron los datos del empleador',
    );
  });
}
