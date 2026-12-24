import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import * as path from 'path';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { S3StorageService } from './s3-storage.service';
import { inspectFileMagicBytes } from '../../common/utils/magic-bytes.util';

@Injectable()
export class FilesService {
  private readonly bucket = 'class-files';

  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3StorageService,
  ) {}

  async initMultipartUpload(
    user: { userId: string; role: string },
    dto: {
      classId: string;
      sessionId?: string;
      recordingId?: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
    },
  ) {
    if (user.role !== 'ADMIN') {
      const cls = await this.prisma.class.findFirst({
        where: { id: dto.classId, deletedAt: null, teacher: { userId: user.userId } },
      });
      if (!cls) throw new ForbiddenException('شما مالک این کلاس نیستید');
    }

    const [maxMbSetting, extSetting] = await Promise.all([
      this.prisma.siteSetting.findUnique({ where: { key: 'max_upload_size_mb' } }),
      this.prisma.siteSetting.findUnique({ where: { key: 'allowed_file_extensions' } }),
    ]);

    const maxBytes = Number(maxMbSetting?.valueJson ?? 500) * 1024 * 1024;
    const allowedExts: string[] = (extSetting?.valueJson as string[]) ?? [
      'pdf',
      'pptx',
      'ppt',
      'docx',
      'doc',
      'xlsx',
      'zip',
      'rar',
      'png',
      'jpg',
      'jpeg',
      'mp3',
    ];

    const ext = path.extname(dto.fileName || '').replace('.', '').toLowerCase();
    if (!ext || !allowedExts.includes(ext)) {
      throw new BadRequestException(`فرمت .${ext || 'نامشخص'} مجاز نیست`);
    }
    if (!dto.sizeBytes || dto.sizeBytes <= 0 || dto.sizeBytes > maxBytes) {
      throw new BadRequestException(
        `حجم فایل باید کمتر از ${Math.round(maxBytes / (1024 * 1024))} مگابایت باشد`,
      );
    }

    const storageKey = `classes/${dto.classId}/${crypto.randomUUID()}.${ext}`;
    const uploadId = await this.s3.createMultipartUpload(
      this.bucket,
      storageKey,
      dto.mimeType || 'application/octet-stream',
    );

    return {
      uploadId,
      storageKey,
      partSize: 5 * 1024 * 1024,
    };
  }

  private async assertStorageKeyOwnership(user: { userId: string; role: string }, storageKey: string) {
    const match = /^classes\/([0-9a-fA-F-]{36})\//.exec(storageKey || '');
    if (!match) throw new BadRequestException('مسیر فایل نامعتبر است');
    if (user.role === 'ADMIN') return match[1];
    const cls = await this.prisma.class.findFirst({
      where: { id: match[1], deletedAt: null, teacher: { userId: user.userId } },
    });
    if (!cls) throw new ForbiddenException('دسترسی به این فایل ندارید');
    return match[1];
  }

  async signUploadPart(
    user: { userId: string; role: string },
    storageKey: string,
    uploadId: string,
    partNumber: number,
  ) {
    if (!storageKey || !uploadId || partNumber < 1) {
      throw new BadRequestException('پارامترهای قطعه آپلود نامعتبر است');
    }
    await this.assertStorageKeyOwnership(user, storageKey);
    const presignedUrl = await this.s3.getPresignedUploadPartUrl(
      this.bucket,
      storageKey,
      uploadId,
      partNumber,
      600,
    );
    return { presignedUrl };
  }

  async completeMultipartUpload(
    user: { userId: string; role: string },
    dto: {
      storageKey: string;
      uploadId: string;
      parts: Array<{ partNumber: number; eTag: string }>;
      classId: string;
      sessionId?: string;
      recordingId?: string;
      originalName: string;
      sizeBytes: number;
    },
  ) {
    const keyClassId = await this.assertStorageKeyOwnership(user, dto.storageKey);
    if (keyClassId !== dto.classId) {
      throw new ForbiddenException('عدم تطابق شناسه کلاس و مسیر فایل');
    }

    await this.s3.completeMultipartUpload(this.bucket, dto.storageKey, dto.uploadId, dto.parts);

    // بررسی Magic Bytes فایل برای جلوگیری از آپلود فایل مخرب با پسوند جعلی
    const headBytes = await this.s3.getHeadBytes(this.bucket, dto.storageKey, 4095);
    const inspection = inspectFileMagicBytes(headBytes);
    if (inspection.isDangerous) {
      await this.s3.deleteObject(this.bucket, dto.storageKey);
      throw new BadRequestException('محتوای فایل مخرب یا غیرمجاز تشخیص داده شد و حذف گردید');
    }

    const ext = path.extname(dto.originalName).replace('.', '').toLowerCase() || 'bin';

    return this.prisma.file.create({
      data: {
        classId: dto.classId,
        sessionId: dto.sessionId || null,
        recordingId: dto.recordingId || null,
        uploadedBy: user.userId,
        originalName: dto.originalName,
        storageKey: dto.storageKey,
        mimeType: inspection.mime,
        fileExtension: ext,
        sizeBytes: BigInt(dto.sizeBytes),
      },
    });
  }

  async abortMultipartUpload(
    user: { userId: string; role: string },
    storageKey: string,
    uploadId: string,
  ) {
    await this.assertStorageKeyOwnership(user, storageKey);
    await this.s3.abortMultipartUpload(this.bucket, storageKey, uploadId);
    return { aborted: true };
  }

  async deleteTeacherFile(user: { userId: string; role: string }, fileId: string) {
    const file = await this.prisma.file.findUnique({
      where: { id: fileId },
      include: { class: { include: { teacher: true } } },
    });
    if (!file || file.deletedAt) throw new NotFoundException('فایل یافت نشد');

    if (user.role !== 'ADMIN' && file.class.teacher.userId !== user.userId) {
      throw new ForbiddenException('شما مجاز به حذف این فایل نیستید');
    }

    await this.s3.deleteObject(this.bucket, file.storageKey);
    await this.prisma.file.update({
      where: { id: fileId },
      data: { deletedAt: new Date() },
    });

    return { deleted: true, fileId };
  }

  async getStudentDownloadUrl(user: { userId: string; role: string }, fileId: string) {
    const file = await this.prisma.file.findUnique({
      where: { id: fileId },
      include: { class: { include: { teacher: true } } },
    });
    if (!file || file.deletedAt) throw new NotFoundException('فایل یافت نشد');

    const isOwnerOrAdmin =
      user.role === 'ADMIN' || file.class.teacher.userId === user.userId;

    if (!isOwnerOrAdmin) {
      const enrollment = await this.prisma.enrollment.findFirst({
        where: { classId: file.classId, student: { userId: user.userId } },
      });
      if (!enrollment) {
        throw new ForbiddenException('شما مجاز به دانلود فایل‌های این کلاس نیستید');
      }
    }

    await this.prisma.file.update({
      where: { id: fileId },
      data: { downloadCount: { increment: 1 } },
    });

    const downloadUrl = await this.s3.getPresignedGetUrl(
      this.bucket,
      file.storageKey,
      120,
      file.originalName,
    );

    return { downloadUrl, fileName: file.originalName };
  }

  async listAllForAdmin(query: { classId?: string; mimeType?: string }) {
    return this.prisma.file.findMany({
      where: {
        deletedAt: null,
        ...(query.classId ? { classId: query.classId } : {}),
        ...(query.mimeType ? { mimeType: { contains: query.mimeType } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        class: { select: { id: true, title: true } },
        uploader: { select: { firstName: true, lastName: true } },
      },
      take: 100,
    });
  }
}
