import {
  Controller,
  Get,
  Patch,
  Post,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RbacGuard } from '../../common/guards/rbac.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, RequestUser } from '../../common/decorators/current-user.decorator';
import { SettingsService } from './settings.service';

@Controller('admin/settings')
@UseGuards(JwtAuthGuard, RbacGuard)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @RequirePermissions('settings:read')
  getAll() {
    return this.settingsService.getAll();
  }

  @Patch()
  @RequirePermissions('settings:update')
  update(@CurrentUser() admin: RequestUser, @Body() body: Record<string, any>) {
    return this.settingsService.updateMany(admin.userId, body);
  }

  @Post('teacher-avatar')
  @RequirePermissions('settings:update')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadTeacherAvatar(
    @UploadedFile() file: { originalname: string; mimetype: string; buffer: Buffer },
    @Body('teacherId') teacherId: string,
  ) {
    if (!file) throw new BadRequestException('فایل تصویر ارسال نشده است');
    if (!teacherId) throw new BadRequestException('شناسه استاد الزامی است');
    return this.settingsService.uploadTeacherAvatar(teacherId, file);
  }
}
