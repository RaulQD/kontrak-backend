import { describe, expect, it } from 'vitest';
import { AuditAction } from '../../../../../shared/audit/audit-entry';
import {
  DuplicateBranchCodeError,
  InvalidBranchDataError,
  UbigeoNotFoundError,
} from '../../domain/errors/branch.error';
import { Branch } from '../../domain/entities/branch.entity';
import {
  BRANCH_ID,
  CONTEXT,
  CREATED_AT,
  OTHER_ID,
  SAVED_AT,
  makeFakes,
} from '../../../../../../tests/helpers/branch-fakes';
import { CreateBranchUseCase } from './create-branch.use-case';

const makeUseCase = (fakes: ReturnType<typeof makeFakes>) =>
  new CreateBranchUseCase(
    fakes.asRepository,
    fakes.asUbigeoReader,
    () => CONTEXT,
    () => BRANCH_ID,
    () => CREATED_AT,
  );

describe('CreateBranchUseCase', () => {
  it('normaliza, guarda y audita el alta con los campos que tienen valor', async () => {
    const fakes = makeFakes();

    const result = await makeUseCase(fakes).execute({
      code: 'lima-01',
      name: ' Playa Larcomar ',
      kind: 'PLAYA',
      ubigeoId: '150122',
    });

    expect(result).toEqual({
      id: BRANCH_ID,
      code: 'LIMA-01',
      name: 'Playa Larcomar',
      address: null,
      ubigeoId: '150122',
      kind: 'PLAYA',
      sunatEstablishmentCode: null,
      createdAt: CREATED_AT.toISOString(),
      updatedAt: SAVED_AT.toISOString(),
    });
    expect(fakes.repository.findCodeOwner).toHaveBeenCalledWith('LIMA-01');
    expect(fakes.repository.create).toHaveBeenCalledWith(expect.any(Branch), {
      ...CONTEXT,
      action: AuditAction.CREATE,
      entityType: 'branches',
      entityId: BRANCH_ID,
      oldValues: null,
      newValues: {
        code: 'LIMA-01',
        name: 'Playa Larcomar',
        ubigeoId: '150122',
        kind: 'PLAYA',
      },
    });
  });

  it('409 si el código ya es de una sede vigente', async () => {
    const fakes = makeFakes({ codeOwner: { id: OTHER_ID, annulled: false } });
    await expect(
      makeUseCase(fakes).execute({ code: 'LIMA-01', name: 'X', kind: 'PLAYA' }),
    ).rejects.toThrow(new DuplicateBranchCodeError('LIMA-01', false).message);
    expect(fakes.repository.create).not.toHaveBeenCalled();
  });

  it('409 si el código es de una sede anulada (D1)', async () => {
    const fakes = makeFakes({ codeOwner: { id: OTHER_ID, annulled: true } });
    await expect(
      makeUseCase(fakes).execute({ code: 'LIMA-01', name: 'X', kind: 'PLAYA' }),
    ).rejects.toThrow(/anulada/);
  });

  it('422 si el ubigeo no existe en el catálogo', async () => {
    const fakes = makeFakes({ ubigeoExists: false });
    await expect(
      makeUseCase(fakes).execute({
        code: 'LIMA-01',
        name: 'X',
        kind: 'PLAYA',
        ubigeoId: '999999',
      }),
    ).rejects.toThrow(UbigeoNotFoundError);
    expect(fakes.repository.create).not.toHaveBeenCalled();
  });

  it('sin ubigeo no consulta el catálogo', async () => {
    const fakes = makeFakes();
    await makeUseCase(fakes).execute({ code: 'A1', name: 'X', kind: 'PLAYA' });
    expect(fakes.ubigeoReader.exists).not.toHaveBeenCalled();
  });

  it('422 por datos inválidos antes de consultar la base', async () => {
    const fakes = makeFakes();
    await expect(
      makeUseCase(fakes).execute({
        code: 'LIMA-01',
        name: 'X',
        kind: 'PLAYA',
        sunatEstablishmentCode: '12',
      }),
    ).rejects.toThrow(InvalidBranchDataError);
    expect(fakes.repository.findCodeOwner).not.toHaveBeenCalled();
  });
});
