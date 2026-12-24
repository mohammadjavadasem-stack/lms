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
  title: 'پلتفرم آموزش آنلاین و کلاس مجازی',
  description: 'سامانه یکپارچه کلاس زنده WebRTC، ضبط خودکار HLS، آزمون آنلاین و مدیریت آموزشی',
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
