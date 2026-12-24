import { Injectable, ForbiddenException, ConflictException, Inject } from '@nestjs/common';
import Redis from 'ioredis';
import { PrismaService } from '../../prisma/prisma.service';
import { REDIS_CLIENT } from '../../common/redis/redis.module';

@Injectable()
export class RbacService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async getRolesAndPermissions() {
    const [roles, permissions] = await Promise.all([
      this.prisma.role.findMany({
        orderBy: { createdAt: 'asc' },
        include: {
          permissions: { select: { permissionId: true } },
          _count: { select: { users: true } },
        },
      }),
      this.prisma.permission.findMany({
        orderBy: [{ module: 'asc' }, { code: 'asc' }],
      }),
    ]);

    return {
      roles: roles.map((r) => ({
        id: r.id,
        name: r.name,
        displayName: r.displayName,
        description: r.description,
        isSystem: r.isSystem,
        usersCount: r._count.users,
        permissionIds: r.permissions.map((p) => p.permissionId),
      })),
      permissions,
    };
  }

  async createRole(dto: {
    name: string;
    displayName: string;
    description?: string;
    permissionIds?: string[];
  }) {
    const slug = dto.name.trim().toUpperCase();
    const exists = await this.prisma.role.findUnique({ where: { name: slug } });
    if (exists) throw new ConflictException('نقشی با این شناسه قبلاً ثبت شده است');

    return this.prisma.role.create({
      data: {
        name: slug,
        displayName: dto.displayName.trim(),
        description: dto.description,
        isSystem: false,
        permissions: dto.permissionIds?.length
          ? { createMany: { data: dto.permissionIds.map((permissionId) => ({ permissionId })) } }
          : undefined,
      },
    });
  }

  async updateRolePermissions(roleId: string, permissionIds: string[]) {
    const role = await this.prisma.role.findUniqueOrThrow({ where: { id: roleId } });
    if (role.name === 'ADMIN') {
      throw new ForbiddenException('دسترسی‌های نقش مدیر کل قابل محدودسازی نیست');
    }

    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId } }),
      this.prisma.rolePermission.createMany({
        data: permissionIds.map((permissionId) => ({ roleId, permissionId })),
        skipDuplicates: true,
      }),
    ]);

    await this.redis.del(`rbac:role:${roleId}:perms`);
    return { updated: true, roleId, permissionsCount: permissionIds.length };
  }
}
