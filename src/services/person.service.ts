import { withDbTransaction } from '@/lib/db/mongoose';
import { dbAll } from '@/lib/db/mongoose';
import mongoose from 'mongoose';
import { PersonModel } from '@/models/Person';
import { ObligationModel } from '@/models/Obligation';
import { RepaymentModel } from '@/models/Repayment';
import { AccountModel } from '@/models/Account';
import { connectDB } from '@/lib/db/mongoose';
import { NotFoundError } from '@/lib/db/errors';
import { calculateObligationTotals, computeObligationStatus } from '@/lib/money/accounting';
import { recordAuditLog } from './audit.service';
import { listTransactions } from './transaction.service';
import type {
  ObligationDTO,
  PersonBalanceSummary,
  PersonDTO,
  RepaymentDTO,
  TransactionDTO,
} from '@/types/finance';

export function serializePerson(doc: {
  _id: mongoose.Types.ObjectId;
  name: string;
  phone?: string;
  email?: string;
  description?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}): PersonDTO {
  return {
    id: doc._id.toString(),
    name: doc.name,
    phone: doc.phone,
    email: doc.email,
    description: doc.description,
    notes: doc.notes,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function listPeopleWithBalances(
  userId: string,
  search?: string,
): Promise<PersonBalanceSummary[]> {
  await connectDB();
  const userObjId = new mongoose.Types.ObjectId(userId);
  const query: Record<string, unknown> = { userId: userObjId, isArchived: false };

  if (search?.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    query.$or = [{ name: regex }, { phone: regex }, { email: regex }, { description: regex }];
  }

  const [people, obligations] = await dbAll([
    () => PersonModel.find(query).sort({ name: 1 }).lean(),
    () => ObligationModel.find({ userId: userObjId }).lean(),
  ]);

  const obligationsByPerson = new Map<string, typeof obligations>();
  for (const ob of obligations) {
    const pid = ob.personId.toString();
    const list = obligationsByPerson.get(pid) ?? [];
    list.push(ob);
    obligationsByPerson.set(pid, list);
  }

  return people.map((p) => {
    const pObs = obligationsByPerson.get(p._id.toString()) ?? [];
    const totals = calculateObligationTotals(
      pObs.map((o) => ({
        id: o._id.toString(),
        personId: o.personId.toString(),
        direction: o.direction,
        originalAmountPaise: o.originalAmountPaise,
        repaidAmountPaise: o.repaidAmountPaise,
        remainingAmountPaise: o.remainingAmountPaise,
        expectedRepaymentDate: o.expectedRepaymentDate,
        status: o.status,
      })),
    );
    return {
      person: serializePerson(p),
      ...totals,
    };
  });
}

export interface PersonDetailDTO extends PersonBalanceSummary {
  lendingRecords: ObligationDTO[];
  borrowingRecords: ObligationDTO[];
  repayments: RepaymentDTO[];
  transactions: TransactionDTO[];
  transactionTotal: number;
}

export async function getPersonDetail(userId: string, personId: string): Promise<PersonDetailDTO> {
  await connectDB();
  if (!mongoose.isValidObjectId(personId)) {
    throw new NotFoundError('Person not found');
  }
  const userObjId = new mongoose.Types.ObjectId(userId);
  const personObjId = new mongoose.Types.ObjectId(personId);

  const person = await PersonModel.findOne({ _id: personObjId, userId: userObjId }).lean();
  if (!person) {
    throw new NotFoundError('Person not found');
  }

  const [obligations, repayments, accounts, txPage] = await dbAll([
    () =>
      ObligationModel.find({ userId: userObjId, personId: personObjId }).sort({ date: -1 }).lean(),
    () =>
      RepaymentModel.find({ userId: userObjId, personId: personObjId }).sort({ date: -1 }).lean(),
    () => AccountModel.find({ userId: userObjId }).select('name').lean(),
    () => listTransactions(userId, { personId, limit: 50 }),
  ]);

  const accMap = new Map(accounts.map((a) => [a._id.toString(), a.name]));
  const now = new Date();

  const serializeOb = (o: (typeof obligations)[number]): ObligationDTO => ({
    id: o._id.toString(),
    direction: o.direction,
    personId: o.personId.toString(),
    personName: person.name,
    personPhone: person.phone || undefined,
    personEmail: person.email || undefined,
    accountId: o.accountId.toString(),
    accountName: accMap.get(o.accountId.toString()),
    originalAmountPaise: o.originalAmountPaise,
    repaidAmountPaise: o.repaidAmountPaise,
    remainingAmountPaise: o.remainingAmountPaise,
    date: o.date.toISOString(),
    expectedRepaymentDate: o.expectedRepaymentDate?.toISOString(),
    status: computeObligationStatus(
      o.originalAmountPaise,
      o.repaidAmountPaise,
      o.expectedRepaymentDate,
      now,
    ),
    notes: o.notes,
    transactionId: o.transactionId?.toString(),
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
  });

  const totals = calculateObligationTotals(
    obligations.map((o) => ({
      id: o._id.toString(),
      personId: o.personId.toString(),
      direction: o.direction,
      originalAmountPaise: o.originalAmountPaise,
      repaidAmountPaise: o.repaidAmountPaise,
      remainingAmountPaise: o.remainingAmountPaise,
      expectedRepaymentDate: o.expectedRepaymentDate,
      status: o.status,
    })),
  );

  const lendingRecords = obligations.filter((o) => o.direction === 'lent').map(serializeOb);
  const borrowingRecords = obligations.filter((o) => o.direction === 'borrowed').map(serializeOb);

  const serializedRepayments: RepaymentDTO[] = repayments.map((r) => ({
    id: r._id.toString(),
    obligationId: r.obligationId.toString(),
    direction: r.direction,
    personId: r.personId.toString(),
    personName: person.name,
    accountId: r.accountId.toString(),
    accountName: accMap.get(r.accountId.toString()),
    amountPaise: r.amountPaise,
    date: r.date.toISOString(),
    notes: r.notes,
    transactionId: r.transactionId.toString(),
    createdAt: r.createdAt.toISOString(),
  }));

  return {
    person: serializePerson(person),
    ...totals,
    lendingRecords,
    borrowingRecords,
    repayments: serializedRepayments,
    transactions: txPage.items,
    transactionTotal: txPage.total,
  };
}

function cleanPhoneInput(raw?: string): string | undefined {
  if (raw === undefined) return undefined;
  return raw.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '').trim();
}

async function apply_createPerson(
  userId: string,
  input: {
    name: string;
    phone?: string;
    email?: string;
    description?: string;
    notes?: string;
  },
): Promise<PersonDTO> {
  await connectDB();
  const userObjId = new mongoose.Types.ObjectId(userId);
  const cleanedPhone = cleanPhoneInput(input.phone);
  const created = await PersonModel.create({
    userId: userObjId,
    name: input.name.trim(),
    phone: cleanedPhone || undefined,
    email: input.email?.trim().toLowerCase() || undefined,
    description: input.description?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    isArchived: false,
  });

  await recordAuditLog({
    userId: userObjId,
    action: 'PERSON_CREATED',
    entityType: 'Person',
    entityId: created._id,
    metadata: { name: created.name },
  });

  return serializePerson(created);
}

async function apply_updatePerson(
  userId: string,
  personId: string,
  input: {
    name?: string;
    phone?: string;
    email?: string;
    description?: string;
    notes?: string;
  },
): Promise<PersonDTO> {
  await connectDB();
  if (!mongoose.isValidObjectId(personId)) {
    throw new NotFoundError('Person not found');
  }
  const userObjId = new mongoose.Types.ObjectId(userId);
  const updated = await PersonModel.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(personId), userId: userObjId },
    {
      $set: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.phone !== undefined ? { phone: cleanPhoneInput(input.phone) ?? '' } : {}),
        ...(input.email !== undefined ? { email: input.email.trim().toLowerCase() } : {}),
        ...(input.description !== undefined ? { description: input.description.trim() } : {}),
        ...(input.notes !== undefined ? { notes: input.notes.trim() } : {}),
      },
    },
    { new: true },
  );

  if (!updated) {
    throw new NotFoundError('Person not found');
  }

  await recordAuditLog({
    userId: userObjId,
    action: 'PERSON_UPDATED',
    entityType: 'Person',
    entityId: updated._id,
  });

  return serializePerson(updated);
}

export async function createPerson(
  ...args: Parameters<typeof apply_createPerson>
): Promise<Awaited<ReturnType<typeof apply_createPerson>>> {
  return withDbTransaction(() => apply_createPerson(...args));
}

export async function updatePerson(
  ...args: Parameters<typeof apply_updatePerson>
): Promise<Awaited<ReturnType<typeof apply_updatePerson>>> {
  return withDbTransaction(() => apply_updatePerson(...args));
}
