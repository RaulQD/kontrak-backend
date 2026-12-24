import {
  AuditAction,
  AuditContextProvider,
} from '../../../../shared/audit/audit-entry';
import { IUserRepository } from '../ports/user.repository.port';

/**
 * Consumidor de EmployeeTerminated (US-022, D11): el cesado pierde el acceso.
 * Lo suscribe app.ts; corre dentro de la petición del cese, así que la
 * auditoría lleva el mismo actor y el mismo correlationId que el cese.
 */
export class DeactivateEmployeeUserUseCase {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly auditContext: AuditContextProvider,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async execute(employeeId: string): Promise<void> {
    const user = await this.userRepository.findByEmployeeId(employeeId);
    // Sin cuenta (lo normal en el personal de playa) o ya inactiva: no hay
    // nada que hacer. Así, procesar el evento dos veces no rompe nada.
    if (user === null || !user.isActive) return;

    await this.userRepository.deactivate(user.id, this.clock(), {
      ...this.auditContext(),
      action: AuditAction.UPDATE,
      entityType: 'users',
      entityId: user.id,
      oldValues: { isActive: true },
      newValues: { isActive: false },
    });
  }
}
