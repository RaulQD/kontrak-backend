import type { Router } from 'express';
import { currentAuditContext } from '../../platform/audit/audit-context';
import { prisma } from '../../platform/database/prisma';
import { organizationUnits, ubigeoExists } from '../organization';
import type { IOrganizationReader } from './application/port/organization-reader.port';
import type { IUbigeoReader } from './application/port/employee.repository.port';
import { CreateEmployeeUseCase } from './application/use-case/create-employee.use-case';
import { DeleteEmployeeUseCase } from './application/use-case/delete-employee.use-case';
import { GetEmployeeUseCase } from './application/use-case/get-employee.use-case';
import { ListEmployeesUseCase } from './application/use-case/list-employee.use-case';
import { UpdateEmployeeUseCase } from './application/use-case/update-employee.use-case';
import { PrismaEmployeeRepository } from './infrastructure/persistence/repository/employee.repository';
import { EmployeeController } from './presentation/controllers/employee.controller';
import { EmployeeRouter } from './presentation/routes/employee.routes';
import { TerminateEmployeeUseCase } from './application/use-case/terminate-employee.use-case';
import { IActorEmployeeReader } from './application/port/actor-employee-reader.port';
import { userEmployeeLinks } from '../auth';
import type { IntegrationEventPublisher } from '../../shared/events/integration-events';

const employeeRepository = new PrismaEmployeeRepository(prisma);
// La anotación de tipo es el contrato: si organization cambia la forma, tsc falla aquí.
const organizationReader: IOrganizationReader = organizationUnits;
const ubigeoReader: IUbigeoReader = { exists: ubigeoExists };
const actorEmployees: IActorEmployeeReader = userEmployeeLinks;

/** Lo que employees necesita de afuera para armar sus rutas (US-022, D14). */
export interface EmployeesDeps {
  /** El bus de la app: el cese publica EmployeeTerminated después del commit. */
  events: IntegrationEventPublisher;
}

/**
 * Arma el router de /api/employees (src/app.ts). Es una fábrica, y no una
 * constante, porque el bus se crea en buildApp: uno por app (D8).
 */
export const buildEmployeesRouter = ({ events }: EmployeesDeps): Router =>
  EmployeeRouter(
    new EmployeeController(
      new GetEmployeeUseCase(employeeRepository, organizationReader),
      new ListEmployeesUseCase(employeeRepository, organizationReader),
      new CreateEmployeeUseCase(
        ubigeoReader,
        organizationReader,
        employeeRepository,
        currentAuditContext,
      ),
      new UpdateEmployeeUseCase(
        employeeRepository,
        ubigeoReader,
        organizationReader,
        currentAuditContext,
      ),
      new DeleteEmployeeUseCase(
        employeeRepository,
        organizationReader,
        currentAuditContext,
      ),
      new TerminateEmployeeUseCase(
        employeeRepository,
        organizationReader,
        actorEmployees,
        events,
        currentAuditContext,
      ),
    ),
  );

/**
 * Para organization: ¿algún colaborador no anulado usa esta sede, puesto
 * (TASK-09) o división? y ¿quién es el jefe de una división? (US-034). Cumple sus puertos
 * IBranchEmployeesReader, IPositionEmployeesReader e IDivisionEmployeesReader
 * por tipado estructural, y lo conecta app.ts (D10): organization no importa
 * employees, así no hay ciclo.
 */
export const employeeAssignments = {
  hasEmployeesInBranch: (id: string) => employeeRepository.existsInBranch(id),
  hasEmployeesInPosition: (id: string) =>
    employeeRepository.existsInPosition(id),
  hasEmployeesInDivision: (id: string) =>
    employeeRepository.existsInDivision(id),
  findEmployees: (ids: readonly string[]) => employeeRepository.findRefs(ids),
};

/**
 * Para auth: el nombre del colaborador en el access token. Cumple
 * IEmployeeNameReader por tipado estructural, y lo conecta app.ts.
 */
export const employeeNames = {
  findName: (id: string) => employeeRepository.findName(id),
};
