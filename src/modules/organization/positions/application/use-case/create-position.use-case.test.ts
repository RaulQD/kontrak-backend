import { describe, expect, it } from 'vitest';
import { AuditAction } from '../../../../../shared/audit/audit-entry';
import { Position } from '../../domain/entities/position.entity';
import {
  DuplicatePositionNameError,
  InvalidPositionDataError,
} from '../../domain/errors/position-error';
import { positionCode } from '../../domain/position-code';
import {
  CONTEXT,
  CREATED_AT,
  OTHER_ID,
  POSITION_ID,
  SAVED_AT,
  makeFakes,
} from '../../../../../../tests/helpers/position-fakes';
import { CreatePositionUseCase } from './create-position.use-case';

const makeUseCase = (fakes: ReturnType<typeof makeFakes>) =>
  new CreatePositionUseCase(
    fakes.asRepository,
    () => CONTEXT,
    () => POSITION_ID,
    () => CREATED_AT,
  );

const base = {
  name: 'cajero',
  sctrRiskLevel: 'BAJO' as const,
  requiresSctr: false,
};

describe('CreatePositionUseCase', () => {
  it('normaliza, genera el código, guarda y audita el alta', async () => {
    const fakes = makeFakes();

    const result = await makeUseCase(fakes).execute({
      ...base,
      name: ' supervisor  de playa ',
      minSalary: '1500',
    });

    const code = positionCode('SUPERVISOR DE PLAYA');
    expect(result).toEqual({
      id: POSITION_ID,
      code,
      name: 'SUPERVISOR DE PLAYA',
      sctrRiskLevel: 'BAJO',
      requiresSctr: false,
      minSalary: '1500.00',
      maxSalary: null,
      sunatOccupationCode: null,
      createdAt: CREATED_AT.toISOString(),
      updatedAt: SAVED_AT.toISOString(),
    });
    expect(fakes.repository.findNameOwner).toHaveBeenCalledWith(
      'SUPERVISOR DE PLAYA',
    );
    expect(fakes.repository.create).toHaveBeenCalledWith(expect.any(Position), {
      ...CONTEXT,
      action: AuditAction.CREATE,
      entityType: 'positions',
      entityId: POSITION_ID,
      oldValues: null,
      newValues: {
        code,
        name: 'SUPERVISOR DE PLAYA',
        sctrRiskLevel: 'BAJO',
        requiresSctr: false,
        minSalary: '1500.00',
      },
    });
  });

  it('409 si el nombre ya es de un puesto vigente', async () => {
    const fakes = makeFakes({ nameOwner: { id: OTHER_ID, annulled: false } });
    await expect(makeUseCase(fakes).execute(base)).rejects.toThrow(
      new DuplicatePositionNameError('CAJERO', false).message,
    );
    expect(fakes.repository.create).not.toHaveBeenCalled();
  });

  it('409 si el nombre es de un puesto anulado (D1)', async () => {
    const fakes = makeFakes({ nameOwner: { id: OTHER_ID, annulled: true } });
    await expect(makeUseCase(fakes).execute(base)).rejects.toThrow(/anulado/);
  });

  it('422 por datos inválidos antes de consultar la base', async () => {
    const fakes = makeFakes();
    await expect(
      makeUseCase(fakes).execute({
        ...base,
        minSalary: '2000',
        maxSalary: '1500',
      }),
    ).rejects.toThrow(InvalidPositionDataError);
    expect(fakes.repository.findNameOwner).not.toHaveBeenCalled();
  });
});
