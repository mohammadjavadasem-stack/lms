import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser, RequestUser } from '../../common/decorators/current-user.decorator';
import { IceCredentialsService } from './ice-credentials.service';

@Controller('webrtc')
@UseGuards(JwtAuthGuard)
export class WebRtcController {
  constructor(private readonly iceService: IceCredentialsService) {}

  @Get('ice-servers')
  getIceServers(@CurrentUser() user: RequestUser) {
    return this.iceService.generateTurnCredentials(user.userId);
  }
}
