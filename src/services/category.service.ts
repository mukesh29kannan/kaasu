import { withDbTransaction } from '@/lib/db/mongoose';
import mongoose from 'mongoose';
import { CategoryModel } from '@/models/Category';
import { connectDB } from '@/lib/db/mongoose';
import { NotFoundError } from '@/lib/db/errors';
import { recordAuditLog } from './audit.service';
import type { CategoryDTO, CategoryKind } from '@/types/finance';

export function serializeCategory(doc: {
  _id: mongoose.Types.ObjectId;
  name: string;
  kind: CategoryKind;
  color: string;
  icon: string;
  isSystem: boolean;
  isArchived: boolean;
}): CategoryDTO {
  return {
    id: doc._id.toString(),
    name: doc.name,
    kind: doc.kind,
    color: doc.color,
    icon: doc.icon,
    isSystem: doc.isSystem,
    isArchived: doc.isArchived,
  };
}

export async function listCategories(
  userId: string,
  kind?: CategoryKind,
  includeArchived = false,
): Promise<CategoryDTO[]> {
  await connectDB();
  const filter: Record<string, unknown> = {
    userId: new mongoose.Types.ObjectId(userId),
  };
  if (kind) filter.kind = kind;
  if (!includeArchived) filter.isArchived = false;

  const docs = await CategoryModel.find(filter).sort({ isSystem: -1, name: 1 }).lean();
  return docs.map((d) => serializeCategory(d));
}

async function apply_createCategory(
  userId: string,
  input: { name: string; kind: CategoryKind; color: string; icon: string },
): Promise<CategoryDTO> {
  await connectDB();
  const userObjId = new mongoose.Types.ObjectId(userId);
  const created = await CategoryModel.create({
    userId: userObjId,
    name: input.name.trim(),
    kind: input.kind,
    color: input.color,
    icon: input.icon,
    isSystem: false,
    isArchived: false,
  });

  await recordAuditLog({
    userId: userObjId,
    action: 'CATEGORY_CREATED',
    entityType: 'Category',
    entityId: created._id,
    metadata: { name: created.name, kind: created.kind },
  });

  return serializeCategory(created);
}

async function apply_updateCategory(
  userId: string,
  categoryId: string,
  input: { name?: string; color?: string; icon?: string; isArchived?: boolean },
): Promise<CategoryDTO> {
  await connectDB();
  if (!mongoose.isValidObjectId(categoryId)) {
    throw new NotFoundError('Category not found');
  }
  const userObjId = new mongoose.Types.ObjectId(userId);
  const updated = await CategoryModel.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(categoryId), userId: userObjId },
    {
      $set: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.icon !== undefined ? { icon: input.icon } : {}),
        ...(input.isArchived !== undefined ? { isArchived: input.isArchived } : {}),
      },
    },
    { new: true },
  );
  if (!updated) {
    throw new NotFoundError('Category not found');
  }

  await recordAuditLog({
    userId: userObjId,
    action: 'CATEGORY_UPDATED',
    entityType: 'Category',
    entityId: updated._id,
    metadata: { updatedFields: Object.keys(input) },
  });

  return serializeCategory(updated);
}

export async function createCategory(
  ...args: Parameters<typeof apply_createCategory>
): Promise<Awaited<ReturnType<typeof apply_createCategory>>> {
  return withDbTransaction(() => apply_createCategory(...args));
}

export async function updateCategory(
  ...args: Parameters<typeof apply_updateCategory>
): Promise<Awaited<ReturnType<typeof apply_updateCategory>>> {
  return withDbTransaction(() => apply_updateCategory(...args));
}
