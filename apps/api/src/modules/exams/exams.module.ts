import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { ExamsController } from './exams.controller';
import { ExamsService } from './exams.service';

@Module({
  imports: [FilesModule],
  controllers: [ExamsController],
  providers: [ExamsService],
})
export class ExamsModule {}
