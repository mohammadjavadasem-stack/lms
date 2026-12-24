import { Controller, Get, Post, Patch, Param, Body, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RbacGuard } from '../../common/guards/rbac.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, RequestUser } from '../../common/decorators/current-user.decorator';
import { NotificationsService } from './notifications.service';

@Controller()
@UseGuards(JwtAuthGuard, RbacGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post('teacher/classes/:id/notify')
  @RequirePermissions('notification:send')
  notifyClass(
    @CurrentUser() user: RequestUser,
    @Param('id') classId: string,
    @Body() body: { title: string; body: string; channels?: Array<'IN_APP' | 'SMS' | 'EMAIL'> },
  ) {
    return this.notificationsService.notifyClassStudents(user.userId, classId, body);
  }

  @Get('student/notifications')
  @RequirePermissions('notification:read_own')
  listStudentNotifications(
    @CurrentUser() user: RequestUser,
    @Query('unreadOnly') unreadOnly?: string,
  ) {
    return this.notificationsService.listForUser(user.userId, unreadOnly === 'true');
  }

  @Patch('student/notifications/:id/read')
  @RequirePermissions('notification:read_own')
  markRead(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.notificationsService.markAsRead(user.userId, id);
  }
}
