import { describe, expect, it } from 'vitest';
import { PositionNotFoundError } from '../../domain/errors/position-error';
import {
  CREATED_AT,
  POSITION_ID,
  makeFakes,
  makePosition,
} from '../../../../../../tests/helpers/position-fakes';
import { GetPositionUseCase } from './get-position.use-case';
import { ListPositionsUseCase } from './list-position.use-case';

describe('GetPositionUseCase', () => {
  it('devuelve el puesto con las fechas en ISO', async () => {
    const position = makePosition({ minSalary: '1130' });
    const fakes = makeFakes({ current: position });

    const result = await new GetPositionUseCase(fakes.asRepository).execute(
      POSITION_ID,
    );

    expect(result).toMatchObject({
      id: POSITION_ID,
      code: position.code,
      name: 'CAJERO',
      minSalary: '1130.00',
      createdAt: CREATED_AT.toISOString(),
    });
  });

  it('404 si no existe o está anulado', async () => {
    const fakes = makeFakes();
    await expect(
      new GetPositionUseCase(fakes.asRepository).execute(POSITION_ID),
    ).rejects.toThrow(PositionNotFoundError);
  });
});

describe('ListPositionsUseCase', () => {
  it('pasa los filtros y convierte cada puesto a su salida', async () => {
    const fakes = makeFakes();
    fakes.repository.list.mockResolvedValue({
      items: [makePosition()],
      total: 1,
      page: 1,
      limit: 20,
    });
    const filters = {
      page: 1,
      limit: 20,
      sctrRiskLevel: 'ALTO' as const,
      requiresSctr: true,
    };

    const result = await new ListPositionsUseCase(fakes.asRepository).execute(
      filters,
    );

    expect(fakes.repository.list).toHaveBeenCalledWith(filters);
    expect(result).toMatchObject({ total: 1, page: 1, limit: 20 });
    expect(result.items[0]).toMatchObject({ id: POSITION_ID, name: 'CAJERO' });
  });
});
