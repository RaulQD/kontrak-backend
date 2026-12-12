import { Request, Response } from 'express';
import { catchError } from '../../../../../shared/utils/catch-error';
import {
  CreateDivisionUseCase,
  GetDivisionUseCase,
  ListDivisionsUseCase,
  UpdateDivisionUseCase,
  DeleteDivisionUseCase,
} from '../../application/use-case';
import {
  CreateDivisionBody,
  ListDivisionsQuery,
  UpdateDivisionBody,
} from '../schema/division.schema';
import { DivisionFilters } from '../../application/port/division.port';
import { ApiResponse } from '../../../../../shared/utils/api-response';

export class DivisionController {
  constructor(
    private readonly listDivisionUseCase: ListDivisionsUseCase,
    private readonly getDivision: GetDivisionUseCase,
    private readonly createDivisionUseCase: CreateDivisionUseCase,
    private readonly updateDivisionUseCase: UpdateDivisionUseCase,
    private readonly deleteDivisionUseCase: DeleteDivisionUseCase,
  ) {}

  public list = catchError(async (req: Request, res: Response) => {
    const { page, limit, search } = req.query as unknown as ListDivisionsQuery;
    const filters: DivisionFilters = { page, limit, ...(search && { search }) };
    const result = await this.listDivisionUseCase.execute(filters);
    return ApiResponse.paginated(res, result.items, {
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: Math.ceil(result.total / result.limit),
    });
  });
  public getDivisionById = catchError(async (req: Request, res: Response) => {
    const result = await this.getDivision.execute(String(req.params.id));
    return ApiResponse.success(res, result);
  });
  public create = catchError(async (req: Request, res: Response) => {
    const result = await this.createDivisionUseCase.execute(
      req.body as CreateDivisionBody,
    );
    return ApiResponse.created(res, result, 'Se registró la división');
  });
  public update = catchError(async (req: Request, res: Response) => {
    const result = await this.updateDivisionUseCase.execute(
      String(req.params.id),
      req.body as UpdateDivisionBody,
    );
    return ApiResponse.success(res, result, 'Se actualizó la división');
  });
  public remove = catchError(async (req: Request, res: Response) => {
    await this.deleteDivisionUseCase.execute(String(req.params.id));
    return ApiResponse.ok(res, 'División anulada');
  });
}
