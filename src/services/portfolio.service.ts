import { z } from 'zod';
import { PortfolioModel } from '@/models/Portfolio';
import {
  HOLDING_KINDS,
  identity,
  mergePortfolioImport,
  validateHolding,
  type PortfolioDTO,
} from '@/lib/imports/portfolio';
import { connectDB } from '@/lib/db/mongoose';
import { AppError, ConflictError } from '@/lib/db/errors';
import { toISODateIST } from '@/lib/utils/date';
export const portfolioSchema = z.object({
  revision: z.number().int().nonnegative(),
  mode: z.enum(['replace', 'import']).default('replace'),
  holdings: z
    .array(
      z.object({
        name: z.string().max(120),
        kind: z.enum(HOLDING_KINDS),
        source: z.string().max(80),
        identifier: z.string().max(40),
        units: z.string().max(24),
        costRupees: z.string().max(24),
        valueRupees: z.string().max(24),
        asOf: z.string().max(10),
      }),
    )
    .max(200),
});
export async function getPortfolio(userId: string): Promise<PortfolioDTO> {
  await connectDB();
  const doc = await PortfolioModel.findOne({ userId }).lean();
  return doc ? { revision: doc.revision, holdings: doc.holdings } : { revision: 0, holdings: [] };
}
export async function savePortfolio(
  userId: string,
  input: z.input<typeof portfolioSchema>,
): Promise<PortfolioDTO> {
  const payload = portfolioSchema.parse(input);
  let holdings: PortfolioDTO['holdings'];
  try {
    holdings = payload.holdings.map(validateHolding);
  } catch (e) {
    throw new AppError(e instanceof Error ? e.message : 'Invalid holding.');
  }
  if (holdings.some((h) => h.asOf > toISODateIST(new Date())))
    throw new AppError('Valuation dates cannot be in the future.');
  if (new Set(holdings.map(identity)).size !== holdings.length)
    throw new AppError('Use a distinct source or identifier for each holding.');
  await connectDB();
  await PortfolioModel.init();
  if (payload.mode === 'import') {
    const current = await getPortfolio(userId);
    if (current.revision !== payload.revision)
      throw new ConflictError('Portfolio changed elsewhere. Refresh before saving.');
    try {
      holdings = mergePortfolioImport(current.holdings, holdings);
    } catch (e) {
      throw new AppError(e instanceof Error ? e.message : 'Invalid import.');
    }
  }
  try {
    const updated = await PortfolioModel.findOneAndUpdate(
      { userId, revision: payload.revision },
      { $set: { holdings }, $inc: { revision: 1 } },
      { new: true, upsert: payload.revision === 0, runValidators: true },
    ).lean();
    if (!updated) throw new ConflictError('Portfolio changed elsewhere. Refresh before saving.');
    return { revision: updated.revision, holdings: updated.holdings };
  } catch (e) {
    if (typeof e === 'object' && e && 'code' in e && e.code === 11000)
      throw new ConflictError('Portfolio changed elsewhere. Refresh before saving.');
    throw e;
  }
}
