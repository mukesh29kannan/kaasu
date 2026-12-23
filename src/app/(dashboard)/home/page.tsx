import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getDashboardSession } from '@/lib/auth/dashboard-session';
import { getDashboardSummary } from '@/services/dashboard.service';
import { HeroTreeSkeleton } from '@/components/ui/states';
import HomeOverview from './home-overview';

async function AuthenticatedOverview() {
  const session = await getDashboardSession();
  if (!session) redirect('/login');
  const data = await getDashboardSummary(session.userId).catch(() => null);
  return (
    <HomeOverview
      key={session.userId}
      initialData={data}
      initialName={session.name}
      userId={session.userId}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<HeroTreeSkeleton />}>
      <AuthenticatedOverview />
    </Suspense>
  );
}
