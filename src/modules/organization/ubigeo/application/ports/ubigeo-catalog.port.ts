import { UbigeoItem } from '../../domain/ubigeo';

export interface IUbigeoRepository {
  listDepartment(): Promise<UbigeoItem[]>;
  listProvince(departmentId: string): Promise<UbigeoItem[]>;
  listDistrict(provinceId: string): Promise<UbigeoItem[]>;
}
