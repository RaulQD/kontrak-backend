import { startsWith } from 'zod';
import { PrismaClient } from '../../../../../../generated/prisma/client';
import { IUbigeoRepository } from '../../../application/ports/ubigeo-catalog.port';
import { UbigeoItem } from '../../../domain/ubigeo';
import { start } from 'node:repl';
import id from 'zod/v4/locales/id.cjs';

export class PrismaUbigeoRepository implements IUbigeoRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listDepartment(): Promise<UbigeoItem[]> {
    const rows = await this.prisma.ubigeo.findMany({
      distinct: ['department'],
      select: { id: true, department: true },
    });
    return rows.map((row) => ({
      id: row.id.slice(0, 2),
      name: row.department,
    }));
  }
  async listProvince(departmentId: string): Promise<UbigeoItem[]> {
    const rows = await this.prisma.ubigeo.findMany({
      where: { id: { startsWith: departmentId } },
      distinct: ['province'],
      select: { id: true, province: true },
    });
    return rows.map((row) => ({
      id: row.id.slice(0, 4),
      name: row.province,
    }));
  }
  async listDistrict(provinceId: string): Promise<UbigeoItem[]> {
    const rows = await this.prisma.ubigeo.findMany({
      where: { id: { startsWith: provinceId } },
      select: { id: true, district: true },
    });
    return rows.map((row) => ({ id: row.id, name: row.district }));
  }
  async exists(id: string): Promise<boolean> {
    const row = await this.prisma.ubigeo.findUnique({
      where: { id },
      select: { id: true },
    });
    return row !== null;
  }
}
