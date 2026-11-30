import { Request, Response } from 'express';
import { catchError } from '../../../../../shared/utils/catch-error';
import { CreateBranchUseCase } from '../../application/use-case/create-branch.use-case';
import { DeleteBranchUseCase } from '../../application/use-case/delete-branch.use-case';
import { GetBranchUseCase } from '../../application/use-case/get-branch.use-case';
import { UpdateBranchUseCase } from '../../application/use-case/update-branch.use-case';
import {
  CreateBranchBody,
  ListBranchesQuery,
  UpdateBranchBody,
} from '../schema/branch.schema';
import { BranchFilters } from '../../application/port/branch.repository.port';
import { ListBranchesUseCase } from '../../application/use-case/list-branch.use-case';
import { ApiResponse } from '../../../../../shared/utils/api-response';

export class BranchController {
  constructor(
    private readonly listBranches: ListBranchesUseCase,
    private readonly getBranch: GetBranchUseCase,
    private readonly createBranch: CreateBranchUseCase,
    private readonly updateBranch: UpdateBranchUseCase,
    private readonly deleteBranch: DeleteBranchUseCase,
  ) {}

  public list = catchError(async (req: Request, res: Response) => {
    const { page, limit, search, kind } =
      req.query as unknown as ListBranchesQuery;
    const filters: BranchFilters = {
      page,
      limit,
      ...(search && { search }),
      ...(kind && { kind }),
    };
    const result = await this.listBranches.execute(filters);
    return ApiResponse.paginated(res, result.items, {
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: Math.ceil(result.total / result.limit),
    });
  });
  public getBranchById = catchError(async (req: Request, res: Response) => {
    const result = await this.getBranch.execute(String(req.params.id));
    return ApiResponse.success(res, result);
  });
  public create = catchError(async (req: Request, res: Response) => {
    const result = await this.createBranch.execute(
      req.body as CreateBranchBody,
    );
    return ApiResponse.created(res, result, 'Se registró la sede');
  });

  public update = catchError(async (req: Request, res: Response) => {
    const result = await this.updateBranch.execute(
      String(req.params.id),
      req.body as UpdateBranchBody,
    );
    return ApiResponse.success(res, result, 'Se actualizó la sede');
  });

  public remove = catchError(async (req: Request, res: Response) => {
    await this.deleteBranch.execute(String(req.params.id));
    return ApiResponse.ok(res, 'Sede anulada');
  });
}
