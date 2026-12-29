import type { Router } from 'express';
import { currentAuditContext } from '../../platform/audit/audit-context';
import { prisma } from '../../platform/database/prisma';
import type { EmployeeTerminated } from '../../shared/events/integration-events';
import type { IEmployeeNameReader } from './application/ports/employee-name-reader.port';
import { DeactivateEmployeeUserUseCase } from './application/use-case/deactivate-employee-user.use-case';
import { authenticateMiddleware } from './presentation/middlewares/authenticate.middleware';
import { DeleteSessionUseCase } from './application/use-case/delete-session.use-case';
import {
  AuthTokenConfig,
  LoginUseCase,
} from './application/use-case/login.use-case';
import { LogoutUseCase } from './application/use-case/logout.use-case';
import { RefreshSessionUseCase } from './application/use-case/refresh-session.use-case';
import { PrismaRefreshTokenRepository } from './infrastructure/persistence/repository/prisma-refresh-token.repository';
import { PrismaUserRepository } from './infrastructure/persistence/repository/prisma-user.repository';
import { BcryptPasswordHasher } from './infrastructure/security/bcrypt-password-hasher';
import { CryptoRefreshTokenGenerator } from './infrastructure/security/crypto-refresh-token-generator';
import { JwtTokenSigner } from './infrastructure/security/jwt-token-signer';
import { AuthController } from './presentation/controllers/auth.controller';
import { UserSessionsController } from './presentation/controllers/user-sessions.controller';
import { AuthRouter } from './presentation/routes/auth.routes';
import { UserSessionsRouter } from './presentation/routes/user-sessions.route';
import { env } from '../../platform/config/env';
import { VerifyAccessUseCase } from './application/use-case/verify-access.use-case';
const useRepo = new PrismaUserRepository(prisma);
const refreshRepo = new PrismaRefreshTokenRepository(prisma);
const hasher = new BcryptPasswordHasher();
const signer = new JwtTokenSigner(env.JWT_ACCESS_SECRET);
const verifyAccess = new VerifyAccessUseCase(signer, useRepo);
export const authenticate = authenticateMiddleware(verifyAccess);
const refreshGen = new CryptoRefreshTokenGenerator();

const tokenConfig: AuthTokenConfig = {
  accessTtlSeconds: env.JWT_ACCESS_EXPIRES, // 900
  refreshTtlSeconds: env.JWT_REFRESH_EXPIRES, // 604800 (7 días)
};

/** Lo que auth necesita de afuera para armar sus rutas. */
export interface AuthDeps {
  employeeNames: IEmployeeNameReader;
}

/** Arma el router de /api/auth (src/app.ts). */
export const buildAuthRouter = ({ employeeNames }: AuthDeps): Router =>
  AuthRouter(
    new AuthController(
      new LoginUseCase(
        useRepo,
        employeeNames,
        refreshRepo,
        hasher,
        signer,
        refreshGen,
        tokenConfig,
      ),
      new RefreshSessionUseCase(
        useRepo,
        employeeNames,
        refreshRepo,
        signer,
        refreshGen,
        tokenConfig,
      ),
      new LogoutUseCase(refreshRepo, refreshGen),
      tokenConfig.refreshTtlSeconds,
    ),
  );

const deleteSessionUseCase = new DeleteSessionUseCase(useRepo, refreshRepo);
const userSessionsController = new UserSessionsController(deleteSessionUseCase);
export const userSessionsRouter = UserSessionsRouter(
  userSessionsController,
  authenticate,
);
/**
 * Para employees (US-022, D6): ¿qué colaborador es este usuario? Cumple
 * IActorEmployeeReader por tipado estructural. auth no importa employees:
 * employees ya importa auth, y se formaría un ciclo.
 */
export const userEmployeeLinks = {
  findEmployeeIdOfUser: (userId: string) => useRepo.findEmployeeId(userId),
};

const deactivateEmployeeUser = new DeactivateEmployeeUserUseCase(
  useRepo,
  currentAuditContext,
);

/**
 * Los consumidores de eventos de auth (US-022). Los suscribe app.ts al bus de
 * la app: auth no conoce a quien publica.
 */
export const authEventHandlers = {
  /** D11: el cesado pierde el acceso; su cuenta se desactiva y sus sesiones se revocan. */
  onEmployeeTerminated: (event: EmployeeTerminated): Promise<void> =>
    deactivateEmployeeUser.execute(event.employeeId),
};
export { requirePermission } from './presentation/middlewares/require-permission.middleware';
export { getAuth } from './presentation/middlewares/get-auth';
