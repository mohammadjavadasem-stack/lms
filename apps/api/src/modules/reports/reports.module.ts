import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AdminReportsController } from './admin-reports.controller';
import { AdminReportsService } from './admin-reports.service';

@Module({
  imports: [BullModule.registerQueue({ name: 'video-transcode' })],
  controllers: [AdminReportsController],
  providers: [AdminReportsService],
})
export class ReportsModule {}
