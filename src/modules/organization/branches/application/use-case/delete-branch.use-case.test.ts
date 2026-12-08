import { describe, expect, it } from 'vitest';
import { AuditAction } from '../../../../../shared/audit/audit-entry';
import {
  BranchInUseError,
  BranchNotFoundError,
} from '../../domain/errors/branch.error';
import {
  BRANCH_ID,
  CONTEXT,
  makeBranch,
  makeFakes,
} from '../../../../../../tests/helpers/branch-fakes';
import { DeleteBranchUseCase } from './delete-branch.use-case';

const NOW = new Date('2026-12-30T10:00:00.000Z');

const makeUseCase = (fakes: ReturnType<typeof makeFakes>) =>
  new DeleteBranchUseCase(
    fakes.asRepository,
    fakes.employeeUsage,
    () => CONTEXT,
    () => NOW,
  );

describe('DeleteBranchUseCase', () => {
  it('404 si la sede no existe o ya está anulada', async () => {
    const fakes = makeFakes({ current: null });
    await expect(makeUseCase(fakes).execute(BRANCH_ID)).rejects.toThrow(
      BranchNotFoundError,
    );
  });

  it('409 si algún contrato usa la sede, y no la anula', async () => {
    const fakes = makeFakes({ current: makeBranch(), inUse: true });
    await expect(makeUseCase(fakes).execute(BRANCH_ID)).rejects.toThrow(
      BranchInUseError,
    );
    expect(fakes.repository.softDelete).not.toHaveBeenCalled();
  });

  it('con contratos ya no pregunta por los colaboradores', async () => {
    const fakes = makeFakes({ current: makeBranch(), inUse: true });
    await expect(makeUseCase(fakes).execute(BRANCH_ID)).rejects.toThrow(
      BranchInUseError,
    );
    expect(fakes.employeeUsage.hasEmployeesInBranch).not.toHaveBeenCalled();
  });

  it('409 si algún colaborador tiene asignada la sede, y no la anula (TASK-09)', async () => {
    const fakes = makeFakes({ current: makeBranch(), hasEmployees: true });
    await expect(makeUseCase(fakes).execute(BRANCH_ID)).rejects.toThrow(
      'La sede tiene contratos o colaboradores asociados: no se puede anular',
    );
    expect(fakes.employeeUsage.hasEmployeesInBranch).toHaveBeenCalledWith(
      BRANCH_ID,
    );
    expect(fakes.repository.softDelete).not.toHaveBeenCalled();
  });

  it('anula con la fecha del reloj y audita el DELETE', async () => {
    const fakes = makeFakes({ current: makeBranch() });

    await makeUseCase(fakes).execute(BRANCH_ID);

    expect(fakes.repository.softDelete).toHaveBeenCalledWith(BRANCH_ID, NOW, {
      ...CONTEXT,
      action: AuditAction.DELETE,
      entityType: 'branches',
      entityId: BRANCH_ID,
      oldValues: { deletedAt: null },
      newValues: { deletedAt: NOW.toISOString() },
    });
  });
});
