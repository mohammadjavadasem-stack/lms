import { Controller, Get, Param, Query, Res, BadRequestException } from '@nestjs/common';
import { Response } from 'express';
import { SettingsService } from './settings.service';

@Controller('public')
export class PublicLandingController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get('landing')
  getLanding() {
    return this.settingsService.getPublicLandingData();
  }

  @Get('asset')
  async getPublicAsset(@Query('key') key: string, @Res() res: Response) {
    if (!key || key.includes('..') || !/^public\/teachers\/[a-zA-Z0-9._-]+$/.test(key)) {
      throw new BadRequestException('مسیر فایل نامعتبر است');
    }
    const { buffer, contentType } = await this.settingsService.getPublicAssetBuffer(key);
    res.setHeader('Content-Type', contentType || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buffer);
  }

  @Get('recordings/:id/stream.m3u8')
  async getPublicMaster(@Param('id') id: string, @Res() res: Response) {
    const manifest = await this.settingsService.getPublicRecordingMaster(id);
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Cache-Control', 'no-store');
    res.send(manifest);
  }

  @Get('recordings/:id/variant/:variant.m3u8')
  async getPublicVariant(
    @Param('id') id: string,
    @Param('variant') variant: string,
    @Res() res: Response,
  ) {
    const playlist = await this.settingsService.getPublicRecordingVariant(id, variant);
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Cache-Control', 'no-store');
    res.send(playlist);
  }

  @Get('recordings/:id/aes-key')
  async getPublicAesKey(@Param('id') id: string, @Res() res: Response) {
    const key = await this.settingsService.getPublicRecordingAesKey(id);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    res.send(key);
  }
}
