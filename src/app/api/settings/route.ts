import { assertSameOrigin } from '@/lib/api/origin';
import { requireAuth } from '@/lib/auth/session';
import { updateSettingsSchema } from '@/lib/validations/schemas';
import { getUserSettings, updateUserSettings } from '@/services/settings.service';
import { apiError, apiOk } from '@/lib/api/response';

export async function GET() {
  try {
    const authCtx = await requireAuth();
    const settings = await getUserSettings(authCtx.userId);
    return apiOk(settings);
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
  } catch (error) {
    return apiError(error);
  }

  try {
    const authCtx = await requireAuth();
    const body = await request.json();
    const parsed = updateSettingsSchema.parse(body);
    const updated = await updateUserSettings(authCtx.userId, parsed);
    return apiOk(updated);
  } catch (error) {
    return apiError(error);
  }
}
