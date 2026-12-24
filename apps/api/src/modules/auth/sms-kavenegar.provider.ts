import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

@Injectable()
export class KavenegarSmsProvider {
  private readonly logger = new Logger(KavenegarSmsProvider.name);

  async sendOtp(phone: string, code: string): Promise<void> {
    if (process.env.SMS_MOCK === 'true' || process.env.NODE_ENV !== 'production') {
      this.logger.warn(`[DEV SMS MOCK] Phone: ${phone} | OTP Code: ${code}`);
      if (process.env.SMS_MOCK === 'true') return;
    }

    const apiKey = process.env.KAVENEGAR_API_KEY;
    const template = process.env.KAVENEGAR_OTP_TEMPLATE || 'lms-verify';
    if (!apiKey) {
      throw new ServiceUnavailableException('کلید سرویس پیامک تنظیم نشده است');
    }

    const url = `https://api.kavenegar.com/v1/${apiKey}/verify/lookup.json`;
    const body = new URLSearchParams({ receptor: phone, token: code, template });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok || data?.return?.status !== 200) {
        this.logger.error(`Kavenegar error: ${JSON.stringify(data)}`);
        throw new ServiceUnavailableException('ارسال پیامک با خطا مواجه شد');
      }
    } finally {
      clearTimeout(timeout);
    }
  }
}
