import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { MediasoupService } from '../webrtc/mediasoup.service';
import { RecorderService } from '../webrtc/recorder.service';

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediasoup: MediasoupService,
    private readonly recorder: RecorderService,
  ) {}

  async createSession(
    teacherUserId: string,
    classId: string,
    dto: {
      title: string;
      description?: string;
      scheduledStartAt?: string;
      autoRecord?: boolean;
      defaultMicAllowed?: boolean;
      defaultCamAllowed?: boolean;
    },
  ) {
    const cls = await this.prisma.class.findFirst({
      where: { id: classId, deletedAt: null, teacher: { userId: teacherUserId } },
    });
    if (!cls) throw new ForbiddenException('شما مالک این کلاس نیستید');

    const roomCode = crypto.randomBytes(12).toString('hex');
    return this.prisma.session.create({
      data: {
        classId,
        title: dto.title?.trim() || 'جلسه زنده جدید',
        description: dto.description?.trim(),
        roomCode,
        scheduledStartAt: dto.scheduledStartAt ? new Date(dto.scheduledStartAt) : new Date(),
        autoRecord: dto.autoRecord ?? true,
        defaultMicAllowed: dto.defaultMicAllowed ?? false,
        defaultCamAllowed: dto.defaultCamAllowed ?? false,
        status: 'SCHEDULED',
      },
    });
  }

  async startSession(teacherUserId: string, sessionId: string) {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: { class: { include: { teacher: true } } },
    });
    if (!session) throw new NotFoundException('جلسه یافت نشد');
    if (session.class.teacher.userId !== teacherUserId) {
      throw new ForbiddenException('فقط معلم کلاس می‌تواند جلسه را شروع کند');
    }
    if (session.status === 'ENDED') {
      throw new BadRequestException('این جلسه قبلاً پایان یافته است');
    }

    await this.mediasoup.getOrCreateRouter(session.id);

    return this.prisma.session.update({
      where: { id: sessionId },
      data: { status: 'LIVE', actualStartedAt: session.actualStartedAt || new Date() },
    });
  }

  async endSession(teacherUserId: string, sessionId: string) {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: { class: { include: { teacher: true } } },
    });
    if (!session) throw new NotFoundException('جلسه یافت نشد');
    if (session.class.teacher.userId !== teacherUserId) {
      throw new ForbiddenException('فقط معلم کلاس می‌تواند جلسه را پایان دهد');
    }

    // ابتدا ضبط متوقف و در پس‌زمینه آپلود می‌شود؛ بستن اتاق بعد از خروج FFmpeg انجام می‌گیرد
    await this.recorder.stopAndEnqueueRecording(session.id, () => {
      this.mediasoup.closeRoom(session.id);
    });

    await this.prisma.sessionParticipant.updateMany({
      where: { sessionId: session.id, leftAt: null },
      data: { leftAt: new Date() },
    });

    return this.prisma.session.update({
      where: { id: sessionId },
      data: { status: 'ENDED', actualEndedAt: new Date() },
    });
  }

  async getSessionMeta(sessionId: string, user: { userId: string; role: string }) {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: {
        class: {
          include: {
            teacher: { include: { user: { select: { id: true, firstName: true, lastName: true } } } },
          },
        },
      },
    });
    if (!session) throw new NotFoundException('جلسه یافت نشد');

    const isOwner = session.class.teacher.user.id === user.userId;
    if (!isOwner && user.role === 'STUDENT') {
      const enr = await this.prisma.enrollment.findFirst({
        where: { classId: session.classId, student: { userId: user.userId } },
      });
      if (!enr) throw new ForbiddenException('شما در این کلاس ثبت‌نام نکرده‌اید');
    }

    return {
      id: session.id,
      classId: session.classId,
      title: session.title,
      status: session.status,
      autoRecord: session.autoRecord,
      classTitle: session.class.title,
      teacherName: `${session.class.teacher.user.firstName} ${session.class.teacher.user.lastName}`,
    };
  }
}
