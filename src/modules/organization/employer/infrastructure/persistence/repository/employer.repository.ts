import type { PrismaClient } from '../../../../../../generated/prisma/client';
import { writeAudit } from '../../../../../../platform/audit/audit-writer';
import { AuditEntry } from '../../../../../../shared/audit/audit-entry';
import { IEmployerRepository } from '../../../application/port/employer.repository.port';
import { Employer } from '../../../domain/entities/employer.entity';
import { EmployerMapper } from '../mapper/employer.mapper';

/** La única fila de la tabla (CHECK employer_single_row). */
const EMPLOYER_ID = 1;

export class PrismaEmployerRepository implements IEmployerRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async find(): Promise<Employer | null> {
    const row = await this.prisma.employer.findUnique({
      where: { id: EMPLOYER_ID },
    });
    return row ? EmployerMapper.toEntity(row) : null;
  }

  async update(employer: Employer, audit: AuditEntry): Promise<Employer> {
    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.employer.update({
        where: { id: EMPLOYER_ID },
        data: EmployerMapper.toPersistence(employer),
      });
      await writeAudit(tx, audit);
      return updated;
    });
    return EmployerMapper.toEntity(row);
  }
}
