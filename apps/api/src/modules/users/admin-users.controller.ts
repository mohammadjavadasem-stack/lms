import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RbacGuard } from '../../common/guards/rbac.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { UsersService } from './users.service';

@Controller('admin')
@UseGuards(JwtAuthGuard, RbacGuard)
export class AdminUsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('teachers')
  @RequirePermissions('teacher:read')
  listTeachers(@Query() query: any) {
    return this.usersService.listTeachers(query);
  }

  @Post('teachers')
  @RequirePermissions('teacher:create')
  createTeacher(@Body() body: any) {
    return this.usersService.createTeacher(body);
  }

  @Patch('teachers/:id')
  @RequirePermissions('teacher:update')
  updateTeacher(@Param('id') id: string, @Body() body: any) {
    return this.usersService.updateTeacher(id, body);
  }

  @Delete('teachers/:id')
  @RequirePermissions('teacher:delete')
  deleteTeacher(@Param('id') id: string) {
    return this.usersService.deleteTeacher(id);
  }

  @Get('students')
  @RequirePermissions('student:read')
  listStudents(@Query() query: any) {
    return this.usersService.listStudents(query);
  }

  @Patch('students/:id/status')
  @RequirePermissions('student:update')
  updateStudentStatus(
    @Param('id') id: string,
    @Body() body: { status: 'ACTIVE' | 'SUSPENDED' },
  ) {
    return this.usersService.updateStudentStatus(id, body.status);
  }

  @Delete('students/:id')
  @RequirePermissions('student:delete')
  deleteStudent(@Param('id') id: string) {
    return this.usersService.deleteStudent(id);
  }
}
