import { PositionOutput, toPositionOutput } from '../dto/position.dto';
import {
  IPositionRepository,
  Page,
  PositionFilters,
} from '../port/position.port';

export class ListPositionsUseCase {
  constructor(private readonly positionRepository: IPositionRepository) {}

  async execute(filters: PositionFilters): Promise<Page<PositionOutput>> {
    const page = await this.positionRepository.list(filters);
    return { ...page, items: page.items.map(toPositionOutput) };
  }
}
