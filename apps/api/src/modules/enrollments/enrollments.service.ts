import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class EnrollmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async enrollAndLockTeacher(userId: string, classId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const lockedStudents = await tx.$queryRaw<
          Array<{ id: string; locked_teacher_id: string | null }>
        >`
          SELECT id, locked_teacher_id
          FROM students
          WHERE user_id = ${userId}::uuid
          FOR UPDATE
        `;

        if (lockedStudents.length === 0) {
          throw new NotFoundException('پروفایل دانش‌آموز یافت نشد');
        }
        const student = lockedStudents[0];

        const targetClass = await tx.class.findUnique({
          where: { id: classId, deletedAt: null },
          include: {
            teacher: { include: { user: true } },
            subject: true,
            _count: { select: { enrollments: true } },
          },
        });

        if (!targetClass || !targetClass.isActive || targetClass.teacher.user.status !== 'ACTIVE') {
          throw new NotFoundException('کلاس یا استاد انتخاب‌شده در دسترس نیست');
        }

        if (targetClass._count.enrollments >= targetClass.maxCapacity) {
          throw new BadRequestException('ظرفیت این کلاس تکمیل شده است');
        }

        const lockSetting = await tx.siteSetting.findUnique({
          where: { key: 'teacher_lock_mode' },
        });
        const lockMode = (lockSetting?.valueJson as string) ?? 'PER_SUBJECT';

        if (lockMode === 'GLOBAL_SINGLE_TEACHER') {
          if (student.locked_teacher_id && student.locked_teacher_id !== targetClass.teacherId) {
            throw new ConflictException(
              'شما قبلاً معلم خود را انتخاب کرده‌اید و امکان تغییر معلم وجود ندارد.',
            );
          }
        }

        const existingSubjectLock = await tx.enrollment.findUnique({
          where: {
            studentId_subjectId: {
              studentId: student.id,
              subjectId: targetClass.subjectId,
            },
          },
          include: { teacher: { include: { user: true } } },
        });

        if (existingSubjectLock) {
          const teacherName = `${existingSubjectLock.teacher.user.firstName} ${existingSubjectLock.teacher.user.lastName}`;
          throw new ConflictException(
            `انتخاب شما برای درس «${targetClass.subject.title}» قبلاً روی استاد «${teacherName}» قفل شده است و قابل تغییر نیست.`,
          );
        }

        try {
          const enrollment = await tx.enrollment.create({
            data: {
              studentId: student.id,
              classId: targetClass.id,
              teacherId: targetClass.teacherId,
              subjectId: targetClass.subjectId,
              isLocked: true,
              lockedAt: new Date(),
            },
            include: {
              class: true,
              subject: true,
              teacher: { include: { user: { select: { firstName: true, lastName: true } } } },
            },
          });

          if (lockMode === 'GLOBAL_SINGLE_TEACHER' && !student.locked_teacher_id) {
            await tx.student.update({
              where: { id: student.id },
              data: { lockedTeacherId: targetClass.teacherId, lockedAt: new Date() },
            });
          }

          return {
            message: 'ثبت‌نام با موفقیت انجام شد و انتخاب معلم شما قفل گردید.',
            enrollment,
          };
        } catch (err) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
            throw new ConflictException('انتخاب شما برای این درس قبلاً ثبت و قفل شده است.');
          }
          throw err;
        }
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 10000 },
    );
  }

  async getStudentMyClasses(userId: string) {
    const student = await this.prisma.student.findUnique({ where: { userId } });
    if (!student) return [];

    const enrollments = await this.prisma.enrollment.findMany({
      where: { studentId: student.id },
      orderBy: { enrolledAt: 'desc' },
      include: {
        subject: { select: { id: true, title: true } },
        teacher: {
          include: { user: { select: { firstName: true, lastName: true, avatarUrl: true } } },
        },
        class: {
          include: {
            sessions: {
              where: { status: { not: 'CANCELLED' } },
              orderBy: { scheduledStartAt: 'asc' },
              include: {
                recordings: {
                  where: { status: 'READY', isPublished: true },
                  orderBy: { createdAt: 'asc' },
                  select: {
                    id: true,
                    sessionId: true,
                    title: true,
                    durationSeconds: true,
                    createdAt: true,
                  },
                },
                files: {
                  where: { deletedAt: null },
                  orderBy: { createdAt: 'desc' },
                  select: {
                    id: true,
                    sessionId: true,
                    recordingId: true,
                    originalName: true,
                    fileExtension: true,
                    sizeBytes: true,
                    createdAt: true,
                  },
                },
              },
            },
            recordings: {
              where: { status: 'READY', isPublished: true },
              orderBy: { createdAt: 'asc' },
              select: {
                id: true,
                sessionId: true,
                title: true,
                durationSeconds: true,
                createdAt: true,
                files: {
                  where: { deletedAt: null },
                  orderBy: { createdAt: 'desc' },
                  select: {
                    id: true,
                    sessionId: true,
                    recordingId: true,
                    originalName: true,
                    fileExtension: true,
                    sizeBytes: true,
                    createdAt: true,
                  },
                },
              },
            },
            files: {
              where: { deletedAt: null },
              orderBy: { createdAt: 'desc' },
              select: {
                id: true,
                sessionId: true,
                recordingId: true,
                originalName: true,
                fileExtension: true,
                sizeBytes: true,
                createdAt: true,
              },
            },
            exams: {
              where: { isPublished: true },
              orderBy: { startsAt: 'desc' },
              include: {
                attempts: {
                  where: { studentId: student.id },
                  select: { status: true, obtainedScore: true },
                },
              },
            },
          },
        },
      },
    });

    return enrollments.map((e) => ({
      enrollmentId: e.id,
      classId: e.classId,
      title: e.class.title,
      description: e.class.description,
      scheduleInfo: e.class.scheduleInfo,
      subject: e.subject,
      teacherName: `${e.teacher.user.firstName} ${e.teacher.user.lastName}`,
      teacherAvatarUrl: e.teacher.user.avatarUrl,
      lockedAt: e.lockedAt,
      liveSessions: e.class.sessions.filter((s) => s.status === 'LIVE'),
      upcomingSessions: e.class.sessions.filter((s) => s.status === 'SCHEDULED'),
      sessions: e.class.sessions,
      recordings: e.class.recordings,
      files: e.class.files,
      exams: e.class.exams.map((ex) => ({
        id: ex.id,
        title: ex.title,
        durationMinutes: ex.durationMinutes,
        totalScore: Number(ex.totalScore),
        startsAt: ex.startsAt,
        endsAt: ex.endsAt,
        attempt: ex.attempts[0]
          ? {
              status: ex.attempts[0].status,
              obtainedScore:
                ex.attempts[0].obtainedScore !== null
                  ? Number(ex.attempts[0].obtainedScore)
                  : null,
            }
          : null,
      })),
    }));
  }

  async adminUnlockAndRemoveEnrollment(
    adminUserId: string,
    enrollmentId: string,
    reason: string,
  ) {
    if (!reason || reason.trim().length < 10) {
      throw new BadRequestException('ثبت دلیل دقیق (حداقل ۱۰ کاراکتر) برای باز کردن قفل الزامی است');
    }

    return this.prisma.$transaction(async (tx) => {
      const enrollment = await tx.enrollment.findUnique({ where: { id: enrollmentId } });
      if (!enrollment) throw new NotFoundException('ثبت‌نام مورد نظر یافت نشد');

      await tx.enrollment.update({
        where: { id: enrollmentId },
        data: {
          isLocked: false,
          unlockedByAdmin: adminUserId,
          unlockReason: reason.trim(),
        },
      });

      await tx.enrollment.delete({ where: { id: enrollmentId } });

      const remaining = await tx.enrollment.count({
        where: { studentId: enrollment.studentId },
      });
      if (remaining === 0) {
        await tx.student.update({
          where: { id: enrollment.studentId },
          data: { lockedTeacherId: null, lockedAt: null },
        });
      }

      return { unlocked: true, studentId: enrollment.studentId };
    });
  }
}
