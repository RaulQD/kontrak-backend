import {
  AuditAction,
  AuditContextProvider,
  AuditEntry,
  AuditValues,
} from '../../../../shared/audit/audit-entry';
import type { IntegrationEventPublisher } from '../../../../shared/events/integration-events';
import { todayInLima } from '../../../../shared/utils/lima-date';
import { Employee } from '../../domain/entities/employee.entity';
import {
  EmployeeNotFoundError,
  SelfTerminationError,
} from '../../domain/errors/employee.error';
import { canReadSensitive } from '../../domain/sensitive-fields';
import { ActorContext } from '../../domain/types';
import { loadAssignmentNames } from '../assignment';
import { EmployeeOutput, toEmployeeOutput } from '../dto/employee.dto';
import { TerminateEmployeeInput } from '../dto/terminate-employee.dto';
import { IActorEmployeeReader } from '../port/actor-employee-reader.port';
import { IEmployeeRepository } from '../port/employee.repository.port';
import { IOrganizationReader } from '../port/organization-reader.port';

/** Lo que cambia el cese, antes y después (D7). */
const terminationSnapshot = (employee: Employee): AuditValues => ({
  status: employee.status,
  terminationDate: employee.terminationDate?.toISOString() ?? null,
  terminationReason: employee.terminationReason,
  terminationReasonDetail: employee.terminationReasonDetail,
});

export class TerminateEmployeeUseCase {
  constructor(
    private readonly employeeRepository: IEmployeeRepository,
    private readonly organizationReader: IOrganizationReader,
    private readonly actorEmployees: IActorEmployeeReader,
    private readonly events: IntegrationEventPublisher,
    private readonly auditContext: AuditContextProvider,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async execute(
    id: string,
    input: TerminateEmployeeInput,
    actor: ActorContext,
  ): Promise<EmployeeOutput> {
    // 1. Existencia: un anulado cuenta como inexistente.
    const current = await this.employeeRepository.findById(id);
    if (!current) throw new EmployeeNotFoundError(id);

    // 2. D6: quien se va no registra su propia salida.
    const actorEmployeeId = await this.actorEmployees.findEmployeeIdOfUser(
      actor.userId,
    );
    if (actorEmployeeId === current.id) throw new SelfTerminationError();

    const now = this.clock();
    // 3. Reglas del dominio: 409 si ya está cesado, 422 por fechas y motivo.
    const next = current.terminate(
      {
        date: input.terminationDate,
        reason: input.reason,
        reasonDetail: input.reasonDetail ?? null,
      },
      todayInLima(now),
    );

    // 4. El cambio y su auditoría, en una transacción.
    await this.employeeRepository.terminate(
      next,
      this.auditEntry(current, next),
    );

    // 5. Después del commit (D10): si un consumidor falla, el cese se mantiene.
    //    publish espera a los consumidores y nunca lanza.
    await this.events.publish('EmployeeTerminated', {
      employeeId: next.id,
      terminationDate: input.terminationDate.toISOString().slice(0, 10),
      reason: input.reason,
      occurredAt: now.toISOString(),
    });

    return this.readBack(id, actor);
  }

  private async readBack(
    id: string,
    actor: ActorContext,
  ): Promise<EmployeeOutput> {
    const includeSensitive = canReadSensitive(actor.permissions);
    const view = await this.employeeRepository.findViewById(id, {
      includeSensitive,
    });
    if (!view) throw new EmployeeNotFoundError(id);
    const names = await loadAssignmentNames(this.organizationReader, [view]);
    return toEmployeeOutput(view, includeSensitive, names);
  }

  private auditEntry(current: Employee, next: Employee): AuditEntry {
    return {
      ...this.auditContext(),
      action: AuditAction.UPDATE,
      entityType: 'employees',
      entityId: current.id,
      oldValues: terminationSnapshot(current),
      newValues: terminationSnapshot(next),
    };
  }
}
