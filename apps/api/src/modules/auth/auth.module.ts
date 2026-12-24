import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { OtpService } from './otp.service';
import { KavenegarSmsProvider } from './sms-kavenegar.provider';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      useFactory: () => ({
        privateKey: Buffer.from(process.env.JWT_PRIVATE_KEY_BASE64 || '', 'base64').toString('utf-8'),
        publicKey: Buffer.from(process.env.JWT_PUBLIC_KEY_BASE64 || '', 'base64').toString('utf-8'),
        signOptions: { algorithm: 'RS256', expiresIn: '15m' },
        verifyOptions: { algorithms: ['RS256'] },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, OtpService, KavenegarSmsProvider, JwtStrategy],
  exports: [JwtModule, AuthService],
})
export class AuthModule {}
