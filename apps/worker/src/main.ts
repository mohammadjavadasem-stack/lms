import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { WorkerModule } from './worker.module';

async function bootstrap() {
  const logger = new Logger('LMS-Worker');
  await NestFactory.createApplicationContext(WorkerModule);
  logger.log('LMS Media Transcoding & Notification Worker is running...');
}

bootstrap();
