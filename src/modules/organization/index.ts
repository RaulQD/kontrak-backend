import { currentAuditContext } from '../../platform/audit/audit-context';
import { prisma } from '../../platform/database/prisma';
import type { EmployerOutput } from './application/dto/employer.dto';
import { GetEmployerUseCase } from './application/use-case/get-employer.use-case';
import { UpdateEmployerUseCase } from './application/use-case/update-employer.use-case';
import { PrismaEmployerRepository } from './infrastructure/persistence/repository/employer.repository';
import { EmployerController } from './presentation/controllers/employer.controller';
import { OrganizationRouter } from './presentation/routes/organization.routes';

const employerRepository = new PrismaEmployerRepository(prisma);
const getEmployer = new GetEmployerUseCase(employerRepository);

export const organizationRouter = OrganizationRouter(
  new EmployerController(
    getEmployer,
    new UpdateEmployerUseCase(employerRepository, currentAuditContext),
  ),
);

/**
 * Lectura del empleador para otros módulos (por ejemplo, los contratos de
 * US-012). Importan esto, nunca el repositorio ni Prisma directamente.
 */
export const readEmployer = (): Promise<EmployerOutput> =>
  getEmployer.execute();

export type { EmployerOutput } from './application/dto/employer.dto';
