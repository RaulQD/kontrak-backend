import { Request, Response } from 'express';
import { catchError } from '../../../../../shared/utils/catch-error';
import { CreatePositionUseCase } from '../../application/use-case/create-position.use-case';
import { DeletePositionUseCase } from '../../application/use-case/delete-position.use-case';
import { GetPositionUseCase } from '../../application/use-case/get-position.use-case';
import { ListPositionsUseCase } from '../../application/use-case/list-position.use-case';
import { UpdatePositionUseCase } from '../../application/use-case/update-position.use-case';
import {
  CreatePositionBody,
  ListPositionsQuery,
  UpdatePositionBody,
} from '../schema/position.schema';
import { PositionFilters } from '../../application/port/position.port';
import { ApiResponse } from '../../../../../shared/utils/api-response';

export class PositionController {
  constructor(
    private readonly listPositionUseCase: ListPositionsUseCase,
    private readonly getPositionUseCase: GetPositionUseCase,
    private readonly createPositionUseCase: CreatePositionUseCase,
    private readonly updatePositionUseCase: UpdatePositionUseCase,
    private readonly softDeletePositionUseCase: DeletePositionUseCase,
  ) {}

  public list = catchError(async (req: Request, res: Response) => {
    const { page, limit, search, sctrRiskLevel, requiresSctr, divisionId } =
      req.query as unknown as ListPositionsQuery;
    const filters: PositionFilters = {
      page,
      limit,
      ...(search && { search }),
      ...(sctrRiskLevel && { sctrRiskLevel }),
      ...(requiresSctr !== undefined && { requiresSctr }),
      ...(divisionId && { divisionId }),
    };
    const result = await this.listPositionUseCase.execute(filters);
    return ApiResponse.paginated(res, result.items, {
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: Math.ceil(result.total / result.limit),
    });
  });

  public getPositionById = catchError(async (req: Request, res: Response) => {
    const result = await this.getPositionUseCase.execute(String(req.params.id));
    return ApiResponse.success(res, result);
  });

  public create = catchError(async (req: Request, res: Response) => {
    const result = await this.createPositionUseCase.execute(
      req.body as CreatePositionBody,
    );
    return ApiResponse.created(res, result, 'Se registró el puesto');
  });

  public update = catchError(async (req: Request, res: Response) => {
    const result = await this.updatePositionUseCase.execute(
      String(req.params.id),
      req.body as UpdatePositionBody,
    );
    return ApiResponse.success(res, result, 'Se actualizó el puesto');
  });

  public remove = catchError(async (req: Request, res: Response) => {
    await this.softDeletePositionUseCase.execute(String(req.params.id));
    return ApiResponse.ok(res, 'Puesto anulado');
  });
}
