import { DivisionOutput, toDivisionOutput } from '../dto/division.dto';
import { loadManagers } from '../manager';
import {
  DivisionFilters,
  IDivisionEmployeesReader,
  IDivisionRepository,
  Page,
} from '../port/division.port';

export class ListDivisionsUseCase {
  constructor(
    private readonly divisionRepository: IDivisionRepository,
    private readonly employeesDivisionReader: IDivisionEmployeesReader,
  ) {}
  async execute(filters: DivisionFilters): Promise<Page<DivisionOutput>> {
    const page = await this.divisionRepository.list(filters);
    //los jefes de toda la pagina en una sola consulta
    const managers = await loadManagers(
      this.employeesDivisionReader,
      page.items,
    );
    return {
      ...page,
      items: page.items.map((division) => toDivisionOutput(division, managers)),
    };
  }
}
