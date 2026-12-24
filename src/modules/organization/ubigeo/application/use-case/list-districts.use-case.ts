import { ProvinceNotFound } from '../../domain/error/ubige-error';
import { sortByName, UbigeoItem } from '../../domain/ubigeo';
import { IUbigeoRepository } from '../ports/ubigeo-catalog.port';

export class ListDistrictsUseCase {
  constructor(private readonly ubigeoRepository: IUbigeoRepository) {}

  async execute(provinceId: string): Promise<UbigeoItem[]> {
    const district = await this.ubigeoRepository.listDistrict(provinceId);
    if (district.length === 0) {
      throw new ProvinceNotFound(provinceId);
    }
    return sortByName(district);
  }
}
