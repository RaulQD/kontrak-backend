import { describe, expect, it } from 'vitest';
import { DivisionNotFoundError } from '../../domain/errors/division.error';
import {
  CREATED_AT,
  DIVISION_ID,
  MANAGER_ID,
  OTHER_ID,
  makeDivision,
  makeFakes,
} from '../../../../../../tests/helpers/division-fakes';
import { GetDivisionUseCase } from './get-division.use-case';
import { ListDivisionsUseCase } from './list-divisions.use-case';

const THIRD_ID = 'f1a2b3c4-d5e6-4f7a-8b9c-2d3e4f5a6b7c';

describe('ListDivisionsUseCase', () => {
  it('nombra a los jefes de la página con una sola consulta, sin ids repetidos', async () => {
    const fakes = makeFakes();
    fakes.repository.list.mockResolvedValue({
      items: [
        makeDivision({ code: 'ADM', managerEmployeeId: MANAGER_ID }),
        makeDivision(
          { code: 'VALET', managerEmployeeId: MANAGER_ID },
          OTHER_ID,
        ),
        makeDivision({ code: 'OPS', managerEmployeeId: null }, THIRD_ID),
      ],
      total: 3,
      page: 1,
      limit: 20,
    });
    const filters = { page: 1, limit: 20, search: 'va' };

    const result = await new ListDivisionsUseCase(
      fakes.asRepository,
      fakes.asEmployeeReader,
    ).execute(filters);

    expect(fakes.repository.list).toHaveBeenCalledWith(filters);
    expect(fakes.employeeReader.findEmployees).toHaveBeenCalledTimes(1);
    expect(fakes.employeeReader.findEmployees).toHaveBeenCalledWith([
      MANAGER_ID,
    ]);
    expect(result).toMatchObject({ total: 3, page: 1, limit: 20 });
    expect(result.items.map((item) => item.manager)).toEqual([
      { id: MANAGER_ID, fullName: 'CARLOS RAMIREZ TORRES' },
      { id: MANAGER_ID, fullName: 'CARLOS RAMIREZ TORRES' },
      null,
    ]);
  });

  it('si ninguna división tiene jefe, no consulta employees', async () => {
    const fakes = makeFakes();
    fakes.repository.list.mockResolvedValue({
      items: [makeDivision()],
      total: 1,
      page: 1,
      limit: 20,
    });

    await new ListDivisionsUseCase(
      fakes.asRepository,
      fakes.asEmployeeReader,
    ).execute({ page: 1, limit: 20 });

    expect(fakes.employeeReader.findEmployees).not.toHaveBeenCalled();
  });
});

describe('GetDivisionUseCase', () => {
  it('devuelve la división con su jefe', async () => {
    const fakes = makeFakes({
      current: makeDivision({ managerEmployeeId: MANAGER_ID }),
    });

    const result = await new GetDivisionUseCase(
      fakes.asRepository,
      fakes.asEmployeeReader,
    ).execute(DIVISION_ID);

    expect(result).toEqual({
      id: DIVISION_ID,
      code: 'VALET',
      name: 'Valet',
      manager: { id: MANAGER_ID, fullName: 'CARLOS RAMIREZ TORRES' },
      createdAt: CREATED_AT.toISOString(),
      updatedAt: CREATED_AT.toISOString(),
    });
  });

  it('404 si no existe o está anulada', async () => {
    const fakes = makeFakes({ current: null });
    await expect(
      new GetDivisionUseCase(
        fakes.asRepository,
        fakes.asEmployeeReader,
      ).execute(DIVISION_ID),
    ).rejects.toThrow(DivisionNotFoundError);
  });
});
