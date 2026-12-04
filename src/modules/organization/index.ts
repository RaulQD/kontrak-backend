import { Router } from 'express';
import { currentAuditContext } from '../../platform/audit/audit-context';
import { prisma } from '../../platform/database/prisma';
import { CreateBranchUseCase } from './branches/application/use-case/create-branch.use-case';
import { DeleteBranchUseCase } from './branches/application/use-case/delete-branch.use-case';
import { GetBranchUseCase } from './branches/application/use-case/get-branch.use-case';
import { ListBranchesUseCase } from './branches/application/use-case/list-branch.use-case';
import { UpdateBranchUseCase } from './branches/application/use-case/update-branch.use-case';
import { PrismaBranchRepository } from './branches/infrastructure/persistence/repository/branches.repository';
import { BranchController } from './branches/presentation/controller/branch.controller';
import { BranchRouter } from './branches/presentation/routes/branch.routes';
import type { EmployerOutput } from './employer/application/dto/employer.dto';
import { GetEmployerUseCase } from './employer/application/use-case/get-employer.use-case';
import { UpdateEmployerUseCase } from './employer/application/use-case/update-employer.use-case';
import { PrismaEmployerRepository } from './employer/infrastructure/persistence/repository/employer.repository';
import { EmployerController } from './employer/presentation/controllers/employer.controller';
import { EmployerRouter } from './employer/presentation/routes/employer.routes';
import { ListDepartmentsUseCase } from './ubigeo/application/use-case/list-departments.use-case';
import { ListDistrictsUseCase } from './ubigeo/application/use-case/list-districts.use-case';
import { ListProvincesUseCase } from './ubigeo/application/use-case/list-provinces.use-case';
import { UbigeoController } from './ubigeo/presentation/controller/ubigeo.controller';
import { UbigeoRouter } from './ubigeo/presentation/routes/ubigeo.routes';
import { PrismaUbigeoRepository } from './ubigeo/infrastructure/pertenence/repository/prisma-ubigeo.repository';
import { CreatePositionUseCase } from './positions/application/use-case/create-position.use-case';
import { DeletePositionUseCase } from './positions/application/use-case/delete-position.use-case';
import { GetPositionUseCase } from './positions/application/use-case/get-position.use-case';
import { ListPositionsUseCase } from './positions/application/use-case/list-position.use-case';
import { UpdatePositionUseCase } from './positions/application/use-case/update-position.use-case';
import { PrismaPositionRepository } from './positions/infrastructure/persistence/repository/positions.repository';
import { PositionController } from './positions/presentation/controller/position.controller';
import { PositionRouter } from './positions/presentation/routes/position.routes';
import { PrismaDivisionRepository } from './divisions/infrastructure/persistence/repository/divisions.repository';
import type { UnitRef } from './unit-ref';

// Composition root de organization: el único archivo que otros módulos (y
// app.ts) importan. Cada submódulo arma su router; aquí se montan juntos.

// Empleador (US-031)
const employerRepository = new PrismaEmployerRepository(prisma);
const getEmployer = new GetEmployerUseCase(employerRepository);
const employerRouter = EmployerRouter(
  new EmployerController(
    getEmployer,
    new UpdateEmployerUseCase(employerRepository, currentAuditContext),
  ),
);

// Catálogo de ubigeo (US-029). Las sedes lo usan para validar ubigeoId.
const ubigeoCatalog = new PrismaUbigeoRepository(prisma);
const ubigeoRouter = UbigeoRouter(
  new UbigeoController(
    new ListDepartmentsUseCase(ubigeoCatalog),
    new ListProvincesUseCase(ubigeoCatalog),
    new ListDistrictsUseCase(ubigeoCatalog),
  ),
);

// Sedes (US-033)
const branchRepository = new PrismaBranchRepository(prisma);
const branchRouter = BranchRouter(
  new BranchController(
    new ListBranchesUseCase(branchRepository),
    new GetBranchUseCase(branchRepository),
    new CreateBranchUseCase(
      branchRepository,
      ubigeoCatalog,
      currentAuditContext,
    ),
    new UpdateBranchUseCase(
      branchRepository,
      ubigeoCatalog,
      currentAuditContext,
    ),
    new DeleteBranchUseCase(branchRepository, currentAuditContext),
  ),
);

// Puestos (US-035)
const positionRepository = new PrismaPositionRepository(prisma);
const positionRouter = PositionRouter(
  new PositionController(
    new ListPositionsUseCase(positionRepository),
    new GetPositionUseCase(positionRepository),
    new CreatePositionUseCase(positionRepository, currentAuditContext),
    new UpdatePositionUseCase(positionRepository, currentAuditContext),
    new DeletePositionUseCase(positionRepository, currentAuditContext),
  ),
);
const divisionRepository = new PrismaDivisionRepository(prisma);
const unitReaders = {
  branch: branchRepository,
  position: positionRepository,
  division: divisionRepository,
} as const;

/** Se monta en /api/organization (src/app.ts). */
export const organizationRouter: Router = Router();
organizationRouter.use('/employer', employerRouter);
organizationRouter.use('/branches', branchRouter);
organizationRouter.use('/ubigeo', ubigeoRouter);
organizationRouter.use('/positions', positionRouter);

/**
 * Sedes, puestos y divisiones para otros módulos (TASK-09). Devuelve también
 * las inactivas y las anuladas: el consumidor decide qué acepta.
 */
export const organizationUnits = {
  findUnits: (
    kind: keyof typeof unitReaders,
    ids: readonly string[],
  ): Promise<UnitRef[]> => unitReaders[kind].findRefs(ids),
};

/** Catálogo de ubigeo para otros módulos (US-029, D11). */
export const ubigeoExists = (id: string): Promise<boolean> =>
  ubigeoCatalog.exists(id);

/**
 * Lectura del empleador para otros módulos (por ejemplo, los contratos de
 * US-012). Importan esto, nunca el repositorio ni Prisma directamente.
 */
export const readEmployer = (): Promise<EmployerOutput> =>
  getEmployer.execute();

export type { EmployerOutput } from './employer/application/dto/employer.dto';
export type { UnitRef } from './unit-ref';
