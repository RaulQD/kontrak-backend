import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditContext } from '../../../../shared/audit/audit-entry';
import { User } from '../../domain/entities/user.entity';
import { IUserRepository } from '../ports/user.repository.port';
import { DeactivateEmployeeUserUseCase } from './deactivate-employee-user.use-case';

const AHORA = new Date('2026-12-17T15:00:00.000Z');
const EMPLOYEE_ID = '7d0b6c0e-0a0e-4f9b-9a57-2f4b6d1c3e10';
// El contexto es el de la petición del cese: mismo actor, mismo correlationId.
const CONTEXT: AuditContext = {
  actorUserId: 'user-hr-admin',
  ipAddress: '127.0.0.1',
  correlationId: 'req-cese',
};

const cuenta = (isActive: boolean): User =>
  new User({
    id: 'user-cesado',
    email: 'rosa@empresa.pe',
    passwordHash: '$2a$12$hash-de-prueba',
    failedLoginAttempts: 0,
    lockedUntil: null,
    lastFailedLoginAt: null,
    lockoutsCount: 0,
    isActive,
  });

describe('DeactivateEmployeeUserUseCase (US-022, D11)', () => {
  const userRepo = {
    findByEmail: vi.fn<IUserRepository['findByEmail']>(),
    findById: vi.fn<IUserRepository['findById']>(),
    save: vi.fn<IUserRepository['save']>(),
    findAccountLinks: vi.fn<IUserRepository['findAccountLinks']>(),
    findPermissionsByUserId:
      vi.fn<IUserRepository['findPermissionsByUserId']>(),
    findAccessStatus: vi.fn<IUserRepository['findAccessStatus']>(),
    markTokensRevoked: vi.fn<IUserRepository['markTokensRevoked']>(),
    findByEmployeeId: vi.fn<IUserRepository['findByEmployeeId']>(),
    deactivate: vi.fn<IUserRepository['deactivate']>(),
  } satisfies IUserRepository;

  const useCase = new DeactivateEmployeeUserUseCase(
    userRepo,
    () => CONTEXT,
    () => AHORA,
  );

  beforeEach(() => {
    vi.resetAllMocks();
    userRepo.deactivate.mockResolvedValue(undefined);
  });

  it('desactiva la cuenta del colaborador y audita isActive true → false', async () => {
    userRepo.findByEmployeeId.mockResolvedValue(cuenta(true));

    await useCase.execute(EMPLOYEE_ID);

    expect(userRepo.findByEmployeeId).toHaveBeenCalledWith(EMPLOYEE_ID);
    expect(userRepo.deactivate).toHaveBeenCalledOnce();
    expect(userRepo.deactivate).toHaveBeenCalledWith('user-cesado', AHORA, {
      ...CONTEXT,
      action: 'UPDATE',
      entityType: 'users',
      entityId: 'user-cesado',
      oldValues: { isActive: true },
      newValues: { isActive: false },
    });
  });

  it('sin cuenta (lo normal en el personal de playa) no escribe nada', async () => {
    userRepo.findByEmployeeId.mockResolvedValue(null);

    await useCase.execute(EMPLOYEE_ID);

    expect(userRepo.deactivate).not.toHaveBeenCalled();
  });

  it('con la cuenta ya inactiva no escribe nada: el evento repetido no rompe', async () => {
    userRepo.findByEmployeeId.mockResolvedValue(cuenta(false));

    await useCase.execute(EMPLOYEE_ID);

    expect(userRepo.deactivate).not.toHaveBeenCalled();
  });

  it('si la base falla, el error sube: el bus lo registra con el requestId', async () => {
    userRepo.findByEmployeeId.mockResolvedValue(cuenta(true));
    userRepo.deactivate.mockRejectedValue(new Error('se cayó la base'));

    await expect(useCase.execute(EMPLOYEE_ID)).rejects.toThrow(
      'se cayó la base',
    );
  });
});
