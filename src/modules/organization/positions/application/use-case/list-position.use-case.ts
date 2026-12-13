import { loadDivisionNames } from '../division';
import { PositionOutput, toPositionOutput } from '../dto/position.dto';
import {
  IPositionDivisionReader,
  IPositionRepository,
  Page,
  PositionFilters,
} from '../port/position.port';

export class ListPositionsUseCase {
  constructor(
    private readonly positionRepository: IPositionRepository,
    private readonly divisionReader: IPositionDivisionReader,
  ) {}

  async execute(filters: PositionFilters): Promise<Page<PositionOutput>> {
    const page = await this.positionRepository.list(filters);
    // Las divisiones de toda la página en una sola consulta.
    const divisions = await loadDivisionNames(this.divisionReader, page.items);
    return {
      ...page,
      items: page.items.map((position) =>
        toPositionOutput(position, divisions),
      ),
    };
  }
}
