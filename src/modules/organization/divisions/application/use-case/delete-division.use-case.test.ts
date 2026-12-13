import { describe, expect, it } from 'vitest';
import { AuditAction } from '../../../../../shared/audit/audit-entry';
import {
  DivisionInUseError,
  DivisionNotFoundError,
} from '../../domain/errors/division.error';
import {
  CONTEXT,
  DIVISION_ID,
  MANAGER_ID,
  makeDivision,
  makeFakes,
} from '../../../../../../tests/helpers/division-fakes';
import { DeleteDivisionUseCase } from './delete-division.use-case';

const NOW = new Date('2027-01-13T15:00:00.000Z');

const makeUseCase = (fakes: ReturnType<typeof makeFakes>) =>
  new DeleteDivisionUseCase(
    fakes.asRepository,
    fakes.asEmployeeReader,
    () => CONTEXT,
    () => NOW,
  );

describe('DeleteDivisionUseCase', () => {
  it('anula con la fecha del reloj y audita un DELETE', async () => {
    // Una división con jefe también se puede anular.
    const fakes = makeFakes({
      current: makeDivision({ managerEmployeeId: MANAGER_ID }),
    });

    await makeUseCase(fakes).execute(DIVISION_ID);

    expect(fakes.repository.softDelete).toHaveBeenCalledWith(DIVISION_ID, NOW, {
      ...CONTEXT,
      action: AuditAction.DELETE,
      entityType: 'divisions',
      entityId: DIVISION_ID,
      oldValues: { deletedAt: null },
      newValues: { deletedAt: NOW.toISOString() },
    });
  });

  it('404 si no existe o ya está anulada', async () => {
    const fakes = makeFakes({ current: null });
    await expect(makeUseCase(fakes).execute(DIVISION_ID)).rejects.toThrow(
      DivisionNotFoundError,
    );
    expect(fakes.repository.isInUse).not.toHaveBeenCalled();
    expect(fakes.repository.softDelete).not.toHaveBeenCalled();
  });

  it('409 si la usan contratos o puestos, sin preguntar por colaboradores (D7)', async () => {
    const fakes = makeFakes({ current: makeDivision(), inUse: true });

    await expect(makeUseCase(fakes).execute(DIVISION_ID)).rejects.toThrow(
      'La división tiene contratos, colaboradores o puestos asociados: no se puede anular',
    );
    expect(fakes.employeeReader.hasEmployeesInDivision).not.toHaveBeenCalled();
    expect(fakes.repository.softDelete).not.toHaveBeenCalled();
  });

  it('409 si algún colaborador la tiene asignada (D7)', async () => {
    const fakes = makeFakes({
      current: makeDivision(),
      employeesInDivision: true,
    });

    await expect(makeUseCase(fakes).execute(DIVISION_ID)).rejects.toThrow(
      DivisionInUseError,
    );
    expect(fakes.employeeReader.hasEmployeesInDivision).toHaveBeenCalledWith(
      DIVISION_ID,
    );
    expect(fakes.repository.softDelete).not.toHaveBeenCalled();
  });
});
