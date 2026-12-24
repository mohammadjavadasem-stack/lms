import { Controller, Get, Post, Delete, Param, Body, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RbacGuard } from '../../common/guards/rbac.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, RequestUser } from '../../common/decorators/current-user.decorator';
import { FilesService } from './files.service';

@Controller()
@UseGuards(JwtAuthGuard, RbacGuard)
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Post('teacher/files/multipart/init')
  @RequirePermissions('file:upload')
  initMultipart(@CurrentUser() user: RequestUser, @Body() body: any) {
    return this.filesService.initMultipartUpload(user, body);
  }

  @Post('teacher/files/multipart/sign-part')
  @RequirePermissions('file:upload')
  signPart(
    @CurrentUser() user: RequestUser,
    @Body() body: { storageKey: string; uploadId: string; partNumber: number },
  ) {
    return this.filesService.signUploadPart(user, body.storageKey, body.uploadId, body.partNumber);
  }

  @Post('teacher/files/multipart/complete')
  @RequirePermissions('file:upload')
  completeMultipart(@CurrentUser() user: RequestUser, @Body() body: any) {
    return this.filesService.completeMultipartUpload(user, body);
  }

  @Post('teacher/files/multipart/abort')
  @RequirePermissions('file:upload')
  abortMultipart(
    @CurrentUser() user: RequestUser,
    @Body() body: { storageKey: string; uploadId: string },
  ) {
    return this.filesService.abortMultipartUpload(user, body.storageKey, body.uploadId);
  }

  @Delete('teacher/files/:fileId')
  @RequirePermissions('file:upload')
  deleteFile(@CurrentUser() user: RequestUser, @Param('fileId') fileId: string) {
    return this.filesService.deleteTeacherFile(user, fileId);
  }

  @Get('student/files/:fileId/download')
  @RequirePermissions('file:download')
  downloadFile(@CurrentUser() user: RequestUser, @Param('fileId') fileId: string) {
    return this.filesService.getStudentDownloadUrl(user, fileId);
  }

  @Get('admin/files')
  @RequirePermissions('file:read_all')
  listAdminFiles(@Query() query: any) {
    return this.filesService.listAllForAdmin(query);
  }
}
