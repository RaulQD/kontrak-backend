import { describe, expect, it } from 'vitest';
import { BranchNotFoundError } from '../../domain/errors/branch.error';
import {
  BRANCH_ID,
  CREATED_AT,
  makeBranch,
  makeFakes,
} from '../../../../../../tests/helpers/branch-fakes';
import { GetBranchUseCase } from './get-branch.use-case';
import { ListBranchesUseCase } from './list-branch.use-case';

describe('GetBranchUseCase', () => {
  it('devuelve la sede con las fechas en ISO', async () => {
    const fakes = makeFakes({ current: makeBranch() });
    const result = await new GetBranchUseCase(fakes.asRepository).execute(
      BRANCH_ID,
    );
    expect(result).toMatchObject({
      id: BRANCH_ID,
      code: 'LIMA-01',
      createdAt: CREATED_AT.toISOString(),
    });
  });

  it('404 si no existe o está anulada', async () => {
    const fakes = makeFakes({ current: null });
    await expect(
      new GetBranchUseCase(fakes.asRepository).execute(BRANCH_ID),
    ).rejects.toThrow(BranchNotFoundError);
  });
});

describe('ListBranchesUseCase', () => {
  it('pasa los filtros y convierte cada sede a su salida', async () => {
    const fakes = makeFakes();
    const page = { items: [makeBranch()], total: 1, page: 1, limit: 20 };
    fakes.repository.list.mockResolvedValue(page);
    const filters = { page: 1, limit: 20, kind: 'PLAYA' as const };

    const result = await new ListBranchesUseCase(fakes.asRepository).execute(
      filters,
    );

    expect(fakes.repository.list).toHaveBeenCalledWith(filters);
    expect(result).toMatchObject({ total: 1, page: 1, limit: 20 });
    expect(result.items[0]).toMatchObject({ id: BRANCH_ID, code: 'LIMA-01' });
  });
});
