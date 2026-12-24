import { Injectable, ForbiddenException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('notifications') private readonly notifQueue: Queue,
  ) {}

  async notifyClassStudents(
    teacherUserId: string,
    classId: string,
    dto: { title: string; body: string; channels?: Array<'IN_APP' | 'SMS' | 'EMAIL'> },
  ) {
    const cls = await this.prisma.class.findFirst({
      where: { id: classId, teacher: { userId: teacherUserId } },
      include: {
        enrollments: {
          include: {
            student: { include: { user: { select: { id: true, phone: true, email: true } } } },
          },
        },
      },
    });
    if (!cls) throw new ForbiddenException('دسترسی به این کلاس ندارید');

    const channels = dto.channels?.length ? dto.channels : ['IN_APP'];
    const recipients = cls.enrollments.map((e) => e.student.user);

    if (recipients.length === 0) {
      return { sentCount: 0, message: 'دانش‌آموزی در این کلاس ثبت‌نام نکرده است' };
    }

    if (channels.includes('IN_APP')) {
      await this.prisma.notification.createMany({
        data: recipients.map((r) => ({
          senderId: teacherUserId,
          recipientId: r.id,
          classId,
          channel: 'IN_APP',
          title: dto.title.trim(),
          body: dto.body.trim(),
          sentAt: new Date(),
        })),
      });
    }

    for (const channel of channels.filter((c) => c !== 'IN_APP')) {
      await this.notifQueue.add('dispatch-notification', {
        channel,
        title: dto.title.trim(),
        body: dto.body.trim(),
        recipients: recipients.map((r) => ({ id: r.id, phone: r.phone, email: r.email })),
      });
    }

    return { sentCount: recipients.length, channels };
  }

  async listForUser(userId: string, unreadOnly?: boolean) {
    return this.prisma.notification.findMany({
      where: {
        recipientId: userId,
        ...(unreadOnly ? { isRead: false } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markAsRead(userId: string, notificationId: string) {
    await this.prisma.notification.updateMany({
      where: { id: notificationId, recipientId: userId },
      data: { isRead: true },
    });
    return { read: true };
  }
}
