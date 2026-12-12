import { describe, expect, it } from 'vitest';
import { AuditAction } from '../../../../../shared/audit/audit-entry';
import { Division } from '../../domain/entities/division.entity';
import {
  DivisionManagerInactiveError,
  DivisionManagerNotFoundError,
  DivisionNotFoundError,
  DuplicateDivisionCodeError,
} from '../../domain/errors/division.error';
import {
  CONTEXT,
  DIVISION_ID,
  MANAGER_ID,
  OTHER_ID,
  OTHER_MANAGER_ID,
  SAVED_AT,
  employeeRef,
  makeDivision,
  makeFakes,
} from '../../../../../../tests/helpers/division-fakes';
import { UpdateDivisionUseCase } from './update-division.use-case';

const makeUseCase = (fakes: ReturnType<typeof makeFakes>) =>
  new UpdateDivisionUseCase(
    fakes.asRepository,
    fakes.asEmployeeReader,
    () => CONTEXT,
  );

describe('UpdateDivisionUseCase', () => {
  it('404 si la división no existe o está anulada', async () => {
    const fakes = makeFakes({ current: null });
    await expect(
      makeUseCase(fakes).execute(DIVISION_ID, { name: 'X' }),
    ).rejects.toThrow(DivisionNotFoundError);
  });

  it('guarda y audita solo lo que cambió', async () => {
    const fakes = makeFakes({
      current: makeDivision({ managerEmployeeId: MANAGER_ID }),
    });

    const result = await makeUseCase(fakes).execute(DIVISION_ID, {
      name: 'Valet Parking',
    });

    expect(result).toMatchObject({
      name: 'Valet Parking',
      manager: { id: MANAGER_ID, fullName: 'CARLOS RAMIREZ TORRES' },
      updatedAt: SAVED_AT.toISOString(),
    });
    expect(fakes.repository.update).toHaveBeenCalledWith(expect.any(Division), {
      ...CONTEXT,
      action: AuditAction.UPDATE,
      entityType: 'divisions',
      entityId: DIVISION_ID,
      oldValues: { name: 'Valet' },
      newValues: { name: 'Valet Parking' },
    });
  });

  it('si nada cambió no escribe ni consulta el código', async () => {
    const fakes = makeFakes({
      current: makeDivision({ managerEmployeeId: MANAGER_ID }),
    });

    // El mismo código en minúsculas y el mismo jefe en mayúsculas: es el mismo dato.
    const result = await makeUseCase(fakes).execute(DIVISION_ID, {
      code: 'valet',
      managerEmployeeId: MANAGER_ID.toUpperCase(),
    });

    expect(result.manager).toEqual({
      id: MANAGER_ID,
      fullName: 'CARLOS RAMIREZ TORRES',
    });
    expect(fakes.repository.update).not.toHaveBeenCalled();
    expect(fakes.repository.findCodeOwner).not.toHaveBeenCalled();
  });

  it('409 si el código nuevo ya es de otra división', async () => {
    const fakes = makeFakes({
      current: makeDivision(),
      codeOwner: { id: OTHER_ID, annulled: true },
    });
    await expect(
      makeUseCase(fakes).execute(DIVISION_ID, { code: 'ADM' }),
    ).rejects.toThrow(new DuplicateDivisionCodeError('ADM', true).message);
    expect(fakes.repository.update).not.toHaveBeenCalled();
  });

  it('cambia el jefe por otro ACTIVO y lo audita por id', async () => {
    const fakes = makeFakes({
      current: makeDivision({ managerEmployeeId: MANAGER_ID }),
    });

    const result = await makeUseCase(fakes).execute(DIVISION_ID, {
      managerEmployeeId: OTHER_MANAGER_ID,
    });

    expect(result.manager).toEqual({
      id: OTHER_MANAGER_ID,
      fullName: 'LUCIA PAREDES QUISPE',
    });
    expect(fakes.repository.update).toHaveBeenCalledWith(
      expect.any(Division),
      expect.objectContaining({
        oldValues: { managerEmployeeId: MANAGER_ID },
        newValues: { managerEmployeeId: OTHER_MANAGER_ID },
      }),
    );
  });

  it('null quita al jefe sin consultar employees (D4)', async () => {
    const fakes = makeFakes({
      current: makeDivision({ managerEmployeeId: MANAGER_ID }),
    });

    const result = await makeUseCase(fakes).execute(DIVISION_ID, {
      managerEmployeeId: null,
    });

    expect(result.manager).toBeNull();
    expect(fakes.employeeReader.findEmployees).not.toHaveBeenCalled();
    expect(fakes.repository.update).toHaveBeenCalledWith(
      expect.any(Division),
      expect.objectContaining({
        oldValues: { managerEmployeeId: MANAGER_ID },
        newValues: { managerEmployeeId: null },
      }),
    );
  });

  it('un jefe que ya no está ACTIVO no impide editar otro campo (D4)', async () => {
    const fakes = makeFakes({
      current: makeDivision({ managerEmployeeId: MANAGER_ID }),
      employees: [
        employeeRef(MANAGER_ID, 'CARLOS RAMIREZ TORRES', { isActive: false }),
      ],
    });

    const result = await makeUseCase(fakes).execute(DIVISION_ID, {
      name: 'Valet Parking',
    });

    expect(result.name).toBe('Valet Parking');
    expect(fakes.repository.update).toHaveBeenCalled();
  });

  it.each([
    ['no existe', [], DivisionManagerNotFoundError],
    [
      'está anulado',
      [employeeRef(OTHER_MANAGER_ID, 'X', { annulled: true })],
      DivisionManagerNotFoundError,
    ],
    [
      'no está ACTIVO',
      [employeeRef(OTHER_MANAGER_ID, 'X', { isActive: false })],
      DivisionManagerInactiveError,
    ],
  ])('422 si el jefe nuevo %s', async (_caso, employees, error) => {
    const fakes = makeFakes({ current: makeDivision(), employees });
    await expect(
      makeUseCase(fakes).execute(DIVISION_ID, {
        managerEmployeeId: OTHER_MANAGER_ID,
      }),
    ).rejects.toThrow(error);
    expect(fakes.repository.update).not.toHaveBeenCalled();
  });
});
