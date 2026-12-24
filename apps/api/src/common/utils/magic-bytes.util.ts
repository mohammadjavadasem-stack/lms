/**
 * تشخیص امضای باینری فایل (Magic Bytes) بدون وابستگی خارجی
 * جلوگیری از آپلود فایل اجرایی، اسکریپت شل یا HTML با پسوند جعلی .pdf
 */
export function inspectFileMagicBytes(buf: Uint8Array): {
  mime: string;
  isDangerous: boolean;
} {
  if (!buf || buf.length < 4) {
    return { mime: 'application/octet-stream', isDangerous: false };
  }

  // Windows PE / EXE / DLL ("MZ")
  if (buf[0] === 0x4d && buf[1] === 0x5a) {
    return { mime: 'application/x-msdownload', isDangerous: true };
  }
  // Linux ELF binary (0x7F 'E' 'L' 'F')
  if (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) {
    return { mime: 'application/x-elf', isDangerous: true };
  }
  // Shebang script ("#!")
  if (buf[0] === 0x23 && buf[1] === 0x21) {
    return { mime: 'application/x-sh', isDangerous: true };
  }

  // بررسی متن اولیه جهت جلوگیری از فایل‌های HTML/SVG/PHP مخرب
  const headText = Buffer.from(buf.slice(0, Math.min(256, buf.length)))
    .toString('utf8')
    .trimStart()
    .toLowerCase();
  if (
    headText.startsWith('<!doctype html') ||
    headText.startsWith('<html') ||
    headText.startsWith('<script') ||
    headText.startsWith('<?php') ||
    headText.startsWith('<svg')
  ) {
    return { mime: 'text/html', isDangerous: true };
  }

  // PDF ("%PDF")
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) {
    return { mime: 'application/pdf', isDangerous: false };
  }
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { mime: 'image/png', isDangerous: false };
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', isDangerous: false };
  }
  // ZIP / DOCX / PPTX / XLSX ("PK\x03\x04")
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    return { mime: 'application/zip', isDangerous: false };
  }
  // RAR ("Rar!")
  if (buf[0] === 0x52 && buf[1] === 0x61 && buf[2] === 0x72 && buf[3] === 0x21) {
    return { mime: 'application/vnd.rar', isDangerous: false };
  }
  // MP3 ("ID3" یا فریم همگام MPEG)
  if (
    (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) ||
    (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
  ) {
    return { mime: 'audio/mpeg', isDangerous: false };
  }

  return { mime: 'application/octet-stream', isDangerous: false };
}
