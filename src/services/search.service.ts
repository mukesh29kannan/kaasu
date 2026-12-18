import { dbAll } from '@/lib/db/mongoose';
import mongoose from 'mongoose';
import { TransactionModel } from '@/models/Transaction';
import { PersonModel } from '@/models/Person';
import { LoanModel } from '@/models/Loan';
import { CategoryModel } from '@/models/Category';
import { connectDB } from '@/lib/db/mongoose';

export interface GlobalSearchResults {
  transactions: Array<{
    id: string;
    description: string;
    type: string;
    amountPaise: number;
    date: string;
  }>;
  people: Array<{
    id: string;
    name: string;
    description?: string;
  }>;
  loans: Array<{
    id: string;
    name: string;
    lender: string;
    status: string;
  }>;
  categories: Array<{
    id: string;
    name: string;
    kind: string;
    color: string;
  }>;
}

export async function searchAllEntities(
  userId: string,
  queryStr: string,
): Promise<GlobalSearchResults> {
  const trimmed = queryStr.trim();
  if (!trimmed) {
    return { transactions: [], people: [], loans: [], categories: [] };
  }

  await connectDB();
  const userObjId = new mongoose.Types.ObjectId(userId);
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(escaped, 'i');

  const [transactions, people, loans, categories] = await dbAll([
    () =>
      TransactionModel.find({
        userId: userObjId,
        $or: [{ description: regex }, { notes: regex }],
      })
        .sort({ date: -1 })
        .limit(8)
        .select('description type amountPaise date')
        .lean(),
    () =>
      PersonModel.find({
        userId: userObjId,
        isArchived: false,
        $or: [{ name: regex }, { description: regex }, { phone: regex }, { email: regex }],
      })
        .sort({ name: 1 })
        .limit(6)
        .select('name description')
        .lean(),
    () =>
      LoanModel.find({
        userId: userObjId,
        $or: [{ name: regex }, { lender: regex }, { notes: regex }],
      })
        .sort({ createdAt: -1 })
        .limit(6)
        .select('name lender status')
        .lean(),
    () =>
      CategoryModel.find({
        userId: userObjId,
        isArchived: false,
        name: regex,
      })
        .sort({ name: 1 })
        .limit(6)
        .select('name kind color')
        .lean(),
  ]);

  return {
    transactions: transactions.map((t) => ({
      id: t._id.toString(),
      description: t.description,
      type: t.type,
      amountPaise: t.amountPaise,
      date: t.date.toISOString(),
    })),
    people: people.map((p) => ({
      id: p._id.toString(),
      name: p.name,
      description: p.description,
    })),
    loans: loans.map((l) => ({
      id: l._id.toString(),
      name: l.name,
      lender: l.lender,
      status: l.status,
    })),
    categories: categories.map((c) => ({
      id: c._id.toString(),
      name: c.name,
      kind: c.kind,
      color: c.color,
    })),
  };
}
