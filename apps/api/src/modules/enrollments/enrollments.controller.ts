import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RbacGuard } from '../../common/guards/rbac.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, RequestUser } from '../../common/decorators/current-user.decorator';
import { EnrollmentsService } from './enrollments.service';

@Controller()
@UseGuards(JwtAuthGuard, RbacGuard)
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Post('student/enrollments')
  @RequirePermissions('enrollment:create')
  enroll(@CurrentUser() user: RequestUser, @Body() body: { classId: string }) {
    return this.enrollmentsService.enrollAndLockTeacher(user.userId, body.classId);
  }

  @Get('student/my-classes')
  @RequirePermissions('enrollment:read_own')
  myClasses(@CurrentUser() user: RequestUser) {
    return this.enrollmentsService.getStudentMyClasses(user.userId);
  }

  @Post('admin/enrollments/:id/unlock')
  @RequirePermissions('enrollment:unlock')
  adminUnlock(
    @CurrentUser() admin: RequestUser,
    @Param('id') enrollmentId: string,
    @Body() body: { reason: string },
  ) {
    return this.enrollmentsService.adminUnlockAndRemoveEnrollment(
      admin.userId,
      enrollmentId,
      body.reason,
    );
  }
}
