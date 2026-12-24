import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { RequestUser } from '../../../common/decorators/current-user.decorator';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    const publicKeyPem = Buffer.from(
      process.env.JWT_PUBLIC_KEY_BASE64 || '',
      'base64',
    ).toString('utf-8');

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: publicKeyPem,
      algorithms: ['RS256'],
    });
  }

  async validate(payload: any): Promise<RequestUser> {
    return {
      userId: payload.sub,
      role: payload.role,
      roleId: payload.roleId,
      fullName: payload.fullName,
    };
  }
}
