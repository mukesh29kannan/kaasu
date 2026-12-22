import mongoose, { Schema, type Model } from 'mongoose';
import type { HoldingInput } from '@/lib/imports/portfolio';
interface PortfolioDoc {
  userId: mongoose.Types.ObjectId;
  revision: number;
  holdings: HoldingInput[];
}
const holding = new Schema<HoldingInput>(
  {
    name: String,
    kind: String,
    source: String,
    identifier: String,
    units: String,
    costRupees: String,
    valueRupees: String,
    asOf: String,
  },
  { _id: false },
);
const schema = new Schema<PortfolioDoc>(
  {
    userId: { type: Schema.Types.ObjectId, required: true, unique: true },
    revision: { type: Number, required: true },
    holdings: { type: [holding], default: [] },
  },
  { timestamps: true },
);
export const PortfolioModel =
  (mongoose.models.Portfolio as Model<PortfolioDoc>) ||
  mongoose.model<PortfolioDoc>('Portfolio', schema);
