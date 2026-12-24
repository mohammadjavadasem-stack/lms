import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RbacGuard } from '../../common/guards/rbac.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, RequestUser } from '../../common/decorators/current-user.decorator';
import { SessionsService } from './sessions.service';

@Controller()
@UseGuards(JwtAuthGuard, RbacGuard)
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) {}

  @Post('teacher/classes/:id/sessions')
  @RequirePermissions('session:create')
  create(
    @CurrentUser() user: RequestUser,
    @Param('id') classId: string,
    @Body() body: any,
  ) {
    return this.sessionsService.createSession(user.userId, classId, body);
  }

  @Post('teacher/sessions/:sessionId/start')
  @RequirePermissions('session:manage')
  start(@CurrentUser() user: RequestUser, @Param('sessionId') sessionId: string) {
    return this.sessionsService.startSession(user.userId, sessionId);
  }

  @Post('teacher/sessions/:sessionId/end')
  @RequirePermissions('session:manage')
  end(@CurrentUser() user: RequestUser, @Param('sessionId') sessionId: string) {
    return this.sessionsService.endSession(user.userId, sessionId);
  }

  @Get('sessions/:sessionId')
  getMeta(@CurrentUser() user: RequestUser, @Param('sessionId') sessionId: string) {
    return this.sessionsService.getSessionMeta(sessionId, user);
  }
}
