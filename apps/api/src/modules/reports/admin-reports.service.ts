import { Injectable, BadRequestException, Logger, Inject } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { S3Client, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { PrismaService } from '../../prisma/prisma.service';
import { REDIS_CLIENT } from '../../common/redis/redis.module';

export interface StorageBreakdown {
  quotaBytes: number;
  totalUsedBytes: number;
  hlsVideosBytes: number;
  classFilesBytes: number;
  rawRecordingsBytes: number;
}

@Injectable()
export class AdminReportsService {
  private readonly logger = new Logger(AdminReportsService.name);
  private readonly STORAGE_CACHE_KEY = 'admin:reports:storage_breakdown';
  private readonly STORAGE_CACHE_TTL_SEC = 300;

  private readonly s3 = new S3Client({
    endpoint: process.env.S3_ENDPOINT || 'http://localhost:9000',
    region: process.env.S3_REGION || 'us-east-1',
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY || 'lms_minio_admin',
      secretAccessKey: process.env.S3_SECRET_KEY || 'lms_minio_password_123',
    },
    forcePathStyle: true,
  });

  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @InjectQueue('video-transcode') private readonly transcodeQueue: Queue,
  ) {}

  async getOverviewReport(fromStr?: string, toStr?: string) {
    const { fromDate, toDate } = this.parseDateRange(fromStr, toStr);
    const [summary, storage, dailyActivity, topStorageClasses] = await Promise.all([
      this.getSummaryMetrics(),
      this.getStorageBreakdown(),
      this.getDailyActivitySeries(fromDate, toDate),
      this.getTopStorageClasses(10),
    ]);
    return { summary, storage, dailyActivity, topStorageClasses };
  }

  private async getSummaryMetrics() {
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [
      totalClasses,
      activeLiveSessions,
      totalTeachers,
      totalStudents,
      activeUsersLast24h,
      queueCounts,
    ] = await Promise.all([
      this.prisma.class.count({ where: { isActive: true, deletedAt: null } }),
      this.prisma.session.count({ where: { status: 'LIVE' } }),
      this.prisma.teacher.count({ where: { user: { deletedAt: null } } }),
      this.prisma.student.count({ where: { user: { deletedAt: null } } }),
      this.prisma.user.count({ where: { deletedAt: null, lastLoginAt: { gte: last24h } } }),
      this.transcodeQueue.getJobCounts('waiting', 'active', 'delayed'),
    ]);

    return {
      totalClasses,
      activeLiveSessions,
      totalTeachers,
      totalStudents,
      activeUsersLast24h,
      pendingTranscodeJobs:
        (queueCounts.waiting || 0) + (queueCounts.active || 0) + (queueCounts.delayed || 0),
    };
  }

  private async getStorageBreakdown(): Promise<StorageBreakdown> {
    const cached = await this.redis.get(this.STORAGE_CACHE_KEY);
    if (cached) return JSON.parse(cached) as StorageBreakdown;

    const quotaBytes = Number(process.env.STORAGE_QUOTA_GB || 200) * 1024 * 1024 * 1024;
    const [hlsVideosBytes, classFilesBytes, rawRecordingsBytes] = await Promise.all([
      this.calculateBucketSizeBytes('hls-videos'),
      this.calculateBucketSizeBytes('class-files'),
      this.calculateBucketSizeBytes('raw-recordings'),
    ]);

    const breakdown: StorageBreakdown = {
      quotaBytes,
      totalUsedBytes: hlsVideosBytes + classFilesBytes + rawRecordingsBytes,
      hlsVideosBytes,
      classFilesBytes,
      rawRecordingsBytes,
    };

    await this.redis.set(
      this.STORAGE_CACHE_KEY,
      JSON.stringify(breakdown),
      'EX',
      this.STORAGE_CACHE_TTL_SEC,
    );
    return breakdown;
  }

  private async calculateBucketSizeBytes(bucket: string): Promise<number> {
    let totalBytes = 0;
    let continuationToken: string | undefined;
    try {
      do {
        const res = await this.s3.send(
          new ListObjectsV2Command({
            Bucket: bucket,
            ContinuationToken: continuationToken,
            MaxKeys: 1000,
          }),
        );
        for (const obj of res.Contents || []) {
          totalBytes += obj.Size || 0;
        }
        continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
      } while (continuationToken);
    } catch (err: any) {
      this.logger.warn(`Bucket size check failed for ${bucket}: ${err.message}`);
    }
    return totalBytes;
  }

  private async getDailyActivitySeries(fromDate: Date, toDate: Date) {
    const rows = await this.prisma.$queryRaw<
      Array<{ day: Date; sessions_held: bigint; active_students: bigint }>
    >`
      WITH days AS (
        SELECT generate_series(
          DATE_TRUNC('day', ${fromDate}::timestamptz),
          DATE_TRUNC('day', ${toDate}::timestamptz),
          INTERVAL '1 day'
        ) AS day
      ),
      session_stats AS (
        SELECT
          DATE_TRUNC('day', COALESCE(actual_started_at, scheduled_start_at)) AS day,
          COUNT(*) AS sessions_held
        FROM sessions
        WHERE status IN ('LIVE', 'ENDED')
          AND COALESCE(actual_started_at, scheduled_start_at) >= ${fromDate}::timestamptz
          AND COALESCE(actual_started_at, scheduled_start_at) <= ${toDate}::timestamptz
        GROUP BY 1
      ),
      student_stats AS (
        SELECT
          DATE_TRUNC('day', sp.joined_at) AS day,
          COUNT(DISTINCT sp.user_id) AS active_students
        FROM session_participants sp
        JOIN users u ON u.id = sp.user_id
        JOIN roles r ON r.id = u.role_id AND r.name = 'STUDENT'
        WHERE sp.joined_at >= ${fromDate}::timestamptz
          AND sp.joined_at <= ${toDate}::timestamptz
        GROUP BY 1
      )
      SELECT
        d.day,
        COALESCE(ss.sessions_held, 0)::bigint AS sessions_held,
        COALESCE(st.active_students, 0)::bigint AS active_students
      FROM days d
      LEFT JOIN session_stats ss ON ss.day = d.day
      LEFT JOIN student_stats st ON st.day = d.day
      ORDER BY d.day ASC
    `;

    return rows.map((r) => ({
      date: r.day.toISOString().slice(0, 10),
      sessionsHeld: Number(r.sessions_held),
      activeStudents: Number(r.active_students),
    }));
  }

  private async getTopStorageClasses(limit: number) {
    const rows = await this.prisma.$queryRaw<
      Array<{
        class_id: string;
        title: string;
        teacher_name: string;
        recordings_count: bigint;
        files_count: bigint;
        total_bytes: bigint;
      }>
    >`
      SELECT
        c.id AS class_id,
        c.title,
        CONCAT(u.first_name, ' ', u.last_name) AS teacher_name,
        COALESCE(rec.cnt, 0)::bigint AS recordings_count,
        COALESCE(fl.cnt, 0)::bigint AS files_count,
        (COALESCE(rec.bytes, 0) + COALESCE(fl.bytes, 0))::bigint AS total_bytes
      FROM classes c
      JOIN teachers t ON t.id = c.teacher_id
      JOIN users u ON u.id = t.user_id
      LEFT JOIN (
        SELECT class_id, COUNT(*) AS cnt, COALESCE(SUM(file_size_bytes), 0) AS bytes
        FROM recordings
        GROUP BY class_id
      ) rec ON rec.class_id = c.id
      LEFT JOIN (
        SELECT class_id, COUNT(*) AS cnt, COALESCE(SUM(size_bytes), 0) AS bytes
        FROM files
        WHERE deleted_at IS NULL
        GROUP BY class_id
      ) fl ON fl.class_id = c.id
      WHERE c.deleted_at IS NULL
      ORDER BY total_bytes DESC
      LIMIT ${limit}
    `;

    return rows.map((r) => ({
      classId: r.class_id,
      title: r.title,
      teacherName: r.teacher_name,
      recordingsCount: Number(r.recordings_count),
      filesCount: Number(r.files_count),
      totalBytes: Number(r.total_bytes),
    }));
  }

  private parseDateRange(fromStr?: string, toStr?: string) {
    const now = new Date();
    const toDate = toStr ? new Date(`${toStr}T23:59:59.999Z`) : now;
    const defaultFrom = new Date(toDate.getTime() - 30 * 24 * 60 * 60 * 1000);
    const fromDate = fromStr ? new Date(`${fromStr}T00:00:00.000Z`) : defaultFrom;

    if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
      throw new BadRequestException('فرمت تاریخ نامعتبر است');
    }
    if (fromDate > toDate) {
      throw new BadRequestException('تاریخ شروع نمی‌تواند بعد از تاریخ پایان باشد');
    }
    if (toDate.getTime() - fromDate.getTime() > 365 * 24 * 60 * 60 * 1000) {
      throw new BadRequestException('بازه گزارش‌گیری حداکثر ۳۶۵ روز است');
    }
    return { fromDate, toDate };
  }
}
