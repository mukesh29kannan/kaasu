import { redirect } from 'next/navigation';
import { getDashboardSession } from '@/lib/auth/dashboard-session';
import { getDashboardSummary } from '@/services/dashboard.service';
import { CommitmentsList } from '@/components/layout/commitments-list';

export default async function CommitmentsPage() {
  const session = await getDashboardSession();
  if (!session) redirect('/login');
  const data = await getDashboardSummary(session.userId);
  return (
    <div className="space-y-5">
      <h1 className="page-heading">What is coming up</h1>
      <p className="text-sm text-foreground-secondary">
        Review recorded card statements, installments, and dated repayments together. Payments are
        recorded, not sent, by Kaasu. Shows the next 12 upcoming EMIs; use Loans for the full
        schedules.
      </p>
      <CommitmentsList data={data} />
    </div>
  );
}
