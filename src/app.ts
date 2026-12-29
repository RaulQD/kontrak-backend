import { Express } from 'express';
import { createApp } from './platform/http/create-app';
import { prisma } from './platform/database/prisma';
import { createEventBus } from './platform/events/event-bus';
import { getRequestId } from './platform/http/request-context';
import { corsConfig } from './config/cors.config';
import legacyRouter from './api/routes';
import {
  authEventHandlers,
  buildAuthRouter,
  userSessionsRouter,
} from './modules/auth';
import {
  buildEmployeesRouter,
  employeeAssignments,
  employeeNames,
} from './modules/employees';
import {
  buildOrganizationRouter,
  organizationEventHandlers,
} from './modules/organization';
import type { IntegrationEvents } from './shared/events/integration-events';
import { logger } from './shared/utils/logger';

export const buildApp = (): Express => {
  // US-022 (D8): un bus por app. Los consumidores se registran aquí, en la
  // raíz de composición: quien publica no los conoce.
  const events = createEventBus<IntegrationEvents>({
    logger,
    correlationId: getRequestId,
  });
  events.subscribe(
    'EmployeeTerminated',
    'auth.deactivateEmployeeUser',
    authEventHandlers.onEmployeeTerminated,
  );
  events.subscribe(
    'EmployeeTerminated',
    'organization.clearTerminatedManager',
    organizationEventHandlers.onEmployeeTerminated,
  );

  return createApp({
    corsOptions: corsConfig,
    checkDatabase: () => prisma.$queryRaw`SELECT 1`,
    routes: [
      { path: '/api', router: legacyRouter },
      { path: '/api/auth', router: buildAuthRouter({ employeeNames }) },
      { path: '/api/users', router: userSessionsRouter },
      { path: '/api/employees', router: buildEmployeesRouter({ events }) },
      {
        path: '/api/organization',
        // TASK-09 (D10): organization recibe de employees la consulta de uso.
        router: buildOrganizationRouter({ employeeUsage: employeeAssignments }),
      },
    ],
  });
};
