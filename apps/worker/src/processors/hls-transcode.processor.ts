import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { spawn } from 'child_process';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { S3StorageService } from '../services/s3-storage.service';
import { PrismaService } from '../services/prisma.service';

@Processor('video-transcode', { concurrency: 2 })
export class HlsTranscodeProcessor extends WorkerHost {
  private readonly logger = new Logger(HlsTranscodeProcessor.name);

  constructor(
    @Inject(S3StorageService) private readonly s3: S3StorageService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {
    super();
  }

  async process(job: Job<{ recordingId: string; classId: string; rawKey: string }>) {
    const { recordingId, classId, rawKey } = job.data;
    const workDir = path.join(os.tmpdir(), 'lms-transcode', recordingId);
    const hlsDir = path.join(workDir, 'hls');
    fs.mkdirSync(path.join(hlsDir, 'v0'), { recursive: true });
    fs.mkdirSync(path.join(hlsDir, 'v1'), { recursive: true });

    await this.prisma.recording.update({
      where: { id: recordingId },
      data: { status: 'PROCESSING' },
    });

    try {
      const ext = path.extname(rawKey) || '.mkv';
      const rawLocalPath = path.join(workDir, `input${ext}`);
      await this.s3.downloadToFile('raw-recordings', rawKey, rawLocalPath);

      const probe = await this.probeMedia(rawLocalPath);
      if (!probe.hasVideo) {
        throw new Error('فایل ویدیویی فاقد جریان تصویر معتبر است');
      }

      const aesKey = crypto.randomBytes(16);
      const keyFilePath = path.join(workDir, 'enc.key');
      fs.writeFileSync(keyFilePath, aesKey);

      const apiBase = process.env.API_PUBLIC_URL || 'http://localhost:4000';
      const keyUri = `${apiBase}/api/v1/student/recordings/${recordingId}/aes-key`;
      const keyInfoPath = path.join(workDir, 'enc.keyinfo');
      const ivHex = crypto.randomBytes(16).toString('hex');
      fs.writeFileSync(keyInfoPath, `${keyUri}\n${keyFilePath}\n${ivHex}\n`, 'utf-8');

      const hlsDirPosix = hlsDir.replace(/\\/g, '/');
      const ffmpegArgs: string[] = [
        '-i', rawLocalPath,
        '-filter_complex',
        '[0:v]split=2[v1][v2];[v1]scale=w=1280:h=720:force_original_aspect_ratio=decrease:force_divisible_by=2[v1out];[v2]scale=w=854:h=480:force_original_aspect_ratio=decrease:force_divisible_by=2[v2out]',
        '-map', '[v1out]', '-c:v:0', 'libx264', '-pix_fmt', 'yuv420p', '-b:v:0', '2200k', '-preset', 'veryfast', '-g', '48',
        '-map', '[v2out]', '-c:v:1', 'libx264', '-pix_fmt', 'yuv420p', '-b:v:1', '1000k', '-preset', 'veryfast', '-g', '48',
      ];

      if (probe.hasAudio) {
        ffmpegArgs.push(
          '-map', 'a:0', '-c:a:0', 'aac', '-b:a:0', '128k',
          '-map', 'a:0', '-c:a:1', 'aac', '-b:a:1', '96k',
          '-var_stream_map', 'v:0,a:0 v:1,a:1',
        );
      } else {
        ffmpegArgs.push('-var_stream_map', 'v:0 v:1');
      }

      ffmpegArgs.push(
        '-f', 'hls',
        '-hls_time', '6',
        '-hls_playlist_type', 'vod',
        '-hls_key_info_file', keyInfoPath,
        '-master_pl_name', 'master.m3u8',
        '-hls_segment_filename', `${hlsDirPosix}/v%v/seg_%04d.ts`,
        `${hlsDirPosix}/v%v/prog.m3u8`,
      );

      await this.runFfmpeg(ffmpegArgs);

      const hlsPrefix = `hls/${classId}/${recordingId}`;
      const totalBytes = await this.s3.uploadDirectory('hls-videos', hlsPrefix, hlsDir);
      const encryptedKey = this.encryptWithMasterKey(aesKey);

      const existing = await this.prisma.recording.findUnique({
        where: { id: recordingId },
        select: { durationSeconds: true },
      });

      await this.prisma.recording.update({
        where: { id: recordingId },
        data: {
          hlsManifestKey: `${hlsPrefix}/master.m3u8`,
          encryptionKeyEnc: encryptedKey,
          fileSizeBytes: BigInt(totalBytes),
          ...(probe.durationSeconds > 0 && (!existing?.durationSeconds || existing.durationSeconds === 0)
            ? { durationSeconds: probe.durationSeconds }
            : {}),
          status: 'READY',
          isPublished: true,
        },
      });

      this.logger.log(`HLS transcoding complete for recording ${recordingId}`);
    } catch (err: any) {
      this.logger.error(`Transcoding failed for ${recordingId}: ${err.message}`);
      await this.prisma.recording.update({
        where: { id: recordingId },
        data: { status: 'FAILED', errorMessage: err.message },
      });
      throw err;
    } finally {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  }

  private probeMedia(filePath: string): Promise<{ hasVideo: boolean; hasAudio: boolean; durationSeconds: number }> {
    return new Promise((resolve) => {
      const proc = spawn('ffprobe', [
        '-v', 'quiet',
        '-print_format', 'json',
        '-show_streams',
        '-show_format',
        filePath,
      ]);
      let stdout = '';
      proc.stdout.on('data', (d) => (stdout += d.toString()));
      proc.on('close', () => {
        try {
          const parsed = JSON.parse(stdout || '{}');
          const streams: any[] = parsed.streams || [];
          const hasVideo = streams.some((s) => s.codec_type === 'video');
          const hasAudio = streams.some((s) => s.codec_type === 'audio');
          const duration = Math.round(Number(parsed.format?.duration || 0));
          resolve({ hasVideo, hasAudio, durationSeconds: Number.isFinite(duration) ? duration : 0 });
        } catch {
          resolve({ hasVideo: true, hasAudio: false, durationSeconds: 0 });
        }
      });
      proc.on('error', () => {
        resolve({ hasVideo: true, hasAudio: false, durationSeconds: 0 });
      });
    });
  }

  private runFfmpeg(args: string[]): Promise<void> {
    return new Promise((resolve, reject) => {
      const proc = spawn('ffmpeg', args);
      let stderr = '';
      proc.stderr.on('data', (d) => (stderr += d.toString()));
      proc.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-500)}`));
      });
    });
  }

  private encryptWithMasterKey(plainKey: Buffer): string {
    const masterKey = Buffer.from(process.env.RECORDING_MASTER_KEY_HEX || '', 'hex');
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', masterKey, iv);
    const enc = Buffer.concat([cipher.update(plainKey), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
  }
}
