import { Controller, Get, Post, Patch, Delete, Param, Body, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RbacGuard } from '../../common/guards/rbac.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, RequestUser } from '../../common/decorators/current-user.decorator';
import { RecordingsService } from './recordings.service';

@Controller()
@UseGuards(JwtAuthGuard, RbacGuard)
export class RecordingsController {
  constructor(private readonly recordingsService: RecordingsService) {}

  @Get('admin/recordings')
  @RequirePermissions('recording:read_all')
  listAdmin(@Query() query: any) {
    return this.recordingsService.listAllForAdmin(query);
  }

  @Get('teacher/recordings')
  @RequirePermissions('recording:read_own')
  listTeacher(@CurrentUser() user: RequestUser, @Query() query: any) {
    return this.recordingsService.listTeacherRecordings(user, query);
  }

  @Post('teacher/recordings/upload/init')
  @RequirePermissions('file:upload')
  initVideoUpload(@CurrentUser() user: RequestUser, @Body() body: any) {
    return this.recordingsService.initVideoUpload(user, body);
  }

  @Post('teacher/recordings/upload/sign-part')
  @RequirePermissions('file:upload')
  signVideoUploadPart(
    @CurrentUser() user: RequestUser,
    @Body() body: { storageKey: string; uploadId: string; partNumber: number },
  ) {
    return this.recordingsService.signVideoUploadPart(
      user,
      body.storageKey,
      body.uploadId,
      body.partNumber,
    );
  }

  @Post('teacher/recordings/upload/complete')
  @RequirePermissions('file:upload')
  completeVideoUpload(@CurrentUser() user: RequestUser, @Body() body: any) {
    return this.recordingsService.completeVideoUpload(user, body);
  }

  @Post('teacher/recordings/upload/abort')
  @RequirePermissions('file:upload')
  abortVideoUpload(
    @CurrentUser() user: RequestUser,
    @Body() body: { storageKey: string; uploadId: string },
  ) {
    return this.recordingsService.abortVideoUpload(user, body.storageKey, body.uploadId);
  }

  @Patch('teacher/recordings/:id')
  @RequirePermissions('recording:update_own')
  updateTeacher(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() body: { title?: string; isPublished?: boolean },
  ) {
    return this.recordingsService.updateTeacherRecording(user, id, body);
  }

  @Delete('teacher/recordings/:id')
  @RequirePermissions('recording:delete_own')
  deleteTeacher(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.recordingsService.deleteTeacherRecording(user, id);
  }

  @Get('student/recordings/:id')
  @RequirePermissions('recording:watch')
  getStudentDetail(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.recordingsService.getRecordingDetailForStudent(id, user);
  }

  @Get('student/recordings/:id/stream.m3u8')
  @RequirePermissions('recording:watch')
  async getMasterPlaylist(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
    @Res() res: Response,
  ) {
    const manifest = await this.recordingsService.getRewrittenMasterPlaylist(id, user);
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Cache-Control', 'no-store');
    res.send(manifest);
  }

  @Get('student/recordings/:id/variant/:variant.m3u8')
  @RequirePermissions('recording:watch')
  async getVariantPlaylist(
    @Param('id') id: string,
    @Param('variant') variant: string,
    @CurrentUser() user: RequestUser,
    @Res() res: Response,
  ) {
    const playlist = await this.recordingsService.getRewrittenVariantPlaylist(id, variant, user);
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Cache-Control', 'no-store');
    res.send(playlist);
  }

  @Get('student/recordings/:id/aes-key')
  @RequirePermissions('recording:watch')
  async getAesKey(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
    @Res() res: Response,
  ) {
    const rawKey = await this.recordingsService.getDecryptedAesKey(id, user);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.send(rawKey);
  }
}
