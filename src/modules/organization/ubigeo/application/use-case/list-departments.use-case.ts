import { sortByName, UbigeoItem } from '../../domain/ubigeo';
import { IUbigeoRepository } from '../ports/ubigeo-catalog.port';

export class ListDepartmentsUseCase {
  constructor(private readonly ubigeoRepository: IUbigeoRepository) {}
  async execute(): Promise<UbigeoItem[]> {
    return sortByName(await this.ubigeoRepository.listDepartment());
  }
}
