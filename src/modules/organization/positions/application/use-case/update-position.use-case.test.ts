import { describe, expect, it } from 'vitest';
import { AuditAction } from '../../../../../shared/audit/audit-entry';
import {
  DuplicatePositionNameError,
  InvalidPositionDataError,
  PositionDivisionInactiveError,
  PositionDivisionNotFoundError,
  PositionNotFoundError,
} from '../../domain/errors/position-error';
import {
  CONTEXT,
  DIVISION_ID,
  OTHER_DIVISION_ID,
  OTHER_ID,
  POSITION_ID,
  SAVED_AT,
  divisionRef,
  makeFakes,
  makePosition,
} from '../../../../../../tests/helpers/position-fakes';
import { UpdatePositionUseCase } from './update-position.use-case';

const makeUseCase = (fakes: ReturnType<typeof makeFakes>) =>
  new UpdatePositionUseCase(
    fakes.asRepository,
    fakes.asDivisionReader,
    () => CONTEXT,
  );

describe('UpdatePositionUseCase', () => {
  it('404 si el puesto no existe o está anulado', async () => {
    const fakes = makeFakes();
    await expect(
      makeUseCase(fakes).execute(POSITION_ID, { name: 'X' }),
    ).rejects.toThrow(PositionNotFoundError);
  });

  it('guarda y audita solo lo que cambió; el código se queda', async () => {
    const current = makePosition({ minSalary: '1130' });
    const fakes = makeFakes({ current });

    const result = await makeUseCase(fakes).execute(POSITION_ID, {
      name: 'cajero principal',
      sctrRiskLevel: 'BAJO',
      maxSalary: '1800',
    });

    expect(result).toMatchObject({
      code: current.code,
      name: 'CAJERO PRINCIPAL',
      maxSalary: '1800.00',
      updatedAt: SAVED_AT.toISOString(),
    });
    expect(fakes.repository.update.mock.calls[0]?.[1]).toEqual({
      ...CONTEXT,
      action: AuditAction.UPDATE,
      entityType: 'positions',
      entityId: POSITION_ID,
      oldValues: { name: 'CAJERO', maxSalary: null },
      newValues: { name: 'CAJERO PRINCIPAL', maxSalary: '1800.00' },
    });
  });

  it('si nada cambió no escribe ni consulta la base', async () => {
    const current = makePosition({ minSalary: '1130.00' });
    const fakes = makeFakes({ current });

    const result = await makeUseCase(fakes).execute(POSITION_ID, {
      name: ' cajero ',
      minSalary: '1130',
    });

    expect(result.updatedAt).toBe(current.updatedAt.toISOString());
    expect(fakes.repository.findNameOwner).not.toHaveBeenCalled();
    expect(fakes.repository.update).not.toHaveBeenCalled();
  });

  it('409 si el nombre nuevo es de otro puesto', async () => {
    const fakes = makeFakes({
      current: makePosition(),
      nameOwner: { id: OTHER_ID, annulled: false },
    });
    await expect(
      makeUseCase(fakes).execute(POSITION_ID, { name: 'anfitrion(a)' }),
    ).rejects.toThrow(
      new DuplicatePositionNameError('ANFITRION(A)', false).message,
    );
    expect(fakes.repository.update).not.toHaveBeenCalled();
  });

  it('422 si el monto nuevo deja el mínimo por encima del máximo guardado', async () => {
    const fakes = makeFakes({
      current: makePosition({ minSalary: '1130', maxSalary: '1500' }),
    });
    await expect(
      makeUseCase(fakes).execute(POSITION_ID, { minSalary: '1600' }),
    ).rejects.toThrow(InvalidPositionDataError);
    expect(fakes.repository.update).not.toHaveBeenCalled();
  });

  describe('división (US-034, D12)', () => {
    it('cambia la división por otra activa y la audita por id', async () => {
      const fakes = makeFakes({
        current: makePosition({ divisionId: DIVISION_ID }),
      });

      const result = await makeUseCase(fakes).execute(POSITION_ID, {
        divisionId: OTHER_DIVISION_ID,
      });

      expect(result.division).toEqual({ id: OTHER_DIVISION_ID, name: 'Valet' });
      expect(fakes.repository.update.mock.calls[0]?.[1]).toMatchObject({
        oldValues: { divisionId: DIVISION_ID },
        newValues: { divisionId: OTHER_DIVISION_ID },
      });
    });

    it('null la quita sin validar ninguna división', async () => {
      const fakes = makeFakes({
        current: makePosition({ divisionId: DIVISION_ID }),
      });

      const result = await makeUseCase(fakes).execute(POSITION_ID, {
        divisionId: null,
      });

      expect(result.division).toBeNull();
      expect(fakes.divisionReader.findRefs).not.toHaveBeenCalled();
    });

    it('la misma división en mayúsculas no es un cambio: no escribe', async () => {
      const fakes = makeFakes({
        current: makePosition({ divisionId: DIVISION_ID }),
      });

      const result = await makeUseCase(fakes).execute(POSITION_ID, {
        divisionId: DIVISION_ID.toUpperCase(),
      });

      expect(result.division?.id).toBe(DIVISION_ID);
      expect(fakes.repository.update).not.toHaveBeenCalled();
    });

    it('una división actual que se desactivó no impide editar otro campo', async () => {
      const fakes = makeFakes({
        current: makePosition({ divisionId: DIVISION_ID }),
        divisions: [divisionRef(DIVISION_ID, 'Vieja', { isActive: false })],
      });

      const result = await makeUseCase(fakes).execute(POSITION_ID, {
        name: 'cajero principal',
      });

      expect(result.name).toBe('CAJERO PRINCIPAL');
      expect(fakes.repository.update).toHaveBeenCalled();
    });

    it.each([
      ['no existe', [], PositionDivisionNotFoundError],
      [
        'está anulada',
        [divisionRef(OTHER_DIVISION_ID, 'X', { annulled: true })],
        PositionDivisionNotFoundError,
      ],
      [
        'está inactiva',
        [divisionRef(OTHER_DIVISION_ID, 'X', { isActive: false })],
        PositionDivisionInactiveError,
      ],
    ])('422 si la división nueva %s', async (_caso, divisions, error) => {
      const fakes = makeFakes({ current: makePosition(), divisions });
      await expect(
        makeUseCase(fakes).execute(POSITION_ID, {
          divisionId: OTHER_DIVISION_ID,
        }),
      ).rejects.toThrow(error);
      expect(fakes.repository.update).not.toHaveBeenCalled();
    });
  });
});
