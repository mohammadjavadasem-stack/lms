import type { Metadata, Viewport } from 'next';
import { Vazirmatn } from 'next/font/google';
import 'katex/dist/katex.min.css';
import './globals.css';
import { AppProviders } from '@/components/providers/AppProviders';

const vazirmatn = Vazirmatn({
  subsets: ['arabic', 'latin'],
  weight: ['300', '400', '500', '600', '700', '800'],
  variable: '--font-vazirmatn',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  title: {
    default: 'پلتفرم آموزش آنلاین و کلاس مجازی LMS',
    template: '%s | پلتفرم آموزش آنلاین LMS',
  },
  description:
    'سامانه یکپارچه آموزش آنلاین، کلاس زنده تعاملی WebRTC، آرشیو ویدیوهای ضبط‌شده HLS، جزوات آموزشی و آزمون‌های هوشمند.',
  keywords: [
    'آموزش آنلاین',
    'کلاس مجازی',
    'سامانه LMS',
    'آزمون آنلاین',
    'تدریس خصوصی',
    'ویدیو آموزشی',
  ],
  openGraph: {
    type: 'website',
    locale: 'fa_IR',
    title: 'پلتفرم آموزش آنلاین و کلاس مجازی LMS',
    description:
      'دسترسی به دوره‌های آموزشی، کلاس‌های زنده با کیفیت بالا، آرشیو ویدیوها و آزمون‌های استاندارد در یک محیط یکپارچه.',
    siteName: 'پلتفرم آموزش آنلاین LMS',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'پلتفرم آموزش آنلاین و کلاس مجازی LMS',
    description:
      'سامانه یکپارچه کلاس زنده، آرشیو ویدیوهای آموزشی، جزوات و آزمون‌های آنلاین.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" className={`light ${vazirmatn.variable}`} suppressHydrationWarning>
      <body className="min-h-screen overflow-x-hidden font-sans antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
