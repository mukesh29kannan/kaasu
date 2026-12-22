import { assertSameOrigin } from '@/lib/api/origin';
import { apiError, apiOk } from '@/lib/api/response';
import { requireAuth } from '@/lib/auth/session';
import { getPortfolio, savePortfolio, portfolioSchema } from '@/services/portfolio.service';
export async function GET() {
  try {
    const { userId } = await requireAuth();
    return apiOk(await getPortfolio(userId));
  } catch (e) {
    return apiError(e);
  }
}
export async function PUT(request: Request) {
  try {
    assertSameOrigin(request);
    const { userId } = await requireAuth();
    return apiOk(await savePortfolio(userId, portfolioSchema.parse(await request.json())));
  } catch (e) {
    return apiError(e);
  }
}
