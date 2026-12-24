import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Response } from 'express';
import * as crypto from 'crypto';
import * as argon2 from 'argon2';
import { PrismaService } from '../../prisma/prisma.service';
import { OtpService } from './otp.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly otpService: OtpService,
  ) {}

  async loginStaff(
    identifier: string,
    password: string,
    meta: { ip: string; ua: string },
    res: Response,
  ) {
    const cleanId = identifier.trim();
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: cleanId.toLowerCase() }, { phone: cleanId }],
        deletedAt: null,
      },
      include: { role: true },
    });

    if (!user || !user.passwordHash || user.role.name === 'STUDENT') {
      throw new UnauthorizedException('اطلاعات ورود نادرست است');
    }
    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedException('حساب کاربری شما غیرفعال است');
    }

    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) throw new UnauthorizedException('اطلاعات ورود نادرست است');

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return this.issueSessionTokens(user, meta, res);
  }

  async verifyStudentOtp(
    phone: string,
    code: string,
    profile: {
      firstName?: string;
      lastName?: string;
      nationalCode?: string;
      fatherName?: string;
      birthDate?: string;
      idNumber?: string;
      city?: string;
      gradeLevel?: string;
    },
    meta: { ip: string; ua: string },
    res: Response,
  ) {
    const { user, isNewUser, needsProfileCompletion } =
      await this.otpService.verifyOtpAndGetStudent(phone, code, profile);
    const session = await this.issueSessionTokens(user, meta, res);
    return { ...session, isNewUser, needsProfileCompletion };
  }

  async completeStudentProfile(
    userId: string,
    dto: {
      firstName: string;
      lastName: string;
      fatherName: string;
      nationalCode: string;
      idNumber: string;
      birthDate: string;
      city?: string;
      gradeLevel?: string;
    },
  ) {
    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        student: {
          upsert: {
            create: {
              fatherName: dto.fatherName.trim(),
              nationalCode: dto.nationalCode.trim(),
              idNumber: dto.idNumber.trim(),
              birthDate: dto.birthDate.trim(),
              city: dto.city?.trim() || null,
              gradeLevel: dto.gradeLevel?.trim() || null,
            },
            update: {
              fatherName: dto.fatherName.trim(),
              nationalCode: dto.nationalCode.trim(),
              idNumber: dto.idNumber.trim(),
              birthDate: dto.birthDate.trim(),
              city: dto.city?.trim() || null,
              gradeLevel: dto.gradeLevel?.trim() || null,
            },
          },
        },
      },
      include: { role: true, student: true },
    });

    return {
      user: {
        id: updatedUser.id,
        fullName: `${updatedUser.firstName} ${updatedUser.lastName}`,
        phone: updatedUser.phone,
        role: updatedUser.role.name,
      },
      student: updatedUser.student,
    };
  }

  async issueSessionTokens(user: any, meta: { ip: string; ua: string }, res: Response) {
    const payload = {
      sub: user.id,
      role: user.role.name,
      roleId: user.roleId,
      fullName: `${user.firstName} ${user.lastName}`,
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      algorithm: 'RS256',
      expiresIn: '15m',
    });

    const edgeRoleToken = await this.jwtService.signAsync(
      { sub: user.id, role: user.role.name },
      { algorithm: 'RS256', expiresIn: '7d' },
    );

    const rawRefreshToken = crypto.randomBytes(64).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawRefreshToken).digest('hex');

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        ipAddress: meta.ip || '127.0.0.1',
        userAgent: meta.ua || '',
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    const isProd = process.env.NODE_ENV === 'production';

    res.cookie('refresh_token', rawRefreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'strict',
      path: '/api/v1/auth',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.cookie('auth_edge_token', edgeRoleToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return {
      accessToken,
      user: {
        id: user.id,
        fullName: `${user.firstName} ${user.lastName}`,
        phone: user.phone,
        role: user.role.name,
      },
    };
  }

  async rotateRefreshToken(rawToken: string, meta: { ip: string; ua: string }, res: Response) {
    if (!rawToken) throw new UnauthorizedException('نشست منقضی شده است');

    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: { include: { role: true } } },
    });

    if (!existing) throw new UnauthorizedException('توکن نامعتبر است');

    if (existing.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('فعالیت مشکوک شناسایی شد؛ مجدداً وارد شوید');
    }

    if (existing.expiresAt < new Date() || existing.user.status !== 'ACTIVE' || existing.user.deletedAt) {
      throw new UnauthorizedException('نشست منقضی شده است');
    }

    await this.prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    return this.issueSessionTokens(existing.user, meta, res);
  }

  async logout(rawRefreshToken: string | undefined, res: Response) {
    if (rawRefreshToken) {
      const tokenHash = crypto.createHash('sha256').update(rawRefreshToken).digest('hex');
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    res.clearCookie('refresh_token', { path: '/api/v1/auth' });
    res.clearCookie('auth_edge_token', { path: '/' });
    return { loggedOut: true };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
        teacher: true,
        student: true,
      },
    });

    return {
      id: user.id,
      phone: user.phone,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      fullName: `${user.firstName} ${user.lastName}`,
      role: user.role.name,
      permissions: user.role.permissions.map((rp) => rp.permission.code),
      teacher: user.teacher,
      student: user.student,
    };
  }
}
