import { requireAuth } from '@/lib/auth/session';
import { getDashboardSummary } from '@/services/dashboard.service';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET() {
  try {
    const authCtx = await requireAuth();
    const summary = await getDashboardSummary(authCtx.userId);
    return apiOk(summary);
  } catch (error) {
    return apiError(error);
  }
}
