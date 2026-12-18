import mongoose, { Schema, type Model } from 'mongoose';
interface RateLimitBucket {
  _id: string;
  count: number;
  expiresAt: Date;
}
const schema = new Schema<RateLimitBucket>(
  {
    _id: { type: String, required: true },
    count: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
);
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const RateLimitBucketModel: Model<RateLimitBucket> =
  (mongoose.models.RateLimitBucket as Model<RateLimitBucket>) ||
  mongoose.model<RateLimitBucket>('RateLimitBucket', schema);
