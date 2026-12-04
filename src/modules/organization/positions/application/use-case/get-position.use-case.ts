import { PositionNotFoundError } from '../../domain/errors/position-error';
import { PositionOutput, toPositionOutput } from '../dto/position.dto';
import { IPositionRepository } from '../port/position.port';

export class GetPositionUseCase {
  constructor(private readonly positionRepository: IPositionRepository) {}

  async execute(id: string): Promise<PositionOutput> {
    const position = await this.positionRepository.findById(id);
    if (!position) throw new PositionNotFoundError(id);
    return toPositionOutput(position);
  }
}
