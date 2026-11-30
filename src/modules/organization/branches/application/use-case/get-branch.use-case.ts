import { BranchNotFoundError } from '../../domain/errors/branch.error';
import { BranchOutput, toBranchOutput } from '../dto/branch.dto';
import { IBranchRepository } from '../port/branch.repository.port';

export class GetBranchUseCase {
  constructor(private readonly branchRepository: IBranchRepository) {}

  async execute(id: string): Promise<BranchOutput> {
    const branch = await this.branchRepository.findById(id);
    if (!branch) throw new BranchNotFoundError(id);
    return toBranchOutput(branch);
  }
}
