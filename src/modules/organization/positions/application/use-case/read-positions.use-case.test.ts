import { describe, expect, it } from 'vitest';
import { PositionNotFoundError } from '../../domain/errors/position-error';
import {
  CREATED_AT,
  DIVISION_ID,
  POSITION_ID,
  makeFakes,
  makePosition,
} from '../../../../../../tests/helpers/position-fakes';
import { Position } from '../../domain/entities/position.entity';
import { GetPositionUseCase } from './get-position.use-case';
import { ListPositionsUseCase } from './list-position.use-case';

describe('GetPositionUseCase', () => {
  it('devuelve el puesto con las fechas en ISO', async () => {
    const position = makePosition({ minSalary: '1130' });
    const fakes = makeFakes({ current: position });

    const result = await new GetPositionUseCase(
      fakes.asRepository,
      fakes.asDivisionReader,
    ).execute(POSITION_ID);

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
      new GetPositionUseCase(
        fakes.asRepository,
        fakes.asDivisionReader,
      ).execute(POSITION_ID),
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

    const result = await new ListPositionsUseCase(
      fakes.asRepository,
      fakes.asDivisionReader,
    ).execute(filters);

    expect(fakes.repository.list).toHaveBeenCalledWith(filters);
    expect(result).toMatchObject({ total: 1, page: 1, limit: 20 });
    expect(result.items[0]).toMatchObject({ id: POSITION_ID, name: 'CAJERO' });
  });
});

describe('división en la lectura (US-034, D12)', () => {
  it('el listado nombra las divisiones con una sola consulta, sin ids repetidos', async () => {
    const fakes = makeFakes();
    const other = (name: string, id: string) =>
      Position.create(
        {
          name,
          sctrRiskLevel: 'BAJO',
          requiresSctr: false,
          minSalary: null,
          maxSalary: null,
          sunatOccupationCode: null,
          divisionId: DIVISION_ID,
        },
        id,
        CREATED_AT,
      );
    fakes.repository.list.mockResolvedValue({
      items: [
        other('CAJERO', POSITION_ID),
        other('ANFITRION', 'f1a2b3c4-d5e6-4f7a-8b9c-2d3e4f5a6b7c'),
        makePosition({ name: 'SIN DIVISION' }),
      ],
      total: 3,
      page: 1,
      limit: 20,
    });

    const result = await new ListPositionsUseCase(
      fakes.asRepository,
      fakes.asDivisionReader,
    ).execute({ page: 1, limit: 20, divisionId: DIVISION_ID });

    expect(fakes.divisionReader.findRefs).toHaveBeenCalledTimes(1);
    expect(fakes.divisionReader.findRefs).toHaveBeenCalledWith([DIVISION_ID]);
    expect(result.items.map((item) => item.division)).toEqual([
      { id: DIVISION_ID, name: 'Estacionamientos' },
      { id: DIVISION_ID, name: 'Estacionamientos' },
      null,
    ]);
  });

  it('el detalle trae la división con su nombre', async () => {
    const fakes = makeFakes({
      current: makePosition({ divisionId: DIVISION_ID }),
    });

    const result = await new GetPositionUseCase(
      fakes.asRepository,
      fakes.asDivisionReader,
    ).execute(POSITION_ID);

    expect(result.division).toEqual({
      id: DIVISION_ID,
      name: 'Estacionamientos',
    });
  });
});
