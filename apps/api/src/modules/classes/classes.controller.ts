import { Controller, Get, Post, Patch, Param, Body, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RbacGuard } from '../../common/guards/rbac.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, RequestUser } from '../../common/decorators/current-user.decorator';
import { ClassesService } from './classes.service';

@Controller()
@UseGuards(JwtAuthGuard, RbacGuard)
export class ClassesController {
  constructor(private readonly classesService: ClassesService) {}

  @Get('admin/classes')
  @RequirePermissions('class:read_all')
  listAdminClasses(@Query() query: any) {
    return this.classesService.listAllForAdmin(query);
  }

  @Get('teacher/classes')
  @RequirePermissions('class:read_own')
  listTeacherClasses(@CurrentUser() user: RequestUser) {
    return this.classesService.listTeacherClasses(user.userId);
  }

  @Post('teacher/classes')
  @RequirePermissions('class:create')
  createTeacherClass(@CurrentUser() user: RequestUser, @Body() body: any) {
    return this.classesService.createTeacherClass(user.userId, body);
  }

  @Patch('teacher/classes/:id')
  @RequirePermissions('class:update_own')
  updateTeacherClass(
    @CurrentUser() user: RequestUser,
    @Param('id') classId: string,
    @Body() body: any,
  ) {
    return this.classesService.updateTeacherClass(user.userId, classId, body);
  }

  @Get('teacher/classes/:id/students')
  @RequirePermissions('class:read_own')
  getTeacherClassStudents(@CurrentUser() user: RequestUser, @Param('id') classId: string) {
    return this.classesService.getClassStudentsForTeacher(user.userId, classId);
  }

  @Get('student/catalog')
  @RequirePermissions('class:browse')
  browseStudentCatalog(@CurrentUser() user: RequestUser, @Query() query: any) {
    return this.classesService.browseCatalogForStudent(user.userId, query);
  }
}
