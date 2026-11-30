import { Router } from 'express';
import { currentAuditContext } from '../../platform/audit/audit-context';
import { prisma } from '../../platform/database/prisma';
import { CreateBranchUseCase } from './branches/application/use-case/create-branch.use-case';
import { DeleteBranchUseCase } from './branches/application/use-case/delete-branch.use-case';
import { GetBranchUseCase } from './branches/application/use-case/get-branch.use-case';
import { ListBranchesUseCase } from './branches/application/use-case/list-branch.use-case';
import { UpdateBranchUseCase } from './branches/application/use-case/update-branch.use-case';
import { PrismaBranchRepository } from './branches/infrastructure/persistence/repository/branches.repository';
import { PrismaUbigeoReader } from './branches/infrastructure/persistence/repository/prisma-ubigeo.reader';
import { BranchController } from './branches/presentation/controller/branch.controller';
import { BranchRouter } from './branches/presentation/routes/branch.routes';
import type { EmployerOutput } from './employer/application/dto/employer.dto';
import { GetEmployerUseCase } from './employer/application/use-case/get-employer.use-case';
import { UpdateEmployerUseCase } from './employer/application/use-case/update-employer.use-case';
import { PrismaEmployerRepository } from './employer/infrastructure/persistence/repository/employer.repository';
import { EmployerController } from './employer/presentation/controllers/employer.controller';
import { EmployerRouter } from './employer/presentation/routes/employer.routes';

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

// Sedes (US-033)
const branchRepository = new PrismaBranchRepository(prisma);
const ubigeoReader = new PrismaUbigeoReader(prisma);
const branchRouter = BranchRouter(
  new BranchController(
    new ListBranchesUseCase(branchRepository),
    new GetBranchUseCase(branchRepository),
    new CreateBranchUseCase(
      branchRepository,
      ubigeoReader,
      currentAuditContext,
    ),
    new UpdateBranchUseCase(
      branchRepository,
      ubigeoReader,
      currentAuditContext,
    ),
    new DeleteBranchUseCase(branchRepository, currentAuditContext),
  ),
);

/** Se monta en /api/organization (src/app.ts). */
export const organizationRouter: Router = Router();
organizationRouter.use('/employer', employerRouter);
organizationRouter.use('/branches', branchRouter);

/**
 * Lectura del empleador para otros módulos (por ejemplo, los contratos de
 * US-012). Importan esto, nunca el repositorio ni Prisma directamente.
 */
export const readEmployer = (): Promise<EmployerOutput> =>
  getEmployer.execute();

export type { EmployerOutput } from './employer/application/dto/employer.dto';
