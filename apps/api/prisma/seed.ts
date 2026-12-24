import { PrismaClient, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import * as fs from 'fs';
import * as path from 'path';

// بارگذاری خودکار فایل .env از ریشه Monorepo در صورت نبود DATABASE_URL
const rootEnvPath = path.resolve(__dirname, '../../../.env');
if (fs.existsSync(rootEnvPath)) {
  const lines = fs.readFileSync(rootEnvPath, 'utf-8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

const prisma = new PrismaClient();

const ALL_PERMISSIONS = [
  { code: 'teacher:read', module: 'teachers', description: 'مشاهده لیست و جزئیات معلمان' },
  { code: 'teacher:create', module: 'teachers', description: 'افزودن معلم جدید' },
  { code: 'teacher:update', module: 'teachers', description: 'ویرایش اطلاعات و وضعیت معلمان' },
  { code: 'teacher:delete', module: 'teachers', description: 'حذف معلم' },
  { code: 'student:read', module: 'students', description: 'مشاهده لیست و وضعیت دانش‌آموزان' },
  { code: 'student:update', module: 'students', description: 'فعال یا غیرفعال کردن دانش‌آموزان' },
  { code: 'student:delete', module: 'students', description: 'حذف دانش‌آموز' },
  { code: 'enrollment:unlock', module: 'enrollments', description: 'بازگشایی اضطراری قفل انتخاب معلم' },
  { code: 'class:read_all', module: 'classes', description: 'مشاهده تمامی کلاس‌های کل سایت' },
  { code: 'recording:read_all', module: 'recordings', description: 'مشاهده تمامی ویدیوهای ضبط‌شده سایت' },
  { code: 'file:read_all', module: 'files', description: 'مشاهده تمامی فایل‌های آپلودشده سایت' },
  { code: 'rbac:manage', module: 'rbac', description: 'مدیریت نقش‌ها و ماتریس دسترسی‌ها' },
  { code: 'report:read', module: 'reports', description: 'مشاهده گزارش‌های آماری و مصرف فضای ذخیره‌سازی' },
  { code: 'settings:read', module: 'settings', description: 'مشاهده تنظیمات کلی سایت' },
  { code: 'settings:update', module: 'settings', description: 'تغییر تنظیمات کلی سایت' },
  { code: 'class:read_own', module: 'classes', description: 'مشاهده کلاس‌ها و دانش‌آموزان خود' },
  { code: 'class:create', module: 'classes', description: 'ایجاد کلاس جدید' },
  { code: 'class:update_own', module: 'classes', description: 'ویرایش کلاس‌های خود' },
  { code: 'session:create', module: 'sessions', description: 'برنامه‌ریزی و ایجاد جلسه زنده' },
  { code: 'session:manage', module: 'sessions', description: 'شروع/پایان کلاس زنده و کنترل میکروفن و دوربین دانش‌آموزان' },
  { code: 'file:upload', module: 'files', description: 'آپلود فایل و جزوه برای جلسات و ویدیوها' },
  { code: 'recording:read_own', module: 'recordings', description: 'مشاهده ویدیوهای ضبط‌شده خود' },
  { code: 'recording:update_own', module: 'recordings', description: 'ویرایش و انتشار/عدم انتشار ویدیوهای خود' },
  { code: 'recording:delete_own', module: 'recordings', description: 'حذف ویدیوهای ضبط‌شده خود' },
  { code: 'exam:create', module: 'exams', description: 'ساخت و انتشار آزمون جدید' },
  { code: 'exam:grade', module: 'exams', description: 'مشاهده پاسخنامه‌ها و تصحیح سوالات تشریحی' },
  { code: 'notification:send', module: 'notifications', description: 'ارسال پیام و اعلان به دانش‌آموزان کلاس' },
  { code: 'class:browse', module: 'classes', description: 'جستجو و مشاهده کاتالوگ کلاس‌ها و اساتید' },
  { code: 'enrollment:create', module: 'enrollments', description: 'انتخاب معلم/کلاس و ثبت‌نام قفل‌شده' },
  { code: 'enrollment:read_own', module: 'enrollments', description: 'مشاهده کلاس‌های ثبت‌نام‌شده خود' },
  { code: 'recording:watch', module: 'recordings', description: 'پخش امن ویدیوهای کلاس‌های ثبت‌نام‌شده' },
  { code: 'file:download', module: 'files', description: 'دانلود فایل‌های ضمیمه کلاس‌های ثبت‌نام‌شده' },
  { code: 'exam:take', module: 'exams', description: 'شرکت در آزمون‌ها و مشاهده کارنامه' },
  { code: 'notification:read_own', module: 'notifications', description: 'مشاهده اعلان‌های دریافتی' },
] as const;

const ROLE_PERMISSIONS_MAP: Record<'ADMIN' | 'TEACHER' | 'STUDENT', string[]> = {
  ADMIN: ALL_PERMISSIONS.map((p) => p.code),
  TEACHER: [
    'class:read_own',
    'class:create',
    'class:update_own',
    'session:create',
    'session:manage',
    'file:upload',
    'file:download',
    'recording:read_own',
    'recording:update_own',
    'recording:delete_own',
    'recording:watch',
    'exam:create',
    'exam:grade',
    'notification:send',
    'notification:read_own',
  ],
  STUDENT: [
    'class:browse',
    'enrollment:create',
    'enrollment:read_own',
    'recording:watch',
    'file:download',
    'exam:take',
    'notification:read_own',
  ],
};

const DEFAULT_SETTINGS = [
  {
    key: 'teacher_lock_mode',
    valueJson: 'PER_SUBJECT',
    description: 'حالت قفل انتخاب معلم: PER_SUBJECT یا GLOBAL_SINGLE_TEACHER',
  },
  {
    key: 'max_upload_size_mb',
    valueJson: 500,
    description: 'حداکثر حجم مجاز آپلود هر فایل ضمیمه (مگابایت)',
  },
  {
    key: 'allowed_file_extensions',
    valueJson: ['pdf', 'pptx', 'ppt', 'docx', 'doc', 'xlsx', 'zip', 'rar', 'png', 'jpg', 'jpeg', 'mp3'],
    description: 'لیست پسوندهای مجاز برای آپلود فایل‌های آموزشی',
  },
  {
    key: 'auto_record_enabled',
    valueJson: true,
    description: 'فعال بودن ضبط خودکار جلسات زنده به صورت پیش‌فرض',
  },
];

const INITIAL_SUBJECTS = [
  { title: 'ریاضیات', slug: 'mathematics', description: 'دوره‌ها و کلاس‌های تخصصی ریاضی' },
  { title: 'فیزیک', slug: 'physics', description: 'دوره‌ها و کلاس‌های فیزیک' },
  { title: 'شیمی', slug: 'chemistry', description: 'دوره‌ها و کلاس‌های شیمی' },
  { title: 'برنامه‌نویسی', slug: 'programming', description: 'آموزش برنامه‌نویسی و الگوریتم' },
];

async function main() {
  console.log('Starting LMS database seed...');

  const permissionRecords = new Map<string, string>();
  for (const perm of ALL_PERMISSIONS) {
    const record = await prisma.permission.upsert({
      where: { code: perm.code },
      update: { module: perm.module, description: perm.description },
      create: perm,
    });
    permissionRecords.set(record.code, record.id);
  }

  const rolesData = [
    { name: 'ADMIN', displayName: 'مدیر کل سیستم', description: 'دسترسی کامل مدیریتی', isSystem: true },
    { name: 'TEACHER', displayName: 'معلم / استاد', description: 'برگزاری کلاس زنده، ویدیو، فایل و آزمون', isSystem: true },
    { name: 'STUDENT', displayName: 'دانش‌آموز', description: 'انتخاب معلم قفل‌شده، مشاهده ویدیو و آزمون', isSystem: true },
  ] as const;

  const roleMap = new Map<string, string>();
  for (const r of rolesData) {
    const role = await prisma.role.upsert({
      where: { name: r.name },
      update: { displayName: r.displayName, description: r.description, isSystem: true },
      create: r,
    });
    roleMap.set(role.name, role.id);

    await prisma.rolePermission.createMany({
      data: ROLE_PERMISSIONS_MAP[r.name].map((code) => ({
        roleId: role.id,
        permissionId: permissionRecords.get(code)!,
      })),
      skipDuplicates: true,
    });
  }

  const adminPhone = process.env.SEED_ADMIN_PHONE || '09120000000';
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@lms.local').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@123456!';

  const passwordHash = await argon2.hash(adminPassword, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  const adminUser = await prisma.user.upsert({
    where: { phone: adminPhone },
    update: {},
    create: {
      roleId: roleMap.get('ADMIN')!,
      phone: adminPhone,
      email: adminEmail,
      passwordHash,
      firstName: 'مدیر',
      lastName: 'سیستم',
      status: UserStatus.ACTIVE,
    },
  });

  for (const setting of DEFAULT_SETTINGS) {
    await prisma.siteSetting.upsert({
      where: { key: setting.key },
      update: {},
      create: {
        key: setting.key,
        valueJson: setting.valueJson,
        description: setting.description,
        updatedBy: adminUser.id,
      },
    });
  }

  for (const subject of INITIAL_SUBJECTS) {
    await prisma.subject.upsert({
      where: { slug: subject.slug },
      update: {},
      create: subject,
    });
  }

  console.log(`Seed complete! Admin login: ${adminEmail} / ${adminPassword}`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
