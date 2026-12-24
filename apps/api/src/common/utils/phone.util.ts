import { BadRequestException } from '@nestjs/common';

export function normalizeIranPhone(raw: string): string {
  const englishDigits = (raw || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\s\-()]/g, '');

  let normalized = englishDigits;
  if (normalized.startsWith('+98')) normalized = '0' + normalized.slice(3);
  else if (normalized.startsWith('0098')) normalized = '0' + normalized.slice(4);
  else if (normalized.startsWith('98') && normalized.length === 12) normalized = '0' + normalized.slice(2);
  else if (normalized.startsWith('9') && normalized.length === 10) normalized = '0' + normalized;

  if (!/^09\d{9}$/.test(normalized)) {
    throw new BadRequestException('فرمت شماره تلفن همراه معتبر نیست (مثال: 09123456789)');
  }
  return normalized;
}
