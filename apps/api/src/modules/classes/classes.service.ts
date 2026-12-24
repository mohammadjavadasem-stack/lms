import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ClassesService {
  constructor(private readonly prisma: PrismaService) {}

  async listAllForAdmin(query: { teacherId?: string; subjectId?: string; isActive?: string }) {
    const where: any = { deletedAt: null };
    if (query.teacherId) where.teacherId = query.teacherId;
    if (query.subjectId) where.subjectId = query.subjectId;
    if (query.isActive !== undefined) where.isActive = query.isActive === 'true';

    const rows = await this.prisma.class.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        subject: { select: { id: true, title: true } },
        teacher: { include: { user: { select: { firstName: true, lastName: true } } } },
        _count: {
          select: { enrollments: true, sessions: true, recordings: true, files: true },
        },
      },
    });

    return rows.map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      isActive: c.isActive,
      maxCapacity: c.maxCapacity,
      scheduleInfo: c.scheduleInfo,
      subject: c.subject,
      teacherName: `${c.teacher.user.firstName} ${c.teacher.user.lastName}`,
      studentsCount: c._count.enrollments,
      sessionsCount: c._count.sessions,
      recordingsCount: c._count.recordings,
      filesCount: c._count.files,
      createdAt: c.createdAt,
    }));
  }

  async listTeacherClasses(teacherUserId: string) {
    const teacher = await this.prisma.teacher.findUnique({ where: { userId: teacherUserId } });
    if (!teacher) throw new NotFoundException('پروفایل معلم یافت نشد');

    const rows = await this.prisma.class.findMany({
      where: { teacherId: teacher.id, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: {
        subject: { select: { id: true, title: true } },
        sessions: {
          orderBy: { scheduledStartAt: 'desc' },
          take: 5,
        },
        _count: {
          select: { enrollments: true, recordings: true, files: true, exams: true },
        },
      },
    });

    return rows.map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      scheduleInfo: c.scheduleInfo,
      maxCapacity: c.maxCapacity,
      isActive: c.isActive,
      subject: c.subject,
      recentSessions: c.sessions,
      studentsCount: c._count.enrollments,
      recordingsCount: c._count.recordings,
      filesCount: c._count.files,
      examsCount: c._count.exams,
      createdAt: c.createdAt,
    }));
  }

  async createTeacherClass(
    teacherUserId: string,
    dto: {
      subjectId: string;
      title: string;
      description?: string;
      scheduleInfo?: Record<string, any>;
      maxCapacity?: number;
    },
  ) {
    const teacher = await this.prisma.teacher.findUnique({ where: { userId: teacherUserId } });
    if (!teacher) throw new NotFoundException('پروفایل معلم یافت نشد');
    if (!dto.title?.trim() || !dto.subjectId) {
      throw new BadRequestException('عنوان کلاس و درس الزامی است');
    }

    return this.prisma.class.create({
      data: {
        teacherId: teacher.id,
        subjectId: dto.subjectId,
        title: dto.title.trim(),
        description: dto.description?.trim(),
        scheduleInfo: dto.scheduleInfo || {},
        maxCapacity: Number(dto.maxCapacity || 100),
      },
      include: { subject: true },
    });
  }

  async updateTeacherClass(
    teacherUserId: string,
    classId: string,
    dto: {
      title?: string;
      description?: string;
      scheduleInfo?: Record<string, any>;
      maxCapacity?: number;
      isActive?: boolean;
    },
  ) {
    const cls = await this.prisma.class.findFirst({
      where: { id: classId, deletedAt: null, teacher: { userId: teacherUserId } },
    });
    if (!cls) throw new ForbiddenException('دسترسی به این کلاس ندارید');

    return this.prisma.class.update({
      where: { id: classId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.scheduleInfo !== undefined ? { scheduleInfo: dto.scheduleInfo } : {}),
        ...(dto.maxCapacity !== undefined ? { maxCapacity: Number(dto.maxCapacity) } : {}),
        ...(dto.isActive !== undefined ? { isActive: Boolean(dto.isActive) } : {}),
      },
    });
  }

  async getClassStudentsForTeacher(teacherUserId: string, classId: string) {
    const cls = await this.prisma.class.findFirst({
      where: { id: classId, teacher: { userId: teacherUserId } },
    });
    if (!cls) throw new ForbiddenException('دسترسی به لیست دانش‌آموزان این کلاس ندارید');

    const enrollments = await this.prisma.enrollment.findMany({
      where: { classId },
      orderBy: { enrolledAt: 'desc' },
      include: {
        student: {
          include: {
            user: {
              select: { id: true, firstName: true, lastName: true, phone: true, status: true },
            },
          },
        },
      },
    });

    return enrollments.map((e) => ({
      enrollmentId: e.id,
      studentId: e.studentId,
      userId: e.student.user.id,
      fullName: `${e.student.user.firstName} ${e.student.user.lastName}`,
      phone: e.student.user.phone,
      status: e.student.user.status,
      enrolledAt: e.enrolledAt,
    }));
  }

  async browseCatalogForStudent(
    studentUserId: string,
    query: { subjectId?: string; search?: string },
  ) {
    const [student, lockSetting] = await Promise.all([
      this.prisma.student.findUnique({
        where: { userId: studentUserId },
        include: {
          enrollments: {
            include: {
              teacher: { include: { user: { select: { firstName: true, lastName: true } } } },
            },
          },
          lockedTeacher: { include: { user: { select: { firstName: true, lastName: true } } } },
        },
      }),
      this.prisma.siteSetting.findUnique({ where: { key: 'teacher_lock_mode' } }),
    ]);

    const lockMode = (lockSetting?.valueJson as string) ?? 'PER_SUBJECT';

    const where: any = {
      isActive: true,
      deletedAt: null,
      teacher: { user: { status: 'ACTIVE', deletedAt: null } },
    };
    if (query.subjectId) where.subjectId = query.subjectId;
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { teacher: { user: { firstName: { contains: q, mode: 'insensitive' } } } },
        { teacher: { user: { lastName: { contains: q, mode: 'insensitive' } } } },
      ];
    }

    const classes = await this.prisma.class.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        subject: { select: { id: true, title: true } },
        teacher: {
          include: { user: { select: { firstName: true, lastName: true } } },
        },
        _count: { select: { enrollments: true } },
      },
    });

    const enrollments = student?.enrollments || [];

    return classes.map((c) => {
      let lockStatus: 'AVAILABLE' | 'LOCKED_TO_THIS' | 'LOCKED_TO_OTHER' = 'AVAILABLE';
      let lockedTeacherName: string | null = null;

      const sameClassEnr = enrollments.find((e) => e.classId === c.id);
      const sameSubjectEnr = enrollments.find((e) => e.subjectId === c.subjectId);

      if (sameClassEnr) {
        lockStatus = 'LOCKED_TO_THIS';
      } else if (
        lockMode === 'GLOBAL_SINGLE_TEACHER' &&
        student?.lockedTeacherId &&
        student.lockedTeacherId !== c.teacherId
      ) {
        lockStatus = 'LOCKED_TO_OTHER';
        lockedTeacherName = student.lockedTeacher
          ? `${student.lockedTeacher.user.firstName} ${student.lockedTeacher.user.lastName}`
          : null;
      } else if (sameSubjectEnr) {
        lockStatus = 'LOCKED_TO_OTHER';
        lockedTeacherName = `${sameSubjectEnr.teacher.user.firstName} ${sameSubjectEnr.teacher.user.lastName}`;
      }

      return {
        id: c.id,
        title: c.title,
        description: c.description,
        maxCapacity: c.maxCapacity,
        enrolledCount: c._count.enrollments,
        scheduleInfo: c.scheduleInfo,
        subject: c.subject,
        teacher: {
          id: c.teacher.id,
          specialty: c.teacher.specialty,
          bio: c.teacher.bio,
          fullName: `${c.teacher.user.firstName} ${c.teacher.user.lastName}`,
        },
        lockStatus,
        lockedTeacherName,
      };
    });
  }
}
