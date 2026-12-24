import { canReadSensitive } from '../../domain/sensitive-fields';
import type { ActorContext, EmployeeFilters, Page } from '../../domain/types';
import { loadAssignmentNames } from '../assignment';
import { EmployeeOutput, toEmployeeOutput } from '../dto/employee.dto';
import type { IEmployeeRepository } from '../port/employee.repository.port';
import type { IOrganizationReader } from '../port/organization-reader.port';

export class ListEmployeesUseCase {
  constructor(
    private readonly employeeRepository: IEmployeeRepository,
    private readonly organizationReader: IOrganizationReader,
  ) {}

  async execute(
    filters: EmployeeFilters,
    actor: ActorContext,
  ): Promise<Page<EmployeeOutput>> {
    const includeSensitive = canReadSensitive(actor.permissions);
    const page = await this.employeeRepository.list(filters, {
      includeSensitive,
    });
    // Una consulta por tipo para toda la página, no una por colaborador.
    const names = await loadAssignmentNames(
      this.organizationReader,
      page.items,
    );
    return {
      ...page,
      items: page.items.map((view) =>
        toEmployeeOutput(view, includeSensitive, names),
      ),
    };
  }
}
