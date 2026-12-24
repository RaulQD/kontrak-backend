import { describe, expect, it } from 'vitest';
import { AuditAction } from '../../../../../shared/audit/audit-entry';
import {
  PositionInUseError,
  PositionNotFoundError,
} from '../../domain/errors/position-error';
import {
  CONTEXT,
  POSITION_ID,
  SAVED_AT,
  makeFakes,
  makePosition,
} from '../../../../../../tests/helpers/position-fakes';
import { DeletePositionUseCase } from './delete-position.use-case';

const makeUseCase = (fakes: ReturnType<typeof makeFakes>) =>
  new DeletePositionUseCase(
    fakes.asRepository,
    fakes.employeeUsage,
    () => CONTEXT,
    () => SAVED_AT,
  );

describe('DeletePositionUseCase', () => {
  it('404 si el puesto no existe o ya está anulado', async () => {
    const fakes = makeFakes();
    await expect(makeUseCase(fakes).execute(POSITION_ID)).rejects.toThrow(
      PositionNotFoundError,
    );
    expect(fakes.repository.softDelete).not.toHaveBeenCalled();
  });

  it('409 si algún contrato usa el puesto, y no lo anula (D6)', async () => {
    const fakes = makeFakes({ current: makePosition(), inUse: true });
    await expect(makeUseCase(fakes).execute(POSITION_ID)).rejects.toThrow(
      PositionInUseError,
    );
    expect(fakes.repository.softDelete).not.toHaveBeenCalled();
  });

  it('con contratos ya no pregunta por los colaboradores', async () => {
    const fakes = makeFakes({ current: makePosition(), inUse: true });
    await expect(makeUseCase(fakes).execute(POSITION_ID)).rejects.toThrow(
      PositionInUseError,
    );
    expect(fakes.employeeUsage.hasEmployeesInPosition).not.toHaveBeenCalled();
  });

  it('409 si algún colaborador tiene asignado el puesto, y no lo anula (TASK-09)', async () => {
    const fakes = makeFakes({ current: makePosition(), hasEmployees: true });
    await expect(makeUseCase(fakes).execute(POSITION_ID)).rejects.toThrow(
      'El puesto tiene contratos o colaboradores asociados: no se puede anular',
    );
    expect(fakes.employeeUsage.hasEmployeesInPosition).toHaveBeenCalledWith(
      POSITION_ID,
    );
    expect(fakes.repository.softDelete).not.toHaveBeenCalled();
  });

  it('anula con la fecha del reloj y audita el DELETE', async () => {
    const fakes = makeFakes({ current: makePosition() });

    await makeUseCase(fakes).execute(POSITION_ID);

    expect(fakes.repository.softDelete).toHaveBeenCalledWith(
      POSITION_ID,
      SAVED_AT,
      {
        ...CONTEXT,
        action: AuditAction.DELETE,
        entityType: 'positions',
        entityId: POSITION_ID,
        oldValues: { deletedAt: null },
        newValues: { deletedAt: SAVED_AT.toISOString() },
      },
    );
  });
});
