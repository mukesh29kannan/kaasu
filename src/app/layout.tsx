import type { Metadata, Viewport } from 'next';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/playfair-display/600.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import { Providers } from '@/components/providers';
import { ThemeBootstrap } from '@/components/layout/theme-bootstrap';
import { AppLaunchSplash } from '@/components/layout/app-launch-splash';
import './globals.css';
import './grove.css';

const IOS_STARTUP_IMAGES = [
  {
    url: '/splash/apple-splash-1320-2868.png',
    media:
      'screen and (device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)',
  },
  {
    url: '/splash/apple-splash-1260-2736.png',
    media:
      'screen and (device-width: 420px) and (device-height: 912px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)',
  },
  {
    url: '/splash/apple-splash-1206-2622.png',
    media:
      'screen and (device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)',
  },
  {
    url: '/splash/apple-splash-1290-2796.png',
    media:
      'screen and (device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)',
  },
  {
    url: '/splash/apple-splash-1179-2556.png',
    media:
      'screen and (device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)',
  },
  {
    url: '/splash/apple-splash-1170-2532.png',
    media:
      'screen and (device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)',
  },
  {
    url: '/splash/apple-splash-1284-2778.png',
    media:
      'screen and (device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)',
  },
  {
    url: '/splash/apple-splash-1125-2436.png',
    media:
      'screen and (device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)',
  },
  {
    url: '/splash/apple-splash-1080-2340.png',
    media:
      'screen and (device-width: 360px) and (device-height: 780px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)',
  },
  {
    url: '/splash/apple-splash-960-2079.png',
    media:
      'screen and (device-width: 320px) and (device-height: 693px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)',
  },
  {
    url: '/splash/apple-splash-1242-2688.png',
    media:
      'screen and (device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)',
  },
  {
    url: '/splash/apple-splash-828-1792.png',
    media:
      'screen and (device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)',
  },
  {
    url: '/splash/apple-splash-750-1334.png',
    media:
      'screen and (device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)',
  },
  // Fallback for unlisted iOS resolutions / Display Zoom presets
  {
    url: '/splash/apple-splash-1206-2622.png',
  },
];

/* Critical pre-CSS paint styles so iOS standalone WebView never flashes white before external CSS loads */
const CRITICAL_BOOT_CSS = `html,body{background-color:#0a0a0a;color:#ffffff;}html.light,html.light body{background-color:#f5f5f5;color:#0a0a0a;}.kaasu-launch-splash{position:fixed;inset:0;z-index:9999;display:none;flex-direction:column;align-items:center;justify-content:space-between;background:#0a0a0a;color:#ffffff;padding:3.5rem 1.5rem 2.5rem;}html.light .kaasu-launch-splash{background:#f5f5f5;color:#0a0a0a;}html[data-kaasu-launch='active'] .kaasu-launch-splash{display:flex;}`;

export const metadata: Metadata = {
  title: {
    default: 'KAASU — Personal Finance',
    template: '%s | KAASU',
  },
  description:
    'Private personal finance manager for INR cash flow, lending, borrowing, loans, and EMI tracking.',
  applicationName: 'KAASU',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'KAASU',
    startupImage: IOS_STARTUP_IMAGES,
  },
  // Next.js 15 emits mobile-web-app-capable; iOS Safari still requires apple-mobile-web-app-capable for startup images.
  other: {
    'apple-mobile-web-app-capable': 'yes',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.svg', type: 'image/svg+xml' },
      { url: '/icons/icon-512.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#0a0a0a',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-IN" suppressHydrationWarning style={{ backgroundColor: '#0a0a0a' }}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: CRITICAL_BOOT_CSS }} />
        <ThemeBootstrap />
      </head>
      <body className="min-h-dvh bg-background font-sans text-foreground">
        <AppLaunchSplash />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
