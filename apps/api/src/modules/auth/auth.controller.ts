import { Controller, Post, Get, Body, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { OtpService } from './otp.service';
import { RequestOtpDto, VerifyOtpDto, StaffLoginDto, CompleteStudentProfileDto } from './dto/auth.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser, RequestUser } from '../../common/decorators/current-user.decorator';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly otpService: OtpService,
  ) {}

  @Post('otp/request')
  async requestOtp(@Body() dto: RequestOtpDto, @Req() req: Request) {
    return this.otpService.requestOtp(dto.phone, req.ip || '127.0.0.1');
  }

  @Post('otp/verify')
  async verifyOtp(
    @Body() dto: VerifyOtpDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authService.verifyStudentOtp(
      dto.phone,
      dto.code,
      {
        firstName: dto.firstName,
        lastName: dto.lastName,
        nationalCode: dto.nationalCode,
        fatherName: dto.fatherName,
        birthDate: dto.birthDate,
        idNumber: dto.idNumber,
        city: dto.city,
        gradeLevel: dto.gradeLevel,
      },
      { ip: req.ip || '127.0.0.1', ua: req.headers['user-agent'] || '' },
      res,
    );
  }

  @Post('student/complete-profile')
  @UseGuards(JwtAuthGuard)
  async completeStudentProfile(
    @CurrentUser() user: RequestUser,
    @Body() dto: CompleteStudentProfileDto,
  ) {
    return this.authService.completeStudentProfile(user.userId, dto);
  }

  @Post('staff/login')
  async staffLogin(
    @Body() dto: StaffLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authService.loginStaff(
      dto.identifier,
      dto.password,
      { ip: req.ip || '127.0.0.1', ua: req.headers['user-agent'] || '' },
      res,
    );
  }

  @Post('refresh')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawToken = req.cookies?.refresh_token;
    return this.authService.rotateRefreshToken(
      rawToken,
      { ip: req.ip || '127.0.0.1', ua: req.headers['user-agent'] || '' },
      res,
    );
  }

  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.authService.logout(req.cookies?.refresh_token, res);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@CurrentUser() user: RequestUser) {
    return this.authService.getProfile(user.userId);
  }
}
