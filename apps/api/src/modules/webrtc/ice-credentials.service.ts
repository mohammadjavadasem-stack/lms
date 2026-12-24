import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';

@Injectable()
export class IceCredentialsService {
  generateTurnCredentials(userId: string, ttlSeconds = 7200) {
    const turnDomain = process.env.TURN_DOMAIN;
    const secret = process.env.TURN_SHARED_SECRET;

    // در محیط لوکال که سرور TURN اختصاصی بالا نیست، از STUN عمومی استفاده می‌شود
    if (!turnDomain || turnDomain === 'localhost' || !secret) {
      return [{ urls: ['stun:stun.l.google.com:19302'] }];
    }

    const unixTimestamp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const username = `${unixTimestamp}:${userId}`;
    const credential = crypto.createHmac('sha1', secret).update(username).digest('base64');

    return [
      { urls: [`stun:${turnDomain}:3478`] },
      {
        urls: [
          `turn:${turnDomain}:3478?transport=udp`,
          `turn:${turnDomain}:3478?transport=tcp`,
          `turns:${turnDomain}:5349?transport=tcp`,
        ],
        username,
        credential,
      },
    ];
  }
}
