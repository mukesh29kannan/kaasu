import { redirect } from 'next/navigation';
import { getDashboardSession } from '@/lib/auth/dashboard-session';
import { getUserSettings } from '@/services/settings.service';
import { QuickActionProvider } from '@/components/layout/quick-action-context';
import { AppShell } from '@/components/layout/app-shell';
import { ThemeBootstrap } from '@/components/layout/theme-bootstrap';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getDashboardSession();
  if (!session) {
    redirect('/login');
  }

  const initialSettings = await getUserSettings(session.userId).catch(() => null);

  return (
    <>
      {initialSettings && <ThemeBootstrap preference={initialSettings.theme} />}
      <QuickActionProvider
        initialTheme={initialSettings?.theme}
        initialShowPaise={initialSettings?.showPaise ?? true}
      >
        <AppShell>{children}</AppShell>
      </QuickActionProvider>
    </>
  );
}
