import { assertSameOrigin } from '@/lib/api/origin';
import { requireAuth } from '@/lib/auth/session';
import { updateTransactionSchema } from '@/lib/validations/schemas';
import {
  getTransactionById,
  reverseTransaction,
  updateTransactionMetadata,
} from '@/services/transaction.service';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const authCtx = await requireAuth();
    const { id } = await context.params;
    const tx = await getTransactionById(authCtx.userId, id);
    return apiOk(tx);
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
    const authCtx = await requireAuth();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateTransactionSchema.parse(body);
    const updated = await updateTransactionMetadata(authCtx.userId, id, parsed);
    return apiOk(updated);
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(_request);
  } catch (error) {
    return apiError(error);
  }

  try {
    const authCtx = await requireAuth();
    const { id } = await context.params;
    const result = await reverseTransaction(authCtx.userId, id);
    return apiOk(result);
  } catch (error) {
    return apiError(error);
  }
}
