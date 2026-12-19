import {
  AuditAction,
  AuditContextProvider,
} from '../../../../../shared/audit/audit-entry';
import { IDivisionRepository } from '../port/division.port';

/**
 * Consumidor de EmployeeTerminated (US-022, D12): el cesado deja de ser jefe
 * de las divisiones vigentes que dirigía, y quedan sin jefe hasta que RR. HH.
 * asigne otro. No bloquea el cese, como sí bloquea la anulación (D9 de
 * US-034): el cese es un hecho real y hay que registrarlo.
 *
 * Lo suscribe app.ts; corre dentro de la petición del cese, así que la
 * auditoría lleva el mismo actor y el mismo correlationId que el cese.
 */
export class ClearTerminatedManagerUseCase {
  constructor(
    private readonly divisionRepository: IDivisionRepository,
    private readonly auditContext: AuditContextProvider,
  ) {}

  async execute(employeeId: string): Promise<void> {
    const divisions = await this.divisionRepository.findManagedBy(employeeId);
    // No dirigía ninguna (lo normal): no hay nada que hacer.
    if (divisions.length === 0) return;

    const context = this.auditContext();
    await this.divisionRepository.clearManager(
      employeeId,
      divisions.map((division) => ({
        ...context,
        action: AuditAction.UPDATE,
        entityType: 'divisions',
        entityId: division.id,
        oldValues: { managerEmployeeId: employeeId },
        newValues: { managerEmployeeId: null },
      })),
    );
  }
}
