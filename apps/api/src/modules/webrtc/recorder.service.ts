import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { types as mediasoupTypes } from 'mediasoup';
import { MediasoupService } from './mediasoup.service';
import { S3StorageService } from '../files/s3-storage.service';
import { PrismaService } from '../../prisma/prisma.service';

interface TrackInfo {
  port: number;
  payloadType: number;
  codecName: string;
  clockRate: number;
  channels?: number;
}

interface ActiveRecording {
  recordingId: string;
  classId: string;
  outputPath: string;
  sdpPath: string;
  startedAtMs: number;
  ffmpegProcess?: ChildProcess;
  startTimer?: NodeJS.Timeout;
  transports: mediasoupTypes.PlainTransport[];
  consumers: mediasoupTypes.Consumer[];
  videoTrack?: TrackInfo;
  audioTrack?: TrackInfo;
  ffmpegStderr: string;
}

@Injectable()
export class RecorderService {
  private readonly logger = new Logger(RecorderService.name);
  private activeRecordings = new Map<string, ActiveRecording>();
  private nextPort = 20000;

  constructor(
    private readonly mediasoup: MediasoupService,
    private readonly s3: S3StorageService,
    private readonly prisma: PrismaService,
    @InjectQueue('video-transcode') private readonly transcodeQueue: Queue,
  ) {}

  private allocateRtpPort(): number {
    const port = this.nextPort;
    this.nextPort = this.nextPort >= 29000 ? 20000 : this.nextPort + 2;
    return port;
  }

  async attachTeacherProducer(sessionId: string, producer: mediasoupTypes.Producer) {
    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session || !session.autoRecord) return;

    const router = await this.mediasoup.getOrCreateRouter(sessionId);
    let rec = this.activeRecordings.get(sessionId);

    if (!rec) {
      const dbRec = await this.prisma.recording.create({
        data: {
          sessionId,
          classId: session.classId,
          title: `ضبط جلسه: ${session.title}`,
          status: 'RECORDING',
        },
      });

      const tmpDir = path.join(os.tmpdir(), 'lms-recordings');
      fs.mkdirSync(tmpDir, { recursive: true });

      rec = {
        recordingId: dbRec.id,
        classId: session.classId,
        outputPath: path.join(tmpDir, `${dbRec.id}.mkv`),
        sdpPath: path.join(tmpDir, `${dbRec.id}.sdp`),
        startedAtMs: Date.now(),
        transports: [],
        consumers: [],
        ffmpegStderr: '',
      };
      this.activeRecordings.set(sessionId, rec);
    }

    if (rec.ffmpegProcess) {
      this.logger.log(
        `Recording ${rec.recordingId} already capturing; ignoring extra ${producer.kind} producer`,
      );
      return;
    }

    const rtpPort = this.allocateRtpPort();
    const transport = await router.createPlainTransport({
      listenIp: { ip: '127.0.0.1' },
      rtcpMux: true,
      comedia: false,
    });
    await transport.connect({ ip: '127.0.0.1', port: rtpPort });

    const consumer = await transport.consume({
      producerId: producer.id,
      rtpCapabilities: router.rtpCapabilities,
      paused: true,
    });

    const codec = consumer.rtpParameters.codecs[0];
    const codecName = codec?.mimeType?.split('/')[1] || (producer.kind === 'video' ? 'VP8' : 'opus');
    const trackInfo: TrackInfo = {
      port: rtpPort,
      payloadType: codec?.payloadType ?? (producer.kind === 'video' ? 96 : 111),
      codecName,
      clockRate: codec?.clockRate ?? (producer.kind === 'video' ? 90000 : 48000),
      channels: codec?.channels,
    };

    rec.transports.push(transport);
    rec.consumers.push(consumer);
    if (producer.kind === 'video') rec.videoTrack = trackInfo;
    if (producer.kind === 'audio') rec.audioTrack = trackInfo;

    if (rec.videoTrack && rec.audioTrack) {
      if (rec.startTimer) {
        clearTimeout(rec.startTimer);
        rec.startTimer = undefined;
      }
      await this.startFfmpegProcess(rec);
    } else if (!rec.startTimer) {
      // اگر فقط صدا یا فقط تصویر فعال باشد، بعد از ۲.۵ ثانیه با همان ترک شروع به ضبط می‌کنیم
      rec.startTimer = setTimeout(() => {
        rec!.startTimer = undefined;
        if (!rec!.ffmpegProcess && (rec!.videoTrack || rec!.audioTrack)) {
          this.startFfmpegProcess(rec!).catch((err) =>
            this.logger.error(`Delayed FFmpeg start failed: ${err.message}`),
          );
        }
      }, 2500);
    }
  }

  private async startFfmpegProcess(rec: ActiveRecording) {
    if (rec.ffmpegProcess) return;

    const sdpLines = [
      'v=0',
      'o=- 0 0 IN IP4 127.0.0.1',
      's=LMS-Live-Recording',
      'c=IN IP4 127.0.0.1',
      't=0 0',
    ];

    if (rec.audioTrack) {
      const a = rec.audioTrack;
      sdpLines.push(
        `m=audio ${a.port} RTP/AVP ${a.payloadType}`,
        `a=rtpmap:${a.payloadType} ${a.codecName}/${a.clockRate}/${a.channels || 2}`,
      );
    }

    if (rec.videoTrack) {
      const v = rec.videoTrack;
      sdpLines.push(
        `m=video ${v.port} RTP/AVP ${v.payloadType}`,
        `a=rtpmap:${v.payloadType} ${v.codecName}/${v.clockRate}`,
      );
    }

    fs.writeFileSync(rec.sdpPath, sdpLines.join('\n') + '\n', 'utf-8');

    // ضبط بدون رمزگذاری (stream copy) با حداقل CPU/RAM در طول کلاس زنده؛ فشرده‌سازی توسط worker پس از پایان انجام می‌شود
    const ffmpegArgs = [
      '-protocol_whitelist',
      'file,udp,rtp',
      '-fflags',
      '+genpts+discardcorrupt',
      '-probesize',
      '32768',
      '-analyzeduration',
      '1000000',
      '-i',
      rec.sdpPath,
    ];
    if (rec.videoTrack) ffmpegArgs.push('-c:v', 'copy');
    if (rec.audioTrack) ffmpegArgs.push('-c:a', 'copy');
    ffmpegArgs.push('-f', 'matroska', '-y', rec.outputPath);

    const ffmpeg = spawn('ffmpeg', ffmpegArgs);

    ffmpeg.stderr.on('data', (chunk) => {
      rec.ffmpegStderr = (rec.ffmpegStderr + chunk.toString()).slice(-600);
    });

    ffmpeg.on('error', (err) => {
      this.logger.error(`FFmpeg capture error (${rec.recordingId}): ${err.message}`);
    });

    rec.ffmpegProcess = ffmpeg;

    for (const consumer of rec.consumers) {
      await consumer.resume();
      if (consumer.kind === 'video') {
        await consumer.requestKeyFrame().catch(() => undefined);
      }
    }

    this.logger.log(
      `Auto-recording started for recordingId=${rec.recordingId} (video=${Boolean(rec.videoTrack)}, audio=${Boolean(rec.audioTrack)})`,
    );
  }

  async stopAndEnqueueRecording(sessionId: string, onRoomCleanup?: () => void) {
    const rec = this.activeRecordings.get(sessionId);
    if (!rec) {
      onRoomCleanup?.();
      return;
    }
    this.activeRecordings.delete(sessionId);

    if (rec.startTimer) {
      clearTimeout(rec.startTimer);
      rec.startTimer = undefined;
    }

    // آزادسازی فوری خروج معلم؛ توقف FFmpeg، بستن اتاق و آپلود در پس‌زمینه انجام می‌شود
    void this.finalizeRecordingInBackground(rec, onRoomCleanup);
  }

  private async finalizeRecordingInBackground(rec: ActiveRecording, onRoomCleanup?: () => void) {
    try {
      if (!rec.ffmpegProcess && (rec.videoTrack || rec.audioTrack)) {
        await this.startFfmpegProcess(rec).catch(() => undefined);
        await new Promise((r) => setTimeout(r, 1200));
      }

      await new Promise<void>((resolve) => {
        if (!rec.ffmpegProcess || rec.ffmpegProcess.killed) return resolve();
        const fallbackTimer = setTimeout(() => {
          try {
            rec.ffmpegProcess?.kill('SIGKILL');
          } catch {
            // ignore
          }
          resolve();
        }, 4000);
        rec.ffmpegProcess.once('exit', () => {
          clearTimeout(fallbackTimer);
          resolve();
        });
        try {
          rec.ffmpegProcess.stdin?.write('q\n');
        } catch {
          try {
            rec.ffmpegProcess.kill('SIGINT');
          } catch {
            resolve();
          }
        }
      });

      rec.consumers.forEach((c) => {
        try {
          c.close();
        } catch {
          // ignore
        }
      });
      rec.transports.forEach((t) => {
        try {
          t.close();
        } catch {
          // ignore
        }
      });
      onRoomCleanup?.();

      if (!fs.existsSync(rec.outputPath) || fs.statSync(rec.outputPath).size === 0) {
        this.logger.warn(
          `Recording ${rec.recordingId} produced empty output. stderr=${rec.ffmpegStderr.slice(-300)}`,
        );
        await this.prisma.recording.update({
          where: { id: rec.recordingId },
          data: { status: 'FAILED', errorMessage: 'فایل ضبطی برای این جلسه تولید نشد' },
        });
        return;
      }

      const rawKey = `raw/${rec.classId}/${rec.recordingId}.mkv`;
      const stat = fs.statSync(rec.outputPath);
      const durationSeconds = Math.max(1, Math.round((Date.now() - rec.startedAtMs) / 1000));

      let uploaded = false;
      let lastErr: any;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          await this.s3.uploadFileStream(
            'raw-recordings',
            rawKey,
            rec.outputPath,
            'video/x-matroska',
          );
          uploaded = true;
          break;
        } catch (err) {
          lastErr = err;
          await new Promise((r) => setTimeout(r, 800 * attempt));
        }
      }
      if (!uploaded) throw lastErr;

      await this.prisma.recording.update({
        where: { id: rec.recordingId },
        data: {
          rawStorageKey: rawKey,
          fileSizeBytes: BigInt(stat.size),
          durationSeconds,
          status: 'UPLOADED',
        },
      });

      let queued = false;
      let lastQueueErr: any;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          await this.transcodeQueue.add(
            'transcode-to-hls',
            { recordingId: rec.recordingId, classId: rec.classId, rawKey },
            { attempts: 3, backoff: { type: 'exponential', delay: 10000 } },
          );
          queued = true;
          break;
        } catch (err) {
          lastQueueErr = err;
          await new Promise((r) => setTimeout(r, 600 * attempt));
        }
      }
      if (!queued) throw lastQueueErr;

      this.logger.log(
        `Recording ${rec.recordingId} uploaded (${stat.size} bytes) and queued for HLS transcode`,
      );
    } catch (err: any) {
      onRoomCleanup?.();
      this.logger.error(`Failed to finalize recording ${rec.recordingId}: ${err.message}`);
      await this.prisma.recording
        .update({
          where: { id: rec.recordingId },
          data: { status: 'FAILED', errorMessage: err.message },
        })
        .catch(() => undefined);
    } finally {
      fs.rmSync(rec.outputPath, { force: true });
      fs.rmSync(rec.sdpPath, { force: true });
    }
  }
}
