import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { PrismaService } from '../../prisma/prisma.service';
import { normalizeIranPhone } from '../../common/utils/phone.util';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async listTeachers(query: { page?: number; limit?: number; search?: string; status?: string }) {
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit || 20)));
    const skip = (page - 1) * limit;

    const where: any = { user: { deletedAt: null } };
    if (query.status && ['ACTIVE', 'SUSPENDED'].includes(query.status)) {
      where.user.status = query.status;
    }
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { specialty: { contains: q, mode: 'insensitive' } },
        { user: { firstName: { contains: q, mode: 'insensitive' } } },
        { user: { lastName: { contains: q, mode: 'insensitive' } } },
        { user: { phone: { contains: q } } },
        { user: { email: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.teacher.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              phone: true,
              email: true,
              firstName: true,
              lastName: true,
              status: true,
              lastLoginAt: true,
              createdAt: true,
            },
          },
          _count: { select: { classes: true, enrollments: true } },
        },
      }),
      this.prisma.teacher.count({ where }),
    ]);

    return {
      items: items.map((t) => ({
        id: t.id,
        userId: t.user.id,
        firstName: t.user.firstName,
        lastName: t.user.lastName,
        fullName: `${t.user.firstName} ${t.user.lastName}`,
        phone: t.user.phone,
        email: t.user.email,
        status: t.user.status,
        specialty: t.specialty,
        bio: t.bio,
        degree: t.degree,
        maxStudentsLimit: t.maxStudentsLimit,
        classesCount: t._count.classes,
        studentsCount: t._count.enrollments,
        createdAt: t.createdAt,
      })),
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async createTeacher(dto: {
    phone: string;
    email?: string;
    password: string;
    firstName: string;
    lastName: string;
    specialty?: string;
    bio?: string;
    degree?: string;
    maxStudentsLimit?: number;
  }) {
    const phone = normalizeIranPhone(dto.phone);
    const email = dto.email?.trim().toLowerCase() || undefined;

    if (!dto.password || dto.password.length < 6) {
      throw new BadRequestException('رمز عبور باید حداقل ۶ کاراکتر باشد');
    }

    const exists = await this.prisma.user.findFirst({
      where: {
        OR: [{ phone }, ...(email ? [{ email }] : [])],
      },
    });
    if (exists) {
      throw new ConflictException('کاربری با این شماره موبایل یا ایمیل قبلاً ثبت شده است');
    }

    const teacherRole = await this.prisma.role.findUniqueOrThrow({ where: { name: 'TEACHER' } });
    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });

    const user = await this.prisma.user.create({
      data: {
        roleId: teacherRole.id,
        phone,
        email,
        passwordHash,
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        status: 'ACTIVE',
        teacher: {
          create: {
            specialty: dto.specialty?.trim(),
            bio: dto.bio?.trim(),
            degree: dto.degree?.trim(),
            maxStudentsLimit: Number(dto.maxStudentsLimit || 500),
          },
        },
      },
      include: { teacher: true },
    });

    return {
      id: user.teacher!.id,
      userId: user.id,
      fullName: `${user.firstName} ${user.lastName}`,
      phone: user.phone,
      email: user.email,
      specialty: user.teacher!.specialty,
    };
  }

  async updateTeacher(
    teacherId: string,
    dto: {
      firstName?: string;
      lastName?: string;
      specialty?: string;
      bio?: string;
      degree?: string;
      maxStudentsLimit?: number;
      status?: 'ACTIVE' | 'SUSPENDED';
    },
  ) {
    const teacher = await this.prisma.teacher.findUnique({
      where: { id: teacherId },
      include: { user: true },
    });
    if (!teacher || teacher.user.deletedAt) {
      throw new NotFoundException('معلم مورد نظر یافت نشد');
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.firstName || dto.lastName || dto.status) {
        await tx.user.update({
          where: { id: teacher.userId },
          data: {
            ...(dto.firstName ? { firstName: dto.firstName.trim() } : {}),
            ...(dto.lastName ? { lastName: dto.lastName.trim() } : {}),
            ...(dto.status ? { status: dto.status } : {}),
          },
        });

        if (dto.status === 'SUSPENDED') {
          await tx.refreshToken.updateMany({
            where: { userId: teacher.userId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
      }

      return tx.teacher.update({
        where: { id: teacherId },
        data: {
          ...(dto.specialty !== undefined ? { specialty: dto.specialty } : {}),
          ...(dto.bio !== undefined ? { bio: dto.bio } : {}),
          ...(dto.degree !== undefined ? { degree: dto.degree } : {}),
          ...(dto.maxStudentsLimit !== undefined
            ? { maxStudentsLimit: Number(dto.maxStudentsLimit) }
            : {}),
        },
        include: { user: { select: { firstName: true, lastName: true, phone: true, status: true } } },
      });
    });
  }

  async deleteTeacher(teacherId: string) {
    const teacher = await this.prisma.teacher.findUnique({
      where: { id: teacherId },
      include: { _count: { select: { classes: { where: { isActive: true, deletedAt: null } } } } },
    });
    if (!teacher) throw new NotFoundException('معلم مورد نظر یافت نشد');

    if (teacher._count.classes > 0) {
      throw new BadRequestException('این معلم کلاس فعال دارد؛ ابتدا کلاس‌های او را غیرفعال کنید');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: teacher.userId },
        data: { deletedAt: new Date(), status: 'SUSPENDED' },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: teacher.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { deleted: true, teacherId };
  }

  async listStudents(query: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    teacherId?: string;
  }) {
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit || 15)));
    const skip = (page - 1) * limit;

    const where: any = { user: { deletedAt: null } };
    if (query.status && ['ACTIVE', 'SUSPENDED', 'PENDING_VERIFICATION'].includes(query.status)) {
      where.user.status = query.status;
    }
    if (query.teacherId) {
      where.enrollments = { some: { teacherId: query.teacherId } };
    }
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { user: { firstName: { contains: q, mode: 'insensitive' } } },
        { user: { lastName: { contains: q, mode: 'insensitive' } } },
        { user: { phone: { contains: q } } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.student.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              phone: true,
              status: true,
              lastLoginAt: true,
              createdAt: true,
            },
          },
          enrollments: {
            include: {
              subject: { select: { title: true } },
              class: { select: { title: true } },
              teacher: {
                include: { user: { select: { firstName: true, lastName: true } } },
              },
            },
          },
        },
      }),
      this.prisma.student.count({ where }),
    ]);

    return {
      items: items.map((s) => ({
        id: s.id,
        userId: s.user.id,
        fullName: `${s.user.firstName} ${s.user.lastName}`,
        phone: s.user.phone,
        status: s.user.status,
        lastLoginAt: s.user.lastLoginAt,
        createdAt: s.user.createdAt,
        enrollments: s.enrollments.map((e) => ({
          id: e.id,
          subjectTitle: e.subject.title,
          classTitle: e.class.title,
          teacherName: `${e.teacher.user.firstName} ${e.teacher.user.lastName}`,
          isLocked: e.isLocked,
          lockedAt: e.lockedAt,
        })),
      })),
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async updateStudentStatus(studentId: string, status: 'ACTIVE' | 'SUSPENDED') {
    const student = await this.prisma.student.findUnique({ where: { id: studentId } });
    if (!student) throw new NotFoundException('دانش‌آموز یافت نشد');

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: student.userId },
        data: { status },
      });

      if (status === 'SUSPENDED') {
        await tx.refreshToken.updateMany({
          where: { userId: student.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    });

    return { studentId, status };
  }

  async deleteStudent(studentId: string) {
    const student = await this.prisma.student.findUnique({ where: { id: studentId } });
    if (!student) throw new NotFoundException('دانش‌آموز یافت نشد');

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: student.userId },
        data: { deletedAt: new Date(), status: 'SUSPENDED' },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: student.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { deleted: true, studentId };
  }
}
