import type { ClientSession } from 'mongoose';
import mongoose from 'mongoose';
import { AuditLogModel } from '@/models/AuditLog';

export interface RecordAuditInput {
  userId: string | mongoose.Types.ObjectId;
  action: string;
  entityType: string;
  entityId?: string | mongoose.Types.ObjectId;
  metadata?: Record<string, unknown>;
  session?: ClientSession;
}

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'token',
  'resetToken',
  'secret',
  'cookie',
  'authorization',
]);

function sanitizeMetadata(meta?: Record<string, unknown>): Record<string, unknown> {
  if (!meta) return {};
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (SENSITIVE_KEYS.has(k.toLowerCase())) continue;
    clean[k] = v;
  }
  return clean;
}

export async function recordAuditLog(input: RecordAuditInput): Promise<void> {
  await AuditLogModel.create(
    [
      {
        userId: new mongoose.Types.ObjectId(input.userId),
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ? String(input.entityId) : undefined,
        metadata: sanitizeMetadata(input.metadata),
      },
    ],
    input.session ? { session: input.session } : undefined,
  );
}
