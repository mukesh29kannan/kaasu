import { checkDatabaseHealth } from '@/lib/db/mongoose';
import { getOptionalSession } from '@/lib/auth/session';
import { DEFAULT_TIMEZONE } from '@/lib/utils/date';
import { apiOk } from '@/lib/api/response';

export async function GET() {
  const [databaseConnected, session] = await Promise.all([
    checkDatabaseHealth(),
    getOptionalSession(),
  ]);

  return apiOk(
    {
      status: databaseConnected ? 'online' : 'degraded',
      databaseConnected,
      sessionActive: Boolean(session),
      timezone: DEFAULT_TIMEZONE,
      timestamp: new Date().toISOString(),
    },
    databaseConnected ? 200 : 503,
  );
}
