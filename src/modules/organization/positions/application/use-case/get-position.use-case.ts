import { PositionNotFoundError } from '../../domain/errors/position-error';
import { loadDivisionNames } from '../division';
import { PositionOutput, toPositionOutput } from '../dto/position.dto';
import {
  IPositionDivisionReader,
  IPositionRepository,
} from '../port/position.port';

export class GetPositionUseCase {
  constructor(
    private readonly positionRepository: IPositionRepository,
    private readonly divisionReader: IPositionDivisionReader,
  ) {}

  async execute(id: string): Promise<PositionOutput> {
    const position = await this.positionRepository.findById(id);
    if (!position) throw new PositionNotFoundError(id);
    return toPositionOutput(
      position,
      await loadDivisionNames(this.divisionReader, [position]),
    );
  }
}
