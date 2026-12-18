import { analyticsQuerySchema } from '@/lib/validations/schemas';
import { requireAuth } from '@/lib/auth/session';
import { getAnalyticsReport } from '@/services/analytics.service';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET(request: Request) {
  try {
    const authCtx = await requireAuth();
    const { searchParams } = new URL(request.url);
    const filter = analyticsQuerySchema.parse(Object.fromEntries(searchParams));
    const report = await getAnalyticsReport(authCtx.userId, filter);
    return apiOk(report);
  } catch (error) {
    return apiError(error);
  }
}
