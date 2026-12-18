import { exportQuerySchema } from '@/lib/validations/schemas';
import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/session';
import { enforceRateLimit } from '@/lib/auth/rate-limit';
import { exportTransactionsCsv, exportUserDataJson } from '@/services/export.service';
import { toISODateIST } from '@/lib/utils/date';
import { apiError } from '@/lib/api/response';

export async function GET(request: Request) {
  try {
    const authCtx = await requireAuth();
    await enforceRateLimit(`export:${authCtx.userId}`, 20, 15 * 60 * 1000);

    const { searchParams } = new URL(request.url);
    const { format, startDate, endDate } = exportQuerySchema.parse(
      Object.fromEntries(searchParams),
    );
    const stamp = toISODateIST(new Date());

    if (format === 'json') {
      const data = await exportUserDataJson(authCtx.userId);
      return new NextResponse(JSON.stringify(data, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="kaasu-export-${stamp}.json"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const csv = await exportTransactionsCsv(authCtx.userId, {
      startDate,
      endDate,
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="kaasu-transactions-${stamp}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
