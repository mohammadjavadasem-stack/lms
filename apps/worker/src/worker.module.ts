import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { PrismaService } from './services/prisma.service';
import { S3StorageService } from './services/s3-storage.service';
import { HlsTranscodeProcessor } from './processors/hls-transcode.processor';
import { NotificationProcessor } from './processors/notification.processor';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('REDIS_HOST', '127.0.0.1'),
          port: Number(config.get<string>('REDIS_PORT', '6379')),
          password: config.get<string>('REDIS_PASSWORD') || undefined,
          maxRetriesPerRequest: null,
          enableReadyCheck: false,
          keepAlive: 15000,
          retryStrategy: (times: number) => Math.min(times * 250, 3000),
        },
      }),
    }),
    BullModule.registerQueue({ name: 'video-transcode' }, { name: 'notifications' }),
  ],
  providers: [
    PrismaService,
    S3StorageService,
    HlsTranscodeProcessor,
    NotificationProcessor,
  ],
})
export class WorkerModule {}
