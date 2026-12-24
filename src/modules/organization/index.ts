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
import type { IDivisionEmployeesReader } from './divisions/application/port/division.port';
import { CreateDivisionUseCase } from './divisions/application/use-case/create-division.use-case';
import { GetDivisionUseCase } from './divisions/application/use-case/get-division.use-case';
import { ListDivisionsUseCase } from './divisions/application/use-case/list-divisions.use-case';
import { UpdateDivisionUseCase } from './divisions/application/use-case/update-division.use-case';
import { DivisionController } from './divisions/presentation/controller/divison.controller';
import { DivisionRouter } from './divisions/presentation/routes/division.routes';
import { ClearTerminatedManagerUseCase } from './divisions/application/use-case/clear-terminated-manager.use-case';
import type { EmployeeTerminated } from '../../shared/events/integration-events';
import type { UnitRef } from './unit-ref';
import { IBranchEmployeesReader } from './branches/application/port/branch.port';
import { IPositionEmployeesReader } from './positions/application/port/position.port';
import { DeleteDivisionUseCase } from './divisions/application/use-case';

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
// Repositorios de sedes, puestos y divisiones. Quedan a nivel de módulo
// porque organizationUnits los usa en cuanto employees importa este archivo.
const branchRepository = new PrismaBranchRepository(prisma);
const positionRepository = new PrismaPositionRepository(prisma);
const divisionRepository = new PrismaDivisionRepository(prisma);
const unitReaders = {
  branch: branchRepository,
  position: positionRepository,
  division: divisionRepository,
} as const;

/** Lo que organization necesita de afuera para armar sus rutas (TASK-09). */
export interface OrganizationDeps {
  /**
   * Lo que organization lee de los colaboradores: si alguno usa una sede, un
   * puesto (TASK-09) o una división, y quién es el jefe de una división
   * (US-034, D7 y D8). Lo implementa employees y lo inyecta app.ts (D10):
   * organization no importa employees, así no hay ciclo.
   */
  employeeUsage: IBranchEmployeesReader &
    IPositionEmployeesReader &
    IDivisionEmployeesReader;
}

/**
 * Arma el router de /api/organization (src/app.ts). Es una fábrica, y no una
 * constante, porque sedes y puestos necesitan employeeUsage para anular.
 */
export const buildOrganizationRouter = ({
  employeeUsage,
}: OrganizationDeps): Router => {
  // Sedes (US-033)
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
      new DeleteBranchUseCase(
        branchRepository,
        employeeUsage,
        currentAuditContext,
      ),
    ),
  );

  // Puestos (US-035)
  const positionRouter = PositionRouter(
    new PositionController(
      new ListPositionsUseCase(positionRepository, divisionRepository),
      new GetPositionUseCase(positionRepository, divisionRepository),
      new CreatePositionUseCase(
        positionRepository,
        divisionRepository,
        currentAuditContext,
      ),
      new UpdatePositionUseCase(
        positionRepository,
        divisionRepository,
        currentAuditContext,
      ),
      new DeletePositionUseCase(
        positionRepository,
        employeeUsage,
        currentAuditContext,
      ),
    ),
  );

  const divisionRouter = DivisionRouter(
    new DivisionController(
      new ListDivisionsUseCase(divisionRepository, employeeUsage),
      new GetDivisionUseCase(divisionRepository, employeeUsage),
      new CreateDivisionUseCase(
        divisionRepository,
        employeeUsage,
        currentAuditContext,
      ),
      new UpdateDivisionUseCase(
        divisionRepository,
        employeeUsage,
        currentAuditContext,
      ),
      new DeleteDivisionUseCase(
        divisionRepository,
        employeeUsage,
        currentAuditContext,
      ),
    ),
  );

  const router = Router();
  router.use('/employer', employerRouter);
  router.use('/branches', branchRouter);
  router.use('/ubigeo', ubigeoRouter);
  router.use('/positions', positionRouter);
  router.use('/divisions', divisionRouter);
  return router;
};

/**
 * Sedes, puestos y divisiones para otros módulos (TASK-09). Devuelve también
 * las inactivas y las anuladas: el consumidor decide qué acepta.
 */
export const organizationUnits = {
  findUnits: (
    kind: keyof typeof unitReaders,
    ids: readonly string[],
  ): Promise<UnitRef[]> => unitReaders[kind].findRefs(ids),
  findDivisionsManagedBy: (employeeId: string): Promise<UnitRef[]> =>
    divisionRepository.findManagedBy(employeeId),
};

// US-022 (D12): solo necesita el repositorio de divisiones, así que se arma
// aquí y no dentro de buildOrganizationRouter.
const clearTerminatedManager = new ClearTerminatedManagerUseCase(
  divisionRepository,
  currentAuditContext,
);

/**
 * Los consumidores de eventos de organization (US-022). Los suscribe app.ts
 * al bus de la app: organization no conoce a quien publica.
 */
export const organizationEventHandlers = {
  /** D12: el cesado deja de ser jefe de sus divisiones vigentes. */
  onEmployeeTerminated: (event: EmployeeTerminated): Promise<void> =>
    clearTerminatedManager.execute(event.employeeId),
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
