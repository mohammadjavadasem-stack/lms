import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as crypto from 'crypto';
import * as path from 'path';
import { PrismaService } from '../../prisma/prisma.service';
import { S3StorageService } from '../files/s3-storage.service';
import { inspectFileMagicBytes } from '../../common/utils/magic-bytes.util';

const ALLOWED_VIDEO_EXTENSIONS = ['mp4', 'mkv', 'webm', 'mov', 'avi', 'm4v'];
const MAX_VIDEO_SIZE_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB

@Injectable()
export class RecordingsService {
  private readonly rawBucket = 'raw-recordings';

  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3StorageService,
    @InjectQueue('video-transcode') private readonly transcodeQueue: Queue,
  ) {}

  async listAllForAdmin(query: { classId?: string; status?: string }) {
    return this.prisma.recording.findMany({
      where: {
        ...(query.classId ? { classId: query.classId } : {}),
        ...(query.status ? { status: query.status as any } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        class: {
          select: {
            id: true,
            title: true,
            teacher: { include: { user: { select: { firstName: true, lastName: true } } } },
          },
        },
      },
      take: 100,
    });
  }

  async listTeacherRecordings(
    user: { userId: string; role: string },
    query: { classId?: string; status?: string },
  ) {
    const where: any = {};
    if (user.role !== 'ADMIN') {
      where.class = { teacher: { userId: user.userId } };
    }
    if (query.classId) where.classId = query.classId;
    if (query.status) where.status = query.status;

    return this.prisma.recording.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        session: { select: { id: true, title: true, scheduledStartAt: true } },
        files: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            originalName: true,
            fileExtension: true,
            sizeBytes: true,
            downloadCount: true,
            createdAt: true,
          },
        },
      },
    });
  }

  async updateTeacherRecording(
    user: { userId: string; role: string },
    recordingId: string,
    dto: { title?: string; isPublished?: boolean },
  ) {
    const rec = await this.prisma.recording.findUnique({
      where: { id: recordingId },
      include: { class: { include: { teacher: true } } },
    });
    if (!rec) throw new NotFoundException('ویدیو یافت نشد');
    if (user.role !== 'ADMIN' && rec.class.teacher.userId !== user.userId) {
      throw new ForbiddenException('دسترسی به این ویدیو ندارید');
    }

    return this.prisma.recording.update({
      where: { id: recordingId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.isPublished !== undefined ? { isPublished: Boolean(dto.isPublished) } : {}),
      },
    });
  }

  async deleteTeacherRecording(user: { userId: string; role: string }, recordingId: string) {
    const rec = await this.prisma.recording.findUnique({
      where: { id: recordingId },
      include: { class: { include: { teacher: true } } },
    });
    if (!rec) throw new NotFoundException('ویدیو یافت نشد');
    if (user.role !== 'ADMIN' && rec.class.teacher.userId !== user.userId) {
      throw new ForbiddenException('دسترسی به این ویدیو ندارید');
    }

    if (rec.rawStorageKey) {
      await this.s3.deleteObject('raw-recordings', rec.rawStorageKey);
    }
    if (rec.hlsManifestKey) {
      const prefix = rec.hlsManifestKey.replace(/\/master\.m3u8$/, '');
      await this.s3.deletePrefix('hls-videos', prefix);
    }

    await this.prisma.recording.delete({ where: { id: recordingId } });
    return { deleted: true, recordingId };
  }

  async assertRecordingAccess(recordingId: string, user: { userId: string; role: string }) {
    const recording = await this.prisma.recording.findUnique({
      where: { id: recordingId },
      include: {
        class: {
          include: {
            teacher: { include: { user: { select: { id: true, firstName: true, lastName: true } } } },
          },
        },
        files: {
          where: { deletedAt: null },
          select: { id: true, originalName: true, fileExtension: true, sizeBytes: true },
        },
      },
    });

    if (!recording || recording.status !== 'READY') {
      throw new ForbiddenException('ویدیو آماده پخش یا در دسترس نیست');
    }

    const isOwnerOrAdmin =
      user.role === 'ADMIN' || recording.class.teacher.user.id === user.userId;

    if (!isOwnerOrAdmin) {
      const enrollment = await this.prisma.enrollment.findFirst({
        where: { classId: recording.classId, student: { userId: user.userId } },
      });
      if (!enrollment || !recording.isPublished) {
        throw new ForbiddenException('شما مجاز به مشاهده ویدیوهای این کلاس نیستید');
      }
    }

    return recording;
  }

  async getRecordingDetailForStudent(recordingId: string, user: { userId: string; role: string }) {
    const rec = await this.assertRecordingAccess(recordingId, user);
    const attachedFiles = await this.prisma.file.findMany({
      where: {
        deletedAt: null,
        OR: [
          { recordingId: rec.id },
          ...(rec.sessionId ? [{ sessionId: rec.sessionId }] : []),
        ],
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, originalName: true, fileExtension: true, sizeBytes: true },
    });

    return {
      id: rec.id,
      title: rec.title,
      durationSeconds: rec.durationSeconds,
      createdAt: rec.createdAt,
      class: {
        id: rec.class.id,
        title: rec.class.title,
        teacherName: `${rec.class.teacher.user.firstName} ${rec.class.teacher.user.lastName}`,
      },
      files: attachedFiles,
    };
  }

  async initVideoUpload(
    user: { userId: string; role: string },
    dto: {
      classId: string;
      sessionId?: string;
      fileName: string;
      mimeType?: string;
      sizeBytes: number;
    },
  ) {
    if (user.role !== 'ADMIN') {
      const cls = await this.prisma.class.findFirst({
        where: { id: dto.classId, deletedAt: null, teacher: { userId: user.userId } },
      });
      if (!cls) throw new ForbiddenException('شما مالک این کلاس نیستید');
    }

    const ext = path.extname(dto.fileName || '').replace('.', '').toLowerCase();
    if (!ext || !ALLOWED_VIDEO_EXTENSIONS.includes(ext)) {
      throw new BadRequestException(
        `فرمت .${ext || 'نامشخص'} پشتیبانی نمی‌شود. فرمت‌های مجاز: ${ALLOWED_VIDEO_EXTENSIONS.join(', ')}`,
      );
    }
    if (!dto.sizeBytes || dto.sizeBytes <= 0 || dto.sizeBytes > MAX_VIDEO_SIZE_BYTES) {
      throw new BadRequestException('حجم ویدیو باید بین ۱ بایت تا ۲ گیگابایت باشد');
    }

    const storageKey = `raw/${dto.classId}/${crypto.randomUUID()}.${ext}`;
    const uploadId = await this.s3.createMultipartUpload(
      this.rawBucket,
      storageKey,
      dto.mimeType || 'video/mp4',
    );

    return {
      uploadId,
      storageKey,
      partSize: 5 * 1024 * 1024,
    };
  }

  private async assertRawKeyOwnership(user: { userId: string; role: string }, storageKey: string) {
    const match = /^raw\/([0-9a-fA-F-]{36})\//.exec(storageKey || '');
    if (!match) throw new BadRequestException('مسیر ویدیو نامعتبر است');
    if (user.role === 'ADMIN') return match[1];
    const cls = await this.prisma.class.findFirst({
      where: { id: match[1], deletedAt: null, teacher: { userId: user.userId } },
    });
    if (!cls) throw new ForbiddenException('دسترسی به این ویدیو ندارید');
    return match[1];
  }

  async signVideoUploadPart(
    user: { userId: string; role: string },
    storageKey: string,
    uploadId: string,
    partNumber: number,
  ) {
    if (!storageKey || !uploadId || partNumber < 1) {
      throw new BadRequestException('پارامترهای قطعه آپلود ویدیو نامعتبر است');
    }
    await this.assertRawKeyOwnership(user, storageKey);
    const presignedUrl = await this.s3.getPresignedUploadPartUrl(
      this.rawBucket,
      storageKey,
      uploadId,
      partNumber,
      600,
    );
    return { presignedUrl };
  }

  async completeVideoUpload(
    user: { userId: string; role: string },
    dto: {
      storageKey: string;
      uploadId: string;
      parts: Array<{ partNumber: number; eTag: string }>;
      classId: string;
      sessionId?: string;
      title: string;
      isPublished?: boolean;
      originalName: string;
      sizeBytes: number;
    },
  ) {
    const keyClassId = await this.assertRawKeyOwnership(user, dto.storageKey);
    if (keyClassId !== dto.classId) {
      throw new ForbiddenException('عدم تطابق شناسه کلاس و مسیر ویدیو');
    }

    await this.s3.completeMultipartUpload(this.rawBucket, dto.storageKey, dto.uploadId, dto.parts);

    const headBytes = await this.s3.getHeadBytes(this.rawBucket, dto.storageKey, 4095);
    const inspection = inspectFileMagicBytes(headBytes);
    if (inspection.isDangerous) {
      await this.s3.deleteObject(this.rawBucket, dto.storageKey);
      throw new BadRequestException('محتوای فایل ویدیویی غیرمجاز تشخیص داده شد و حذف گردید');
    }

    const recording = await this.prisma.recording.create({
      data: {
        classId: dto.classId,
        sessionId: dto.sessionId || null,
        title: dto.title?.trim() || path.parse(dto.originalName || 'ویدیو آموزشی').name,
        rawStorageKey: dto.storageKey,
        fileSizeBytes: BigInt(dto.sizeBytes || 0),
        status: 'UPLOADED',
        isPublished: dto.isPublished ?? true,
      },
    });

    await this.transcodeQueue.add(
      'transcode-to-hls',
      { recordingId: recording.id, classId: dto.classId, rawKey: dto.storageKey },
      { attempts: 3, backoff: { type: 'exponential', delay: 10000 } },
    );

    return recording;
  }

  async abortVideoUpload(
    user: { userId: string; role: string },
    storageKey: string,
    uploadId: string,
  ) {
    await this.assertRawKeyOwnership(user, storageKey);
    await this.s3.abortMultipartUpload(this.rawBucket, storageKey, uploadId);
    return { aborted: true };
  }

  async getRewrittenMasterPlaylist(recordingId: string, user: { userId: string; role: string }) {
    const rec = await this.assertRecordingAccess(recordingId, user);
    const rawMaster = await this.s3.getObjectAsText('hls-videos', rec.hlsManifestKey!);
    const rawApiBase = process.env.API_PUBLIC_URL;
    const apiBase = rawApiBase === 'relative' ? '' : rawApiBase || 'http://localhost:4000';

    return rawMaster
      .replace(/\r\n/g, '\n')
      .replace(
        /^(v\d+)[\/\\]prog\.m3u8$/gm,
        `${apiBase}/api/v1/student/recordings/${recordingId}/variant/$1.m3u8`,
      );
  }

  async getRewrittenVariantPlaylist(
    recordingId: string,
    variant: string,
    user: { userId: string; role: string },
  ) {
    if (!/^v[0-9]$/.test(variant)) throw new ForbiddenException('کیفیت نامعتبر است');

    const rec = await this.assertRecordingAccess(recordingId, user);
    const basePrefix = rec.hlsManifestKey!.replace(/\/master\.m3u8$/, '');
    const rawVariant = await this.s3.getObjectAsText('hls-videos', `${basePrefix}/${variant}/prog.m3u8`);
    const rawApiBase = process.env.API_PUBLIC_URL;
    const apiBase = rawApiBase === 'relative' ? '' : rawApiBase || 'http://localhost:4000';
    const keyUri = `${apiBase}/api/v1/student/recordings/${recordingId}/aes-key`;

    const lines = await Promise.all(
      rawVariant.replace(/\r\n/g, '\n').split('\n').map(async (line) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('#EXT-X-KEY:')) {
          return trimmed.replace(/URI="[^"]*"/, `URI="${keyUri}"`);
        }
        if (trimmed.endsWith('.ts')) {
          return this.s3.getPresignedGetUrl('hls-videos', `${basePrefix}/${variant}/${trimmed}`, 3600);
        }
        return line;
      }),
    );

    return lines.join('\n');
  }

  async getDecryptedAesKey(recordingId: string, user: { userId: string; role: string }): Promise<Buffer> {
    const rec = await this.assertRecordingAccess(recordingId, user);
    const [ivHex, tagHex, encHex] = (rec.encryptionKeyEnc || '').split(':');

    const masterKey = Buffer.from(process.env.RECORDING_MASTER_KEY_HEX || '', 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', masterKey, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
  }
}
