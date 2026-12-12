import { DivisionNotFoundError } from '../../domain/errors/division.error';
import { DivisionOutput, toDivisionOutput } from '../dto/division.dto';
import { loadManagers } from '../manager';
import {
  IDivisionEmployeesReader,
  IDivisionRepository,
} from '../port/division.port';

export class GetDivisionUseCase {
  constructor(
    private readonly divisionRepository: IDivisionRepository,
    private readonly employeeDivisionReader: IDivisionEmployeesReader,
  ) {}
  async execute(id: string): Promise<DivisionOutput> {
    const division = await this.divisionRepository.findById(id);
    if (!division) {
      throw new DivisionNotFoundError(id);
    }
    const managers = await loadManagers(this.employeeDivisionReader, [
      division,
    ]);
    return toDivisionOutput(division, managers);
  }
}
