import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import Redis from 'ioredis';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { REDIS_CLIENT } from '../redis/redis.module';

@Injectable()
export class RbacGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredPermissions || requiredPermissions.length === 0) return true;

    const { user } = context.switchToHttp().getRequest();
    if (!user?.roleId) throw new ForbiddenException('دسترسی غیرمجاز');

    if (user.role === 'ADMIN') return true;

    const cacheKey = `rbac:role:${user.roleId}:perms`;
    const cached = await this.redis.get(cacheKey);
    let userPermissions: string[];

    if (cached) {
      userPermissions = JSON.parse(cached);
    } else {
      const rows = await this.prisma.rolePermission.findMany({
        where: { roleId: user.roleId },
        include: { permission: { select: { code: true } } },
      });
      userPermissions = rows.map((r) => r.permission.code);
      await this.redis.set(cacheKey, JSON.stringify(userPermissions), 'EX', 300);
    }

    const hasAll = requiredPermissions.every((perm) => userPermissions.includes(perm));
    if (!hasAll) {
      throw new ForbiddenException('شما مجوز لازم برای انجام این عملیات را ندارید');
    }
    return true;
  }
}
