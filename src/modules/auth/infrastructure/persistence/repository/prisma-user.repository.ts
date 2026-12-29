import { PrismaClient } from '../../../../../generated/prisma/client';
import { writeAudit } from '../../../../../platform/audit/audit-writer';
import { AuditEntry } from '../../../../../shared/audit/audit-entry';
import { IUserRepository } from '../../../application/ports/user.repository.port';
import { User } from '../../../domain/entities/user.entity';
import { AccountLinks, UserAccessStatus } from '../../../domain/types';
import { UserMapper } from '../mappers/user.mapper';

export class PrismaUserRepository implements IUserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findAccessStatus(id: string): Promise<UserAccessStatus | null> {
    const result = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { isActive: true, tokensRevokedAt: true },
    });
    return result;
  }
  async markTokensRevoked(id: string, at: Date): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: { tokensRevokedAt: at },
    });
  }
  async findAccountLinks(userId: string): Promise<AccountLinks> {
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        employeeId: true,
        userRoles: { select: { role: { select: { name: true } } } },
      },
    });
    return {
      roles: row?.userRoles.map(({ role }) => role.name) ?? [],
      employeeId: row?.employeeId ?? null,
    };
  }
  async findPermissionsByUserId(userId: string): Promise<string[]> {
    const rows = await this.prisma.permission.findMany({
      where: {
        rolePermissions: {
          some: {
            role: { userRoles: { some: { userId } } },
          },
        },
      },
      select: { code: true },
    });
    return rows.map((row) => row.code);
  }
  async findByEmail(email: string): Promise<User | null> {
    const row = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
    });
    return row ? UserMapper.toDomain(row) : null;
  }
  async findById(id: string): Promise<User | null> {
    const row = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
    });
    return row ? UserMapper.toDomain(row) : null;
  }
  async findEmployeeId(userId: string): Promise<string | null> {
    const row = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { employeeId: true },
    });
    return row?.employeeId ?? null;
  }
  async findByEmployeeId(employeeId: string): Promise<User | null> {
    const row = await this.prisma.user.findFirst({
      where: { employeeId, deletedAt: null },
    });
    return row ? UserMapper.toDomain(row) : null;
  }

  async deactivate(id: string, at: Date, audit: AuditEntry): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // isActive corta el acceso en la próxima petición (VerifyAccessUseCase);
      // tokensRevokedAt deja inservibles los tokens viejos aunque la cuenta
      // se reactive después.
      await tx.user.update({
        where: { id },
        data: { isActive: false, tokensRevokedAt: at },
      });
      // Sin refresh token vivo no hay forma de renovar la sesión.
      await tx.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: at },
      });
      await writeAudit(tx, audit);
    });
  }

  async save(user: User): Promise<void> {
    await this.prisma.user.update({
      where: { id: user.id },
      data: UserMapper.toPersistence(user),
    });
  }
}
