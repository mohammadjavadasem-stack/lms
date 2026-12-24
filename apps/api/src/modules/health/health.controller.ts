import { Controller, Get, Inject } from '@nestjs/common';
import Redis from 'ioredis';
import { PrismaService } from '../../prisma/prisma.service';
import { REDIS_CLIENT } from '../../common/redis/redis.module';
import { MediasoupService } from '../webrtc/mediasoup.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly mediasoup: MediasoupService,
  ) {}

  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    const redisPong = await this.redis.ping();
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      database: 'up',
      redis: redisPong === 'PONG' ? 'up' : 'degraded',
      mediasoup: this.mediasoup.getMetrics(),
    };
  }
}
