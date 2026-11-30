import {
  BranchFilters,
  IBranchRepository,
  Page,
} from '../port/branch.repository.port';
import { BranchOutput, toBranchOutput } from '../dto/branch.dto';

export class ListBranchesUseCase {
  constructor(private readonly branchRepository: IBranchRepository) {}
  async execute(filters: BranchFilters): Promise<Page<BranchOutput>> {
    const page = await this.branchRepository.list(filters);

    return { ...page, items: page.items.map(toBranchOutput) };
  }
}
