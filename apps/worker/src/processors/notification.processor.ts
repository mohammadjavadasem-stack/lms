import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import * as nodemailer from 'nodemailer';

@Processor('notifications', { concurrency: 5 })
export class NotificationProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationProcessor.name);

  async process(
    job: Job<{
      channel: 'SMS' | 'EMAIL';
      title: string;
      body: string;
      recipients: Array<{ id: string; phone: string; email?: string | null }>;
    }>,
  ) {
    const { channel, title, body, recipients } = job.data;

    if (channel === 'SMS') {
      if (process.env.SMS_MOCK === 'true' || !process.env.KAVENEGAR_API_KEY) {
        this.logger.warn(
          `[SMS MOCK] To ${recipients.length} student(s) | ${title}: ${body}`,
        );
        return;
      }

      const apiKey = process.env.KAVENEGAR_API_KEY;
      const receptors = recipients.map((r) => r.phone).join(',');
      const url = `https://api.kavenegar.com/v1/${apiKey}/sms/send.json`;
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          receptor: receptors,
          message: `${title}\n${body}`,
        }),
      });
      return;
    }

    if (channel === 'EMAIL' && process.env.SMTP_HOST) {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
      });

      const emails = recipients.map((r) => r.email).filter(Boolean) as string[];
      if (emails.length > 0) {
        await transporter.sendMail({
          from: process.env.SMTP_USER || 'noreply@lms.local',
          bcc: emails,
          subject: title,
          text: body,
        });
      }
    }
  }
}
