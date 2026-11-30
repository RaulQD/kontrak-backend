import { describe, expect, it, vi } from 'vitest';
import {
  DepartmentNotFoundError,
  ProvinceNotFound,
} from '../../domain/error/ubige-error';
import type { UbigeoItem } from '../../domain/ubigeo';
import type { IUbigeoRepository } from '../ports/ubigeo-catalog.port';
import { ListDepartmentsUseCase } from './list-departments.use-case';
import { ListDistrictsUseCase } from './list-districts.use-case';
import { ListProvincesUseCase } from './list-provinces.use-case';

const makeRepository = (items: UbigeoItem[]) => {
  const repository = {
    listDepartment: vi.fn().mockResolvedValue(items),
    listProvince: vi.fn().mockResolvedValue(items),
    listDistrict: vi.fn().mockResolvedValue(items),
  };
  return { repository, asPort: repository as unknown as IUbigeoRepository };
};

describe('ListDepartmentsUseCase', () => {
  it('devuelve los departamentos ordenados en español', async () => {
    const { asPort } = makeRepository([
      { id: '25', name: 'UCAYALI' },
      { id: '02', name: 'ÁNCASH' },
      { id: '01', name: 'AMAZONAS' },
    ]);
    const result = await new ListDepartmentsUseCase(asPort).execute();
    expect(result.map((d) => d.id)).toEqual(['01', '02', '25']);
  });
});

describe('ListProvincesUseCase', () => {
  it('pide las provincias del departamento y las ordena', async () => {
    const { repository, asPort } = makeRepository([
      { id: '1505', name: 'CAÑETE' },
      { id: '1504', name: 'CANTA' },
    ]);
    const result = await new ListProvincesUseCase(asPort).execute('15');
    expect(repository.listProvince).toHaveBeenCalledWith('15');
    expect(result.map((p) => p.name)).toEqual(['CANTA', 'CAÑETE']);
  });

  it('sin provincias, el departamento no existe: 404', async () => {
    const { asPort } = makeRepository([]);
    const promise = new ListProvincesUseCase(asPort).execute('99');
    await expect(promise).rejects.toThrow(DepartmentNotFoundError);
    await expect(promise).rejects.toMatchObject({
      statusCode: 404,
      message: 'No existe el departamento 99',
    });
  });
});

describe('ListDistrictsUseCase', () => {
  it('pide los distritos de la provincia y los ordena', async () => {
    const { repository, asPort } = makeRepository([
      { id: '150122', name: 'MIRAFLORES' },
      { id: '150101', name: 'LIMA' },
    ]);
    const result = await new ListDistrictsUseCase(asPort).execute('1501');
    expect(repository.listDistrict).toHaveBeenCalledWith('1501');
    expect(result.map((d) => d.id)).toEqual(['150101', '150122']);
  });

  it('sin distritos, la provincia no existe: 404', async () => {
    const { asPort } = makeRepository([]);
    await expect(
      new ListDistrictsUseCase(asPort).execute('1599'),
    ).rejects.toThrow(ProvinceNotFound);
  });
});
