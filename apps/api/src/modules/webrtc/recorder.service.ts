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

interface ActiveRecording {
  recordingId: string;
  classId: string;
  outputPath: string;
  sdpPath: string;
  startedAtMs: number;
  ffmpegProcess?: ChildProcess;
  transports: mediasoupTypes.PlainTransport[];
  consumers: mediasoupTypes.Consumer[];
  videoPort?: number;
  audioPort?: number;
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
      };
      this.activeRecordings.set(sessionId, rec);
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

    rec.transports.push(transport);
    rec.consumers.push(consumer);
    if (producer.kind === 'video') rec.videoPort = rtpPort;
    if (producer.kind === 'audio') rec.audioPort = rtpPort;

    if (rec.videoPort && rec.audioPort && !rec.ffmpegProcess) {
      await this.startFfmpegProcess(rec);
    }
  }

  private async startFfmpegProcess(rec: ActiveRecording) {
    const sdpContent = [
      'v=0',
      'o=- 0 0 IN IP4 127.0.0.1',
      's=LMS-Live-Recording',
      'c=IN IP4 127.0.0.1',
      't=0 0',
      `m=audio ${rec.audioPort} RTP/AVP 111`,
      'a=rtpmap:111 opus/48000/2',
      `m=video ${rec.videoPort} RTP/AVP 96`,
      'a=rtpmap:96 VP8/90000',
    ].join('\n');

    fs.writeFileSync(rec.sdpPath, sdpContent, 'utf-8');

    const ffmpeg = spawn('ffmpeg', [
      '-protocol_whitelist',
      'file,udp,rtp',
      '-fflags',
      '+genpts',
      '-i',
      rec.sdpPath,
      '-c:v',
      'copy',
      '-c:a',
      'copy',
      '-f',
      'matroska',
      '-y',
      rec.outputPath,
    ]);

    ffmpeg.on('error', (err) => {
      this.logger.error(`FFmpeg capture error (${rec.recordingId}): ${err.message}`);
    });

    rec.ffmpegProcess = ffmpeg;

    for (const consumer of rec.consumers) {
      await consumer.resume();
      if (consumer.kind === 'video') await consumer.requestKeyFrame().catch(() => undefined);
    }

    this.logger.log(`Auto-recording started for recordingId=${rec.recordingId}`);
  }

  async stopAndEnqueueRecording(sessionId: string) {
    const rec = this.activeRecordings.get(sessionId);
    if (!rec) return;
    this.activeRecordings.delete(sessionId);

    await new Promise<void>((resolve) => {
      if (!rec.ffmpegProcess || rec.ffmpegProcess.killed) return resolve();
      const fallbackTimer = setTimeout(() => {
        rec.ffmpegProcess?.kill('SIGKILL');
        resolve();
      }, 5000);
      rec.ffmpegProcess.once('exit', () => {
        clearTimeout(fallbackTimer);
        resolve();
      });
      try {
        rec.ffmpegProcess.stdin?.write('q\n');
      } catch {
        rec.ffmpegProcess.kill('SIGINT');
      }
    });

    rec.consumers.forEach((c) => c.close());
    rec.transports.forEach((t) => t.close());

    try {
      if (!fs.existsSync(rec.outputPath) || fs.statSync(rec.outputPath).size === 0) {
        await this.prisma.recording.update({
          where: { id: rec.recordingId },
          data: { status: 'FAILED', errorMessage: 'فایل ضبطی برای این جلسه تولید نشد' },
        });
        return;
      }

      const rawKey = `raw/${rec.classId}/${rec.recordingId}.mkv`;
      const stat = fs.statSync(rec.outputPath);
      const durationSeconds = Math.max(1, Math.round((Date.now() - rec.startedAtMs) / 1000));

      await this.s3.uploadFileStream('raw-recordings', rawKey, rec.outputPath, 'video/x-matroska');

      await this.prisma.recording.update({
        where: { id: rec.recordingId },
        data: {
          rawStorageKey: rawKey,
          fileSizeBytes: BigInt(stat.size),
          durationSeconds,
          status: 'UPLOADED',
        },
      });

      await this.transcodeQueue.add(
        'transcode-to-hls',
        { recordingId: rec.recordingId, classId: rec.classId, rawKey },
        { attempts: 3, backoff: { type: 'exponential', delay: 10000 } },
      );
    } catch (err: any) {
      this.logger.error(`Failed to finalize recording ${rec.recordingId}: ${err.message}`);
      await this.prisma.recording.update({
        where: { id: rec.recordingId },
        data: { status: 'FAILED', errorMessage: err.message },
      });
    } finally {
      fs.rmSync(rec.outputPath, { force: true });
      fs.rmSync(rec.sdpPath, { force: true });
    }
  }
}
