import {
  Injectable,
  HttpException,
  HttpStatus,
  UnauthorizedException,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import * as crypto from 'crypto';
import Redis from 'ioredis';
import { PrismaService } from '../../prisma/prisma.service';
import { REDIS_CLIENT } from '../../common/redis/redis.module';
import { KavenegarSmsProvider } from './sms-kavenegar.provider';
import { normalizeIranPhone } from '../../common/utils/phone.util';

@Injectable()
export class OtpService {
  private readonly OTP_TTL_SECONDS = 120;
  private readonly COOLDOWN_SECONDS = 60;
  private readonly MAX_VERIFY_ATTEMPTS = 5;

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly prisma: PrismaService,
    private readonly smsProvider: KavenegarSmsProvider,
  ) {}

  private hashOtp(phone: string, code: string): string {
    return crypto
      .createHmac('sha256', process.env.OTP_SECRET_PEPPER || 'fallback-pepper')
      .update(`${phone}:${code}`)
      .digest('hex');
  }

  async requestOtp(rawPhone: string, ipAddress: string) {
    const phone = normalizeIranPhone(rawPhone);

    const cooldownKey = `otp:cooldown:${phone}`;
    const ttlLeft = await this.redis.ttl(cooldownKey);
    if (ttlLeft > 0) {
      throw new HttpException(
        `لطفاً ${ttlLeft} ثانیه دیگر برای درخواست کد جدید صبر کنید`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const rateKey = `otp:rate:${phone}`;
    const requestCount = await this.redis.incr(rateKey);
    if (requestCount === 1) await this.redis.expire(rateKey, 900);
    if (requestCount > 5) {
      throw new HttpException(
        'تعداد درخواست‌های پیامک شما بیش از حد مجاز است. ۱۵ دقیقه دیگر تلاش کنید.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = crypto.randomInt(100000, 1000000).toString();
    const codeHash = this.hashOtp(phone, code);

    const otpRedisKey = `otp:data:${phone}`;
    await this.redis
      .multi()
      .hset(otpRedisKey, { hash: codeHash, attempts: '0' })
      .expire(otpRedisKey, this.OTP_TTL_SECONDS)
      .set(cooldownKey, '1', 'EX', this.COOLDOWN_SECONDS)
      .exec();

    await this.prisma.otpCode.create({
      data: {
        phone,
        codeHash,
        purpose: 'LOGIN',
        ipAddress: ipAddress || '127.0.0.1',
        expiresAt: new Date(Date.now() + this.OTP_TTL_SECONDS * 1000),
      },
    });

    await this.smsProvider.sendOtp(phone, code);

    return {
      message: 'کد تایید به شماره موبایل شما ارسال شد',
      expiresIn: this.OTP_TTL_SECONDS,
      resendAfter: this.COOLDOWN_SECONDS,
    };
  }

  async verifyOtpAndGetStudent(
    rawPhone: string,
    code: string,
    profile?: {
      firstName?: string;
      lastName?: string;
      nationalCode?: string;
      fatherName?: string;
      birthDate?: string;
      idNumber?: string;
      city?: string;
      gradeLevel?: string;
    },
  ) {
    const phone = normalizeIranPhone(rawPhone);
    if (!/^\d{6}$/.test(code)) {
      throw new BadRequestException('کد تایید باید ۶ رقم باشد');
    }

    const otpRedisKey = `otp:data:${phone}`;
    const stored = await this.redis.hgetall(otpRedisKey);
    if (!stored || !stored.hash) {
      throw new UnauthorizedException('کد تایید منقضی شده یا نامعتبر است');
    }

    const attempts = Number(stored.attempts || 0) + 1;
    if (attempts > this.MAX_VERIFY_ATTEMPTS) {
      await this.redis.del(otpRedisKey);
      throw new UnauthorizedException('تعداد تلاش‌های اشتباه بیش از حد مجاز بود');
    }

    const incomingHash = this.hashOtp(phone, code);
    const isMatch = crypto.timingSafeEqual(
      Buffer.from(stored.hash, 'hex'),
      Buffer.from(incomingHash, 'hex'),
    );

    if (!isMatch) {
      await this.redis.hset(otpRedisKey, 'attempts', String(attempts));
      throw new UnauthorizedException('کد تایید وارد شده نادرست است');
    }

    await this.redis.del(otpRedisKey);
    await this.prisma.otpCode.updateMany({
      where: { phone, codeHash: stored.hash, isUsed: false },
      data: { isUsed: true },
    });

    let user = await this.prisma.user.findUnique({
      where: { phone },
      include: { role: true, student: true },
    });

    let isNewUser = false;
    if (!user) {
      const studentRole = await this.prisma.role.findUniqueOrThrow({
        where: { name: 'STUDENT' },
      });

      user = await this.prisma.user.create({
        data: {
          phone,
          roleId: studentRole.id,
          firstName: profile?.firstName?.trim() || 'دانش‌آموز',
          lastName: profile?.lastName?.trim() || 'جدید',
          status: 'ACTIVE',
          lastLoginAt: new Date(),
          student: {
            create: {
              nationalCode: profile?.nationalCode?.trim() || null,
              fatherName: profile?.fatherName?.trim() || null,
              birthDate: profile?.birthDate?.trim() || null,
              idNumber: profile?.idNumber?.trim() || null,
              city: profile?.city?.trim() || null,
              gradeLevel: profile?.gradeLevel?.trim() || null,
            },
          },
        },
        include: { role: true, student: true },
      });
      isNewUser = true;
    } else {
      if (user.status === 'SUSPENDED' || user.deletedAt) {
        throw new UnauthorizedException('حساب کاربری شما غیرفعال شده است');
      }
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: new Date(),
          ...(profile?.firstName?.trim() ? { firstName: profile.firstName.trim() } : {}),
          ...(profile?.lastName?.trim() ? { lastName: profile.lastName.trim() } : {}),
        },
      });
      if (
        user.student &&
        (profile?.nationalCode ||
          profile?.fatherName ||
          profile?.birthDate ||
          profile?.idNumber ||
          profile?.city ||
          profile?.gradeLevel)
      ) {
        user.student = await this.prisma.student.update({
          where: { id: user.student.id },
          data: {
            ...(profile.nationalCode?.trim() ? { nationalCode: profile.nationalCode.trim() } : {}),
            ...(profile.fatherName?.trim() ? { fatherName: profile.fatherName.trim() } : {}),
            ...(profile.birthDate?.trim() ? { birthDate: profile.birthDate.trim() } : {}),
            ...(profile.idNumber?.trim() ? { idNumber: profile.idNumber.trim() } : {}),
            ...(profile.city?.trim() ? { city: profile.city.trim() } : {}),
            ...(profile.gradeLevel?.trim() ? { gradeLevel: profile.gradeLevel.trim() } : {}),
          },
        });
      }
    }

    const needsProfileCompletion =
      !user.student?.nationalCode ||
      !user.student?.fatherName ||
      !user.student?.birthDate ||
      !user.student?.idNumber;

    return { user, isNewUser, needsProfileCompletion };
  }
}
