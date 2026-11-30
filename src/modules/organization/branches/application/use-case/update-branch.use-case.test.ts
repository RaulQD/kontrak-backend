import { describe, expect, it } from 'vitest';
import { AuditAction } from '../../../../../shared/audit/audit-entry';
import { Branch } from '../../domain/entities/branch.entity';
import {
  BranchNotFoundError,
  DuplicateBranchCodeError,
  UbigeoNotFoundError,
} from '../../domain/errors/branch.error';
import {
  BRANCH_ID,
  CONTEXT,
  OTHER_ID,
  SAVED_AT,
  makeBranch,
  makeFakes,
} from '../../../../../../tests/helpers/branch-fakes';
import { UpdateBranchUseCase } from './update-branch.use-case';

const makeUseCase = (fakes: ReturnType<typeof makeFakes>) =>
  new UpdateBranchUseCase(
    fakes.asRepository,
    fakes.asUbigeoReader,
    () => CONTEXT,
  );

describe('UpdateBranchUseCase', () => {
  it('404 si la sede no existe o está anulada', async () => {
    const fakes = makeFakes({ current: null });
    await expect(
      makeUseCase(fakes).execute(BRANCH_ID, { name: 'X' }),
    ).rejects.toThrow(BranchNotFoundError);
  });

  it('guarda y audita solo lo que cambió', async () => {
    const fakes = makeFakes({ current: makeBranch({ address: 'Av. 1' }) });

    const result = await makeUseCase(fakes).execute(BRANCH_ID, {
      name: 'Playa Nueva',
      address: null,
    });

    expect(result).toMatchObject({
      name: 'Playa Nueva',
      address: null,
      updatedAt: SAVED_AT.toISOString(),
    });
    expect(fakes.repository.update).toHaveBeenCalledWith(expect.any(Branch), {
      ...CONTEXT,
      action: AuditAction.UPDATE,
      entityType: 'branches',
      entityId: BRANCH_ID,
      oldValues: { name: 'Playa Larcomar', address: 'Av. 1' },
      newValues: { name: 'Playa Nueva', address: null },
    });
  });

  it('si nada cambió no escribe ni consulta la base', async () => {
    const fakes = makeFakes({ current: makeBranch() });

    // El mismo código en minúsculas y el nombre con espacios: es el mismo dato.
    await makeUseCase(fakes).execute(BRANCH_ID, {
      code: 'lima-01',
      name: '  Playa Larcomar  ',
    });

    expect(fakes.repository.update).not.toHaveBeenCalled();
    expect(fakes.repository.findCodeOwner).not.toHaveBeenCalled();
  });

  it('409 si el código nuevo es de otra sede', async () => {
    const fakes = makeFakes({
      current: makeBranch(),
      codeOwner: { id: OTHER_ID, annulled: false },
    });
    await expect(
      makeUseCase(fakes).execute(BRANCH_ID, { code: 'LIMA-02' }),
    ).rejects.toThrow(DuplicateBranchCodeError);
    expect(fakes.repository.update).not.toHaveBeenCalled();
  });

  it('422 si el ubigeo nuevo no existe', async () => {
    const fakes = makeFakes({ current: makeBranch(), ubigeoExists: false });
    await expect(
      makeUseCase(fakes).execute(BRANCH_ID, { ubigeoId: '999999' }),
    ).rejects.toThrow(UbigeoNotFoundError);
    expect(fakes.repository.update).not.toHaveBeenCalled();
  });

  it('no vuelve a consultar el ubigeo si no cambió', async () => {
    const fakes = makeFakes({ current: makeBranch({ ubigeoId: '150122' }) });
    await makeUseCase(fakes).execute(BRANCH_ID, {
      ubigeoId: '150122',
      name: 'Otra',
    });
    expect(fakes.ubigeoReader.exists).not.toHaveBeenCalled();
  });
});
