import {
  DepartmentNotFoundError,
  ProvinceNotFound,
} from '../../domain/error/ubige-error';
import { sortByName, UbigeoItem } from '../../domain/ubigeo';
import { IUbigeoRepository } from '../ports/ubigeo-catalog.port';

export class ListProvincesUseCase {
  constructor(private readonly ubigeoRepository: IUbigeoRepository) {}

  async execute(departmentId: string): Promise<UbigeoItem[]> {
    const province = await this.ubigeoRepository.listProvince(departmentId);
    if (province.length === 0) {
      throw new DepartmentNotFoundError(departmentId);
    }
    return sortByName(province);
  }
}
