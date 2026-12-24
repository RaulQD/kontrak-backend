import { Request, Response } from 'express';
import { ApiResponse } from '../../../../../shared/utils/api-response';
import { catchError } from '../../../../../shared/utils/catch-error';
import { ListDepartmentsUseCase } from '../../application/use-case/list-departments.use-case';
import { ListDistrictsUseCase } from '../../application/use-case/list-districts.use-case';
import { ListProvincesUseCase } from '../../application/use-case/list-provinces.use-case';

/**
 * El catálogo cambia una vez al año: el navegador puede guardarlo un día.
 * `private` porque la respuesta exige login y no debe quedar en cachés
 * compartidas.
 */
const CACHE_CONTROL = 'private, max-age=86400';

export class UbigeoController {
  constructor(
    private readonly listDepartments: ListDepartmentsUseCase,
    private readonly listProvinces: ListProvincesUseCase,
    private readonly listDistricts: ListDistrictsUseCase,
  ) {}

  public departments = catchError(async (_req: Request, res: Response) => {
    const result = await this.listDepartments.execute();
    res.set('Cache-Control', CACHE_CONTROL);
    return ApiResponse.success(res, result);
  });

  public provinces = catchError(async (req: Request, res: Response) => {
    const result = await this.listProvinces.execute(
      String(req.params.departmentId),
    );
    res.set('Cache-Control', CACHE_CONTROL);
    return ApiResponse.success(res, result);
  });

  public districts = catchError(async (req: Request, res: Response) => {
    const result = await this.listDistricts.execute(
      String(req.params.provinceId),
    );
    res.set('Cache-Control', CACHE_CONTROL);
    return ApiResponse.success(res, result);
  });
}
