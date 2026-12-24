import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import * as path from 'path';
import { PrismaService } from '../../prisma/prisma.service';
import { S3StorageService } from '../files/s3-storage.service';
import { inspectFileMagicBytes } from '../../common/utils/magic-bytes.util';

const ALLOWED_SETTING_KEYS = new Set([
  'teacher_lock_mode',
  'max_upload_size_mb',
  'auto_record_enabled',
  'allowed_file_extensions',
  'landing_config',
]);

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3StorageService,
  ) {}

  async getAll() {
    const rows = await this.prisma.siteSetting.findMany({ orderBy: { key: 'asc' } });
    const result: Record<string, { value: any; description: string | null }> = {};
    for (const r of rows) {
      result[r.key] = { value: r.valueJson, description: r.description };
    }
    return result;
  }

  async updateMany(adminUserId: string, updates: Record<string, any>) {
    const entries = Object.entries(updates || {}).filter(([key]) =>
      ALLOWED_SETTING_KEYS.has(key),
    );
    await this.prisma.$transaction(
      entries.map(([key, value]) =>
        this.prisma.siteSetting.upsert({
          where: { key },
          update: { valueJson: value, updatedBy: adminUserId },
          create: { key, valueJson: value, updatedBy: adminUserId },
        }),
      ),
    );
    return this.getAll();
  }

  async uploadTeacherAvatar(
    teacherId: string,
    file: { originalname: string; mimetype: string; buffer: Buffer },
  ) {
    const teacher = await this.prisma.teacher.findUnique({
      where: { id: teacherId },
      include: { user: true },
    });
    if (!teacher) throw new NotFoundException('استاد یافت نشد');

    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
      throw new BadRequestException('فقط فرمت‌های تصویری JPG، PNG و WebP مجاز است');
    }

    const inspection = inspectFileMagicBytes(new Uint8Array(file.buffer.slice(0, 4096)));
    if (inspection.isDangerous) {
      throw new BadRequestException('محتوای تصویر نامعتبر یا غیرمجاز است');
    }

    const storageKey = `public/teachers/${teacherId}-${crypto.randomUUID()}${ext}`;
    await this.s3.uploadBuffer('class-files', storageKey, file.buffer, file.mimetype || 'image/jpeg');

    const rawApiBase = process.env.API_PUBLIC_URL;
    const apiBase = rawApiBase === 'relative' ? '' : rawApiBase || 'http://localhost:4000';
    const avatarUrl = `${apiBase}/api/v1/public/asset?key=${encodeURIComponent(storageKey)}`;

    await this.prisma.user.update({
      where: { id: teacher.userId },
      data: { avatarUrl },
    });

    return { teacherId, avatarUrl };
  }

  async getPublicAssetBuffer(key: string) {
    try {
      return await this.s3.getObjectBuffer('class-files', key);
    } catch {
      throw new NotFoundException('تصویر درخواستی یافت نشد');
    }
  }

  private async assertFeaturedRecording(recordingId: string) {
    const landingSetting = await this.prisma.siteSetting.findUnique({
      where: { key: 'landing_config' },
    });
    const cfg = (landingSetting?.valueJson as Record<string, any>) || {};
    const featuredIds: string[] = Array.isArray(cfg.featuredRecordingIds)
      ? cfg.featuredRecordingIds
      : [];

    if (!featuredIds.includes(recordingId)) {
      throw new ForbiddenException('این ویدیو برای نمایش عمومی در صفحه اول انتخاب نشده است');
    }

    const rec = await this.prisma.recording.findUnique({
      where: { id: recordingId },
    });
    if (!rec || rec.status !== 'READY' || !rec.hlsManifestKey) {
      throw new NotFoundException('ویدیو آماده پخش نیست');
    }
    return rec;
  }

  async getPublicRecordingMaster(recordingId: string) {
    const rec = await this.assertFeaturedRecording(recordingId);
    const rawMaster = await this.s3.getObjectAsText('hls-videos', rec.hlsManifestKey!);
    const rawApiBase = process.env.API_PUBLIC_URL;
    const apiBase = rawApiBase === 'relative' ? '' : rawApiBase || 'http://localhost:4000';

    return rawMaster
      .replace(/\r\n/g, '\n')
      .replace(
        /^(v\d+)[\/\\]prog\.m3u8$/gm,
        `${apiBase}/api/v1/public/recordings/${recordingId}/variant/$1.m3u8`,
      );
  }

  async getPublicRecordingVariant(recordingId: string, variant: string) {
    if (!/^v[0-9]$/.test(variant)) throw new ForbiddenException('کیفیت نامعتبر است');
    const rec = await this.assertFeaturedRecording(recordingId);
    const basePrefix = rec.hlsManifestKey!.replace(/\/master\.m3u8$/, '');
    const rawVariant = await this.s3.getObjectAsText('hls-videos', `${basePrefix}/${variant}/prog.m3u8`);
    const rawApiBase = process.env.API_PUBLIC_URL;
    const apiBase = rawApiBase === 'relative' ? '' : rawApiBase || 'http://localhost:4000';
    const keyUri = `${apiBase}/api/v1/public/recordings/${recordingId}/aes-key`;

    const lines = await Promise.all(
      rawVariant
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map(async (line) => {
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

  async getPublicRecordingAesKey(recordingId: string): Promise<Buffer> {
    const rec = await this.assertFeaturedRecording(recordingId);
    const [ivHex, tagHex, encHex] = (rec.encryptionKeyEnc || '').split(':');
    const masterKey = Buffer.from(process.env.RECORDING_MASTER_KEY_HEX || '', 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', masterKey, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
  }

  async getPublicLandingData() {
    const [
      landingSetting,
      studentsCount,
      teachersCount,
      classesCount,
      recordingsCount,
      teachers,
      classes,
    ] = await Promise.all([
      this.prisma.siteSetting.findUnique({ where: { key: 'landing_config' } }),
      this.prisma.student.count({ where: { user: { status: 'ACTIVE', deletedAt: null } } }),
      this.prisma.teacher.count({ where: { user: { status: 'ACTIVE', deletedAt: null } } }),
      this.prisma.class.count({ where: { isActive: true, deletedAt: null } }),
      this.prisma.recording.count({ where: { status: 'READY', isPublished: true } }),
      this.prisma.teacher.findMany({
        where: { user: { status: 'ACTIVE', deletedAt: null } },
        take: 8,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { firstName: true, lastName: true, avatarUrl: true } },
          _count: { select: { classes: true, enrollments: true } },
        },
      }),
      this.prisma.class.findMany({
        where: { isActive: true, deletedAt: null, teacher: { user: { status: 'ACTIVE', deletedAt: null } } },
        take: 9,
        orderBy: { createdAt: 'desc' },
        include: {
          subject: { select: { id: true, title: true } },
          teacher: { include: { user: { select: { firstName: true, lastName: true, avatarUrl: true } } } },
          _count: { select: { enrollments: true, recordings: true } },
        },
      }),
    ]);

    const defaultConfig = {
      siteTitle: 'آکادمی آموزش آنلاین LMS',
      announcementText: '',
      heroBadge: 'آموزش تخصصی و تعاملی',
      heroTitle: 'یادگیری عمیق و اصولی با برترین اساتید',
      heroSubtitle:
        'دسترسی به دوره‌های آموزشی، کلاس‌های زنده با کیفیت بالا، آرشیو ویدیوهای آموزشی و آزمون‌های استاندارد در یک محیط یکپارچه.',
      accentColor: 'indigo',
      primaryHex: '#4f46e5',
      seasonalTheme: 'NONE',
      buttonEffects: true,
      showStats: true,
      showTeachers: true,
      showClasses: true,
      showIntroVideos: true,
      featuredRecordingIds: [] as string[],
      footerText: 'تمامی حقوق برای آکادمی آموزش آنلاین LMS محفوظ است.',
    };

    const rawConfig =
      landingSetting?.valueJson && typeof landingSetting.valueJson === 'object'
        ? (landingSetting.valueJson as Record<string, any>)
        : {};

    const mergedConfig = { ...defaultConfig, ...rawConfig };
    const featuredIds: string[] = Array.isArray(mergedConfig.featuredRecordingIds)
      ? mergedConfig.featuredRecordingIds
      : [];

    const featuredRecordings =
      featuredIds.length > 0
        ? await this.prisma.recording.findMany({
            where: { id: { in: featuredIds }, status: 'READY' },
            include: {
              class: {
                select: {
                  id: true,
                  title: true,
                  subject: { select: { title: true } },
                  teacher: { include: { user: { select: { firstName: true, lastName: true } } } },
                },
              },
            },
          })
        : [];

    return {
      config: mergedConfig,
      stats: {
        studentsCount,
        teachersCount,
        classesCount,
        recordingsCount,
      },
      teachers: teachers.map((t) => ({
        id: t.id,
        fullName: `${t.user.firstName} ${t.user.lastName}`,
        avatarUrl: t.user.avatarUrl,
        specialty: t.specialty || 'مدرس تخصصی',
        degree: t.degree || '',
        bio: t.bio || '',
        classesCount: t._count.classes,
        studentsCount: t._count.enrollments,
      })),
      classes: classes.map((c) => ({
        id: c.id,
        title: c.title,
        description: c.description || '',
        subjectTitle: c.subject.title,
        teacherName: `${c.teacher.user.firstName} ${c.teacher.user.lastName}`,
        teacherAvatarUrl: c.teacher.user.avatarUrl,
        enrolledCount: c._count.enrollments,
        recordingsCount: c._count.recordings,
        maxCapacity: c.maxCapacity,
      })),
      featuredRecordings: featuredRecordings.map((r) => ({
        id: r.id,
        title: r.title,
        durationSeconds: r.durationSeconds,
        classTitle: r.class.title,
        subjectTitle: r.class.subject.title,
        teacherName: `${r.class.teacher.user.firstName} ${r.class.teacher.user.lastName}`,
      })),
    };
  }
}
