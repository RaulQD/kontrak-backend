import { describe, expect, it } from 'vitest';
import { AuditAction } from '../../../../../shared/audit/audit-entry';
import { Division } from '../../domain/entities/division.entity';
import {
  DivisionManagerInactiveError,
  DivisionManagerNotFoundError,
  DuplicateDivisionCodeError,
  InvalidDivisionDataError,
} from '../../domain/errors/division.error';
import {
  CONTEXT,
  CREATED_AT,
  DIVISION_ID,
  MANAGER_ID,
  OTHER_ID,
  SAVED_AT,
  employeeRef,
  makeFakes,
} from '../../../../../../tests/helpers/division-fakes';
import { CreateDivisionUseCase } from './create-division.use-case';

const makeUseCase = (fakes: ReturnType<typeof makeFakes>) =>
  new CreateDivisionUseCase(
    fakes.asRepository,
    fakes.asEmployeeReader,
    () => CONTEXT,
    () => DIVISION_ID,
    () => CREATED_AT,
  );

describe('CreateDivisionUseCase', () => {
  it('normaliza, guarda, audita y devuelve al jefe con su nombre', async () => {
    const fakes = makeFakes();

    const result = await makeUseCase(fakes).execute({
      code: ' valet ',
      name: ' Valet ',
      managerEmployeeId: MANAGER_ID.toUpperCase(),
    });

    expect(result).toEqual({
      id: DIVISION_ID,
      code: 'VALET',
      name: 'Valet',
      manager: { id: MANAGER_ID, fullName: 'CARLOS RAMIREZ TORRES' },
      createdAt: CREATED_AT.toISOString(),
      updatedAt: SAVED_AT.toISOString(),
    });
    expect(fakes.repository.findCodeOwner).toHaveBeenCalledWith('VALET');
    expect(fakes.repository.create).toHaveBeenCalledWith(expect.any(Division), {
      ...CONTEXT,
      action: AuditAction.CREATE,
      entityType: 'divisions',
      entityId: DIVISION_ID,
      oldValues: null,
      // D13: el jefe se audita por id, en minúsculas.
      newValues: {
        code: 'VALET',
        name: 'Valet',
        managerEmployeeId: MANAGER_ID,
      },
    });
  });

  it('sin jefe: manager null y no consulta employees', async () => {
    const fakes = makeFakes();

    const result = await makeUseCase(fakes).execute({
      code: 'VALET',
      name: 'Valet',
    });

    expect(result.manager).toBeNull();
    expect(fakes.employeeReader.findEmployees).not.toHaveBeenCalled();
    expect(fakes.repository.create).toHaveBeenCalledWith(
      expect.any(Division),
      expect.objectContaining({ newValues: { code: 'VALET', name: 'Valet' } }),
    );
  });

  it('409 si el código ya es de una división vigente', async () => {
    const fakes = makeFakes({ codeOwner: { id: OTHER_ID, annulled: false } });
    await expect(
      makeUseCase(fakes).execute({ code: 'VALET', name: 'Valet' }),
    ).rejects.toThrow(new DuplicateDivisionCodeError('VALET', false).message);
    expect(fakes.repository.create).not.toHaveBeenCalled();
  });

  it('409 si el código es de una división anulada (D2)', async () => {
    const fakes = makeFakes({ codeOwner: { id: OTHER_ID, annulled: true } });
    await expect(
      makeUseCase(fakes).execute({ code: 'VALET', name: 'Valet' }),
    ).rejects.toThrow(/anulada/);
    expect(fakes.repository.create).not.toHaveBeenCalled();
  });

  it.each([
    ['no existe', []],
    ['está anulado', [employeeRef(MANAGER_ID, 'X', { annulled: true })]],
  ])('422 si el jefe %s (D4)', async (_caso, employees) => {
    const fakes = makeFakes({ employees });
    await expect(
      makeUseCase(fakes).execute({
        code: 'VALET',
        name: 'Valet',
        managerEmployeeId: MANAGER_ID,
      }),
    ).rejects.toThrow(DivisionManagerNotFoundError);
    expect(fakes.repository.create).not.toHaveBeenCalled();
  });

  it('422 si el jefe no está ACTIVO (D4)', async () => {
    const fakes = makeFakes({
      employees: [employeeRef(MANAGER_ID, 'X', { isActive: false })],
    });
    await expect(
      makeUseCase(fakes).execute({
        code: 'VALET',
        name: 'Valet',
        managerEmployeeId: MANAGER_ID,
      }),
    ).rejects.toThrow(DivisionManagerInactiveError);
    expect(fakes.repository.create).not.toHaveBeenCalled();
  });

  it('valida la entidad antes de consultar la base', async () => {
    const fakes = makeFakes();
    await expect(
      makeUseCase(fakes).execute({ code: 'VALET 01', name: 'Valet' }),
    ).rejects.toThrow(InvalidDivisionDataError);
    expect(fakes.repository.findCodeOwner).not.toHaveBeenCalled();
  });
});
