import { assertSameOrigin } from '@/lib/api/origin';
import { requireAuth } from '@/lib/auth/session';
import { updateLoanMetadataSchema } from '@/lib/validations/schemas';
import { updateLoanMetadata, getLoanDetail } from '@/services/loan.service';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authCtx = await requireAuth();
    const { id } = await context.params;
    const detail = await getLoanDetail(authCtx.userId, id);
    return apiOk(detail);
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
  } catch (error) {
    return apiError(error);
  }

  try {
    const user = await requireAuth();
    const { id } = await context.params;
    return apiOk(
      await updateLoanMetadata(
        user.userId,
        id,
        updateLoanMetadataSchema.parse(await request.json()),
      ),
    );
  } catch (error) {
    return apiError(error);
  }
}
