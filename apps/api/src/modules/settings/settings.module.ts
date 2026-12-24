import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { RecordingsModule } from '../recordings/recordings.module';
import { SettingsController } from './settings.controller';
import { PublicLandingController } from './public-landing.controller';
import { SettingsService } from './settings.service';

@Module({
  imports: [FilesModule, RecordingsModule],
  controllers: [SettingsController, PublicLandingController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
