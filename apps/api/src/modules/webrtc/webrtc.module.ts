import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AuthModule } from '../auth/auth.module';
import { FilesModule } from '../files/files.module';
import { IceCredentialsService } from './ice-credentials.service';
import { MediasoupService } from './mediasoup.service';
import { RecorderService } from './recorder.service';
import { WebRtcGateway } from './webrtc.gateway';
import { WebRtcController } from './webrtc.controller';

@Module({
  imports: [
    AuthModule,
    FilesModule,
    BullModule.registerQueue({ name: 'video-transcode' }),
  ],
  controllers: [WebRtcController],
  providers: [IceCredentialsService, MediasoupService, RecorderService, WebRtcGateway],
  exports: [MediasoupService, RecorderService],
})
export class WebRtcModule {}
