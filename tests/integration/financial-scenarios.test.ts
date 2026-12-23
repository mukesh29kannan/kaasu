import { previewStatement, importStatement } from '@/services/statement-import.service';
import { getPortfolio, savePortfolio } from '@/services/portfolio.service';
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { connectDB, resetMongooseCacheForTests, withDbTransaction } from '@/lib/db/mongoose';
import { UserModel } from '@/models/User';
import { updateAccount, createAccount } from '@/services/account.service';
import { AccountModel } from '@/models/Account';
import { CategoryModel } from '@/models/Category';
import { initializeUserWorkspace } from '@/services/defaults.service';
import { createPerson, getPersonDetail } from '@/services/person.service';
import { createObligation, recordRepayment } from '@/services/obligation.service';
import { createLoan, getLoanDetail, recordEmiPayment } from '@/services/loan.service';
import {
  createStandaloneTransaction,
  getTransactionById,
  reverseTransaction,
} from '@/services/transaction.service';
import { getDashboardSummary } from '@/services/dashboard.service';
import { withIdempotency } from '@/services/idempotency.service';
import { TransactionModel } from '@/models/Transaction';
import { IdempotencyRecordModel } from '@/models/IdempotencyRecord';
import {
  exportTransactionsCsv,
  exportUserDataJson,
  escapeCsvCell,
} from '@/services/export.service';
import { getAnalyticsReport } from '@/services/analytics.service';
import { searchAllEntities } from '@/services/search.service';
import { enforceRateLimit } from '@/lib/auth/rate-limit';
import { RateLimitBucketModel } from '@/models/RateLimitBucket';
import { requestPasswordRecovery, completePasswordRecovery } from '@/lib/auth/recovery';
import { getUserSettings, updateUserSettings } from '@/services/settings.service';
import { UserSettingsModel } from '@/models/UserSettings';
import * as transactionService from '@/services/transaction.service';
import { hashPassword, verifyPassword } from '@/lib/auth/password';

let replSet: MongoMemoryReplSet;

async function seedTestUser(email: string, openingBalancePaise = 50_000_00) {
  const passwordHash = await hashPassword('StrongPass123');
  return withDbTransaction(async (session) => {
    const [user] = await UserModel.create(
      [{ name: email.split('@')[0] || 'User', email, passwordHash, tokenVersion: 0 }],
      { session },
    );
    await initializeUserWorkspace(
      user!._id,
      { openingAccountName: 'HDFC Savings', openingBalancePaise },
      session,
    );
    const acc = await AccountModel.findOne({ userId: user!._id }).session(session);
    return { userId: user!._id.toString(), accountId: acc!._id.toString() };
  });
}

describe('KAASU End-to-End Financial Scenarios (MongoDB Replica Set ACID)', () => {
  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    process.env.MONGODB_URI = replSet.getUri('kaasu_test');
    resetMongooseCacheForTests();
    await connectDB();
  }, 120000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (replSet) {
      await replSet.stop();
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  beforeEach(async () => {
    const collections = await mongoose.connection.db!.collections();
    for (const col of collections) {
      await col.deleteMany({});
    }
  });

  it('reviews statement duplicates, atomically records a batch, and prevents durable reimports', async () => {
    const { userId, accountId } = await seedTestUser('statement@example.com', 100000);
    const other = await seedTestUser('statement-other@example.com');
    const row = {
      row: 2,
      date: '2026-01-01',
      type: 'expense' as const,
      amountRupees: '125.50',
      description: 'Groceries',
      occurrence: 1,
    };
    const input = { accountId, rows: [row] };
    expect(await previewStatement(userId, input)).toEqual([
      { row: 2, alreadyImported: false, possibleDuplicate: false },
    ]);
    await expect(importStatement(other.userId, input)).rejects.toThrow(/account/);
    const saved = await withIdempotency(
      userId,
      'POST:/api/statement-import',
      'test-import',
      input,
      async () => ({ status: 201, data: await importStatement(userId, input) }),
    );
    expect(saved.data).toEqual({ imported: 1, skipped: 0 });
    expect((await AccountModel.findById(accountId))!.currentBalancePaise).toBe(87450);
    expect(await importStatement(userId, input)).toEqual({ imported: 0, skipped: 1 });
    const similar = { accountId, rows: [{ ...row, description: 'Different shop' }] };
    expect(await previewStatement(userId, similar)).toEqual([
      { row: 2, alreadyImported: false, possibleDuplicate: true },
    ]);
    await expect(importStatement(userId, similar)).rejects.toThrow(/duplicate/);
    await expect(
      importStatement(userId, {
        ...similar,
        rows: [{ ...similar.rows[0]!, allowPossibleDuplicate: true }],
      }),
    ).resolves.toEqual({ imported: 1, skipped: 0 });
    expect((await AccountModel.findById(accountId))!.currentBalancePaise).toBe(74900);
  });

  it('keeps portfolio snapshots separate from balances, exports them, and rejects stale edits', async () => {
    const { userId, accountId } = await seedTestUser('wealth@example.com', 12345);
    const other = await seedTestUser('wealth-other@example.com');
    const h = {
      name: 'Example fund',
      kind: 'mutual_fund' as const,
      source: 'Folio A',
      identifier: 'ABC',
      units: '10.123',
      costRupees: '100.00',
      valueRupees: '125.00',
      asOf: '2026-01-01',
    };
    expect(await getPortfolio(userId)).toEqual({ revision: 0, holdings: [] });
    const saved = await savePortfolio(userId, { revision: 0, holdings: [h] });
    expect(saved).toMatchObject({ revision: 1, holdings: [h] });
    expect(await getPortfolio(other.userId)).toEqual({ revision: 0, holdings: [] });
    await expect(savePortfolio(userId, { revision: 0, holdings: [] })).rejects.toThrow(/changed/);
    expect((await AccountModel.findById(accountId))!.currentBalancePaise).toBe(12345);
    const exported = await exportUserDataJson(userId);
    expect(exported.portfolio).toMatchObject({ revision: 1, holdings: [h] });
    await expect(savePortfolio(userId, { revision: 1, holdings: [h, h] })).rejects.toThrow(
      /distinct/,
    );
    expect(await savePortfolio(userId, { revision: 1, holdings: [] })).toMatchObject({
      revision: 2,
      holdings: [],
    });
  });
  it('rejects an archived default account and rolls back the update', async () => {
    const { userId, accountId } = await seedTestUser('archive@kaasu.test');
    await createAccount(userId, { name: 'Spare', type: 'cash', openingBalanceRupees: '0' });
    await expect(
      updateAccount(userId, accountId, { isArchived: true, isDefault: true }),
    ).rejects.toThrow(/archived account/);
    const account = await AccountModel.findById(accountId);
    expect(account?.isArchived).toBe(false);
    expect(account?.isDefault).toBe(true);
  });

  it('exports all transactions beyond the first page', async () => {
    const { userId, accountId } = await seedTestUser('export@kaasu.test');
    await TransactionModel.insertMany(
      Array.from({ length: 105 }, (_, i) => ({
        userId,
        accountId,
        type: 'expense',
        amountPaise: 100,
        date: new Date('2026-12-17T06:30:00Z'),
        description: `Export row ${i}`,
      })),
    );
    const exported = await exportUserDataJson(userId);
    expect(exported.transactions).toHaveLength(105);
    expect(new Set(exported.transactions.map((tx) => tx.id)).size).toBe(105);
  });

  it('rolls back the ledger and idempotency record together when response persistence fails', async () => {
    const { userId, accountId } = await seedTestUser('lock@kaasu.test');
    const handler = async () => ({
      status: 201,
      data: await createStandaloneTransaction(userId, {
        type: 'expense',
        amountRupees: '100',
        accountId,
        date: '2026-12-17',
        description: 'Atomic expense',
      }),
    });
    const spy = vi
      .spyOn(IdempotencyRecordModel, 'updateOne')
      .mockRejectedValueOnce(new Error('Response storage unavailable'));
    await expect(withIdempotency(userId, 'test', 'atomic', {}, handler)).rejects.toThrow(
      /storage unavailable/,
    );
    spy.mockRestore();
    expect(await TransactionModel.countDocuments({ userId })).toBe(0);
    expect(await IdempotencyRecordModel.countDocuments({ userId })).toBe(0);
    expect((await AccountModel.findById(accountId))?.currentBalancePaise).toBe(5000000);
    const retried = await withIdempotency(userId, 'test', 'atomic', {}, handler);
    const replayed = await withIdempotency(userId, 'test', 'atomic', {}, handler);
    expect(retried.replayed).toBe(false);
    expect(replayed.replayed).toBe(true);
    expect(await TransactionModel.countDocuments({ userId })).toBe(1);
    expect((await AccountModel.findById(accountId))?.currentBalancePaise).toBe(4990000);
  });

  it('serializes concurrent duplicate requests without debiting twice', async () => {
    const { userId, accountId } = await seedTestUser('duplicate@kaasu.test');
    const handler = async () => ({
      status: 201,
      data: await createStandaloneTransaction(userId, {
        type: 'expense',
        amountRupees: '10',
        accountId,
        date: '2026-12-17',
        description: 'Concurrent request',
      }),
    });
    const results = await Promise.all([
      withIdempotency(userId, 'test', 'same-key', {}, handler),
      withIdempotency(userId, 'test', 'same-key', {}, handler),
    ]);
    expect(results[0].data.id).toBe(results[1].data.id);
    expect(await TransactionModel.countDocuments({ userId })).toBe(1);
    await expect(
      withIdempotency(userId, 'test', 'same-key', { changed: true }, handler),
    ).rejects.toThrow(/different request/);
  });

  it('keeps default account preferences in sync and rolls back invalid profile updates', async () => {
    const { userId, accountId } = await seedTestUser('settings@kaasu.test', 0);
    const second = await createAccount(userId, {
      name: 'Cash',
      type: 'cash',
      openingBalanceRupees: '0',
    });
    await updateUserSettings(userId, { defaultAccountId: second.id });
    expect((await AccountModel.findById(second.id))?.isDefault).toBe(true);
    expect((await AccountModel.findById(accountId))?.isDefault).toBe(false);
    await expect(
      updateUserSettings(userId, { name: 'Should roll back', monthlyBudgetRupees: '-1' }),
    ).rejects.toThrow();
    expect((await getUserSettings(userId)).name).not.toBe('Should roll back');
    await updateAccount(userId, second.id, { isArchived: true });
    expect((await getUserSettings(userId)).defaultAccountId).toBe(accountId);
    expect((await UserSettingsModel.findOne({ userId }))?.defaultAccountId?.toString()).toBe(
      accountId,
    );
    await updateAccount(userId, second.id, { isArchived: false });
    expect((await AccountModel.findById(second.id))?.isArchived).toBe(false);
  });

  it('uses shared atomic rate limits for concurrent requests', async () => {
    await RateLimitBucketModel.init();
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () => enforceRateLimit('shared-key', 3, 60000)),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(5);
    expect((await RateLimitBucketModel.findOne())?.count).toBe(8);
  });

  it('delivers recovery links without leaking tokens and consumes each token once', async () => {
    const { userId } = await seedTestUser('recovery@kaasu.test');
    vi.stubEnv('ALLOW_DEV_RESET_TOKEN', 'false');
    vi.stubEnv('RESEND_API_KEY', 'test-key');
    vi.stubEnv('EMAIL_FROM', 'Kaasu <test@kaasu.local>');
    vi.stubEnv('AUTH_URL', 'https://kaasu.example');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ id: 'email-test' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await requestPasswordRecovery('recovery@kaasu.test');
    expect(result.devResetToken).toBeUndefined();
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body);
    const token = /token=([a-f0-9]+)/.exec(body.text)?.[1];
    expect(token).toHaveLength(64);
    const results = await Promise.allSettled([
      completePasswordRecovery(token!, 'NewPassword123'),
      completePasswordRecovery(token!, 'OtherPassword123'),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const user = await UserModel.findById(userId).select('+passwordHash +resetTokenHash');
    expect(user?.tokenVersion).toBe(1);
    expect(user?.resetTokenHash).toBeNull();
  });

  it('fails honestly when recovery email is unavailable and revokes failed delivery tokens', async () => {
    await seedTestUser('mailfailure@kaasu.test');
    vi.stubEnv('ALLOW_DEV_RESET_TOKEN', 'false');
    vi.stubEnv('RESEND_API_KEY', '');
    await expect(requestPasswordRecovery('mailfailure@kaasu.test')).rejects.toThrow(
      /temporarily unavailable/,
    );
    vi.stubEnv('RESEND_API_KEY', 'test-key');
    vi.stubEnv('EMAIL_FROM', 'test@kaasu.local');
    vi.stubEnv('AUTH_URL', 'https://kaasu.example');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Unavailable', { status: 503 })));
    await expect(requestPasswordRecovery('mailfailure@kaasu.test')).rejects.toThrow(
      /could not send/,
    );
    const user = await UserModel.findOne({ email: 'mailfailure@kaasu.test' }).select(
      '+resetTokenHash',
    );
    expect(user?.resetTokenHash).toBeNull();
  });

  it('exports a stable snapshot while new transactions arrive', async () => {
    const { userId, accountId } = await seedTestUser('snapshot@kaasu.test');
    await TransactionModel.insertMany(
      Array.from({ length: 105 }, (_, i) => ({
        userId,
        accountId,
        type: 'expense',
        amountPaise: 100,
        date: new Date(),
        description: `Original ${i}`,
      })),
    );
    const original = transactionService.listTransactions;
    let inserted = false;
    vi.spyOn(transactionService, 'listTransactions').mockImplementation(async (uid, filter) => {
      const result = await original(uid, filter);
      if (filter?.limit === 100 && !inserted) {
        inserted = true;
        await mongoose.connection.db!.collection('transactions').insertOne({
          userId: new mongoose.Types.ObjectId(userId),
          accountId: new mongoose.Types.ObjectId(accountId),
          type: 'expense',
          amountPaise: 100,
          date: new Date(),
          createdAt: new Date(),
          description: 'Concurrent insert',
          isReversed: false,
        });
      }
      return result;
    });
    const snapshot = await exportUserDataJson(userId);
    expect(snapshot.transactions).toHaveLength(105);
    expect(new Set(snapshot.transactions.map((t) => t.id)).size).toBe(105);
    expect(await TransactionModel.countDocuments({ userId })).toBe(106);
  });

  it('tracks partial EMI splits, rejects excess prepayment, and cancels the old schedule on closure', async () => {
    const { userId, accountId } = await seedTestUser('partial-emi@kaasu.test');
    const detail = await createLoan(userId, {
      lender: 'Bank',
      name: 'Partial EMI',
      loanType: 'personal',
      principalRupees: '1200',
      interestRatePercent: 12,
      interestType: 'reducing',
      tenureMonths: 12,
      firstEmiDate: '2027-01-01',
      startDate: '2026-12-17',
    });
    const first = detail.installments[0]!;
    await recordEmiPayment(userId, detail.loan.id, {
      accountId,
      installmentId: first.id,
      amountRupees: '20',
      date: '2026-12-17',
    });
    const partial = await getLoanDetail(userId, detail.loan.id);
    expect(partial.payments[0]?.principalComponentPaise).toBe(800);
    expect(partial.payments[0]?.interestComponentPaise).toBe(1200);
    expect(partial.loan.outstandingPrincipalPaise).toBe(119200);
    const analytics = await getAnalyticsReport(
      userId,
      { months: 1 },
      new Date('2026-12-17T12:00:00Z'),
    );
    expect(
      analytics.expenseByCategory.reduce((sum, category) => sum + category.totalPaise, 0),
    ).toBe(analytics.totals.expensePaise);
    expect(analytics.dailySpending.reduce((sum, day) => sum + day.totalPaise, 0)).toBe(
      analytics.totals.expensePaise,
    );
    const dashboard = await getDashboardSummary(userId, new Date('2026-12-17T12:00:00Z'));
    expect(
      dashboard.monthlySpendingByCategory.reduce((sum, category) => sum + category.totalPaise, 0),
    ).toBe(dashboard.currentMonthExpensePaise);
    await expect(
      recordEmiPayment(userId, detail.loan.id, {
        accountId,
        amountRupees: '9999',
        isPrepayment: true,
        date: '2026-12-17',
      }),
    ).rejects.toThrow(/exceeds/);
    await recordEmiPayment(userId, detail.loan.id, {
      accountId,
      amountRupees: '1192',
      isPrepayment: true,
      date: '2026-12-17',
    });
    const closed = await getLoanDetail(userId, detail.loan.id);
    expect(closed.loan.status).toBe('closed');
    expect(closed.installments.every((i) => i.status === 'cancelled')).toBe(true);
    await expect(
      recordEmiPayment(userId, detail.loan.id, {
        accountId,
        amountRupees: '1',
        isPrepayment: true,
        date: '2026-12-17',
      }),
    ).rejects.toThrow(/closed/);
  });

  it('exports CSV records beyond the old 5000-row cap', async () => {
    const { userId, accountId } = await seedTestUser('csv-all@kaasu.test');
    await TransactionModel.insertMany(
      Array.from({ length: 5001 }, (_, i) => ({
        userId,
        accountId,
        type: 'expense',
        amountPaise: 100,
        date: new Date(),
        description: `CSV ${i}`,
      })),
    );
    const csv = await exportTransactionsCsv(userId);
    expect(csv.trim().split('\r\n')).toHaveLength(5002);
    expect(csv).toContain('CSV 5000');
  });

  it('rolls back an income that would overflow an exact account balance', async () => {
    const { userId, accountId } = await seedTestUser('overflow@kaasu.test');
    await AccountModel.updateOne(
      { _id: accountId },
      { $set: { currentBalancePaise: Number.MAX_SAFE_INTEGER } },
    );
    await expect(
      createStandaloneTransaction(userId, {
        type: 'income',
        amountRupees: '0.01',
        accountId,
        date: '2026-12-17',
        description: 'Overflow',
      }),
    ).rejects.toThrow(/balance range/);
    expect(await TransactionModel.countDocuments({ userId })).toBe(0);
    expect((await AccountModel.findById(accountId))?.currentBalancePaise).toBe(
      Number.MAX_SAFE_INTEGER,
    );
  });

  it('finds people by names with spaces and transactions by notes', async () => {
    const { userId, accountId } = await seedTestUser('search@kaasu.test');
    await createPerson(userId, { name: 'Meera QA' });
    await createStandaloneTransaction(userId, {
      type: 'expense',
      amountRupees: '1',
      accountId,
      date: '2026-12-17',
      description: 'Different description',
      notes: 'Meera QA trip',
    });
    const results = await searchAllEntities(userId, 'Meera QA');
    expect(results.people[0]?.name).toBe('Meera QA');
    expect(results.transactions[0]?.description).toBe('Different description');
  });

  it('hashes and verifies passwords securely with Argon2id', async () => {
    const hashed = await hashPassword('KaasuSecure99!');
    expect(hashed).toContain('$argon2id$');
    expect(await verifyPassword(hashed, 'KaasuSecure99!')).toBe(true);
    expect(await verifyPassword(hashed, 'WrongPassword')).toBe(false);
  });

  it('Scenarios A & B: Lending ₹10,000 then receiving partial repayment ₹3,000', async () => {
    const { userId, accountId } = await seedTestUser('alice@kaasu.test', 50_000_00);
    const person = await createPerson(userId, { name: 'Ravi' });

    // Scenario A — Lend ₹10,000
    const lent = await createObligation(userId, {
      direction: 'lent',
      personId: person.id,
      accountId,
      amountRupees: '10000',
      date: '2026-12-10',
    });

    let dash = await getDashboardSummary(userId, new Date('2026-12-17T10:00:00Z'));
    expect(dash.totalAvailableBalancePaise).toBe(40_000_00);
    expect(dash.outstandingReceivablesPaise).toBe(10_000_00);
    expect(dash.currentMonthExpensePaise).toBe(0);
    expect(dash.currentMonthIncomePaise).toBe(0);

    // Scenario B — Partial repayment received ₹3,000
    const rep = await recordRepayment(userId, {
      obligationId: lent.id,
      accountId,
      amountRupees: '3000',
      date: '2026-12-12',
    });

    expect(rep.obligation.remainingAmountPaise).toBe(7_000_00);
    expect(rep.obligation.status).toBe('partially_repaid');

    dash = await getDashboardSummary(userId, new Date('2026-12-17T10:00:00Z'));
    expect(dash.totalAvailableBalancePaise).toBe(43_000_00);
    expect(dash.outstandingReceivablesPaise).toBe(7_000_00);
    expect(dash.currentMonthIncomePaise).toBe(0);
  });

  it('Scenarios C & D: Borrowing ₹20,000 then repaying ₹5,000', async () => {
    const { userId, accountId } = await seedTestUser('bob@kaasu.test', 10_000_00);
    const person = await createPerson(userId, { name: 'Karthik' });

    // Scenario C — Borrow ₹20,000
    const borrowed = await createObligation(userId, {
      direction: 'borrowed',
      personId: person.id,
      accountId,
      amountRupees: '20000',
      date: '2026-12-10',
    });

    let dash = await getDashboardSummary(userId, new Date('2026-12-17T10:00:00Z'));
    expect(dash.totalAvailableBalancePaise).toBe(30_000_00);
    expect(dash.outstandingPayablesPaise).toBe(20_000_00);
    expect(dash.currentMonthIncomePaise).toBe(0);

    // Scenario D — Repay ₹5,000
    const rep = await recordRepayment(userId, {
      obligationId: borrowed.id,
      accountId,
      amountRupees: '5000',
      date: '2026-12-14',
    });

    expect(rep.obligation.remainingAmountPaise).toBe(15_000_00);
    dash = await getDashboardSummary(userId, new Date('2026-12-17T10:00:00Z'));
    expect(dash.totalAvailableBalancePaise).toBe(25_000_00);
    expect(dash.outstandingPayablesPaise).toBe(15_000_00);
    expect(dash.currentMonthExpensePaise).toBe(0);
  });

  it('Scenario E: Independent balances with the same person are NEVER auto-offset', async () => {
    const { userId, accountId } = await seedTestUser('charlie@kaasu.test', 50_000_00);
    const personA = await createPerson(userId, { name: 'Person A' });

    await createObligation(userId, {
      direction: 'lent',
      personId: personA.id,
      accountId,
      amountRupees: '10000',
      date: '2026-12-05',
    });
    await createObligation(userId, {
      direction: 'borrowed',
      personId: personA.id,
      accountId,
      amountRupees: '4000',
      date: '2026-12-06',
    });

    const detail = await getPersonDetail(userId, personA.id);
    expect(detail.outstandingReceivablesPaise).toBe(10_000_00);
    expect(detail.outstandingPayablesPaise).toBe(4_000_00);
    expect(detail.lendingRecords).toHaveLength(1);
    expect(detail.borrowingRecords).toHaveLength(1);
  });

  it('Scenario F: EMI overdue detection, payment recording, and idempotent duplicate protection', async () => {
    const { userId, accountId } = await seedTestUser('diana@kaasu.test', 1_00_000_00);

    const created = await createLoan(userId, {
      lender: 'HDFC Bank',
      name: 'Bike Loan',
      loanType: 'vehicle',
      principalRupees: '100000',
      interestRatePercent: 12,
      interestType: 'reducing',
      startDate: '2026-11-01',
      tenureMonths: 12,
      firstEmiDate: '2026-12-01',
    });

    expect(created.installments).toHaveLength(12);
    const firstEmi = created.installments[0]!;

    // On Dec 17, Dec 1 unpaid EMI MUST be overdue — NEVER auto-paid!
    const beforePay = await getLoanDetail(
      userId,
      created.loan.id,
      new Date('2026-12-17T10:00:00Z'),
    );
    expect(beforePay.installments[0]!.status).toBe('overdue');
    expect(beforePay.installments[0]!.paidAmountPaise).toBe(0);

    // Record payment via idempotency wrapper twice with same key -> NO double counting!
    const emiRupees = (firstEmi.scheduledAmountPaise / 100).toFixed(2);
    const payload = {
      installmentId: firstEmi.id,
      accountId,
      amountRupees: emiRupees,
      date: '2026-12-17',
    };

    const firstCall = await withIdempotency(
      userId,
      `POST:/api/loans/${created.loan.id}/installments`,
      'emi-idem-key-001',
      payload,
      async () => ({
        status: 201,
        data: await recordEmiPayment(userId, created.loan.id, payload),
      }),
    );
    expect(firstCall.replayed).toBe(false);

    const duplicateCall = await withIdempotency(
      userId,
      `POST:/api/loans/${created.loan.id}/installments`,
      'emi-idem-key-001',
      payload,
      async () => ({
        status: 201,
        data: await recordEmiPayment(userId, created.loan.id, payload),
      }),
    );
    expect(duplicateCall.replayed).toBe(true);

    const afterPay = await getLoanDetail(userId, created.loan.id, new Date('2026-12-17T10:00:00Z'));
    expect(afterPay.installments[0]!.status).toBe('paid');
    expect(afterPay.loan.totalPaidPaise).toBe(firstEmi.scheduledAmountPaise);

    // Attempting a second payment on the already-paid installment with a new key MUST fail
    await expect(recordEmiPayment(userId, created.loan.id, payload)).rejects.toThrow(
      /already fully paid/,
    );
  });

  it('Scenario G: Strict user data isolation denies cross-user access', async () => {
    const userA = await seedTestUser('usera@kaasu.test', 25_000_00);
    const userB = await seedTestUser('userb@kaasu.test', 25_000_00);

    const txA = await createStandaloneTransaction(userA.userId, {
      type: 'expense',
      amountRupees: '1500',
      date: '2026-12-15',
      accountId: userA.accountId,
      description: 'Private Expense',
    });

    const personA = await createPerson(userA.userId, { name: 'Secret Contact' });

    await expect(getTransactionById(userB.userId, txA.id)).rejects.toThrow(/not found/i);
    await expect(getPersonDetail(userB.userId, personA.id)).rejects.toThrow(/not found/i);
    await expect(reverseTransaction(userB.userId, txA.id)).rejects.toThrow(/not found/i);
  });

  it('Scenario H: Concurrent repayments against the same balance prevent overpayment', async () => {
    const { userId, accountId } = await seedTestUser('race@kaasu.test', 50_000_00);
    const person = await createPerson(userId, { name: 'Vikram' });

    const lent = await createObligation(userId, {
      direction: 'lent',
      personId: person.id,
      accountId,
      amountRupees: '7000',
      date: '2026-12-10',
    });

    // Fire two simultaneous full-settlement requests of ₹7,000 each
    const results = await Promise.allSettled([
      recordRepayment(userId, {
        obligationId: lent.id,
        accountId,
        amountRupees: '7000',
        date: '2026-12-15',
      }),
      recordRepayment(userId, {
        obligationId: lent.id,
        accountId,
        amountRupees: '7000',
        date: '2026-12-15',
      }),
    ]);

    const succeeded = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(succeeded).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const detail = await getPersonDetail(userId, person.id);
    expect(detail.outstandingReceivablesPaise).toBe(0);
    expect(detail.repayments).toHaveLength(1);
    expect(detail.repayments[0]!.amountPaise).toBe(7_000_00);
  });

  it('reverses standalone transactions safely and protects CSV export against formula injection', async () => {
    const { userId, accountId } = await seedTestUser('rev@kaasu.test', 20_000_00);
    const tx = await createStandaloneTransaction(userId, {
      type: 'expense',
      amountRupees: '2500',
      date: '2026-12-15',
      accountId,
      description: 'Accidental double entry',
    });

    let dash = await getDashboardSummary(userId, new Date('2026-12-17T10:00:00Z'));
    expect(dash.totalAvailableBalancePaise).toBe(17_500_00);

    const rev = await reverseTransaction(userId, tx.id);
    expect(rev.reversed.isReversed).toBe(true);
    await expect(reverseTransaction(userId, rev.counterEntry.id)).rejects.toThrow(
      /Reversal entries cannot/,
    );
    await expect(reverseTransaction(userId, tx.id)).rejects.toThrow(/already been reversed/);

    dash = await getDashboardSummary(userId, new Date('2026-12-17T10:00:00Z'));
    expect(dash.totalAvailableBalancePaise).toBe(20_000_00);
    expect(dash.currentMonthExpensePaise).toBe(0);

    expect(escapeCsvCell('=CMD()')).toBe("'=CMD()");
    expect(escapeCsvCell('Coffee, Tea')).toBe('"Coffee, Tea"');
  });

  it('tracks credit card spend, bill payment transfers, metadata edits, and reversals atomically', async () => {
    const { userId, accountId: bankId } = await seedTestUser('cards@kaasu.test', 80_000_00);

    const card = await createAccount(userId, {
      name: 'HDFC Millennia',
      type: 'credit_card',
      openingBalanceRupees: '-5000',
      institution: 'HDFC Bank',
      last4: '4821',
      creditLimitRupees: '200000',
      billingDay: 15,
      dueDay: 5,
    });

    expect(card.creditLimitPaise).toBe(200_000_00);
    expect(card.billingDay).toBe(15);
    expect(card.dueDay).toBe(5);
    expect(card.currentBalancePaise).toBe(-5_000_00);

    // Updating card name must NOT clear credit limit / billingDay / dueDay
    const renamed = await updateAccount(userId, card.id, { name: 'HDFC Regalia' });
    expect(renamed.creditLimitPaise).toBe(200_000_00);
    expect(renamed.billingDay).toBe(15);
    expect(renamed.dueDay).toBe(5);

    // Spend ₹2,500 on the credit card: expenses rise, card bill due becomes ₹7,500, bank cash stays ₹80,000
    await createStandaloneTransaction(userId, {
      type: 'expense',
      amountRupees: '2500',
      date: '2026-12-16',
      accountId: card.id,
      description: 'Flight booking',
    });

    let dash = await getDashboardSummary(userId, new Date('2026-12-17T10:00:00Z'));
    expect(dash.totalAvailableBalancePaise).toBe(80_000_00);
    expect(dash.currentMonthExpensePaise).toBe(2_500_00);
    expect(dash.accounts.find((a) => a.id === card.id)?.currentBalancePaise).toBe(-7_500_00);

    // Pay full ₹7,500 card bill from bank via transfer: bank drops to ₹72,500, card clears to ₹0, expenses stay ₹2,500
    const payment = await createStandaloneTransaction(userId, {
      type: 'transfer',
      amountRupees: '7500',
      date: '2026-12-17',
      accountId: bankId,
      toAccountId: card.id,
      description: 'Card bill payment — HDFC Regalia',
    });

    dash = await getDashboardSummary(userId, new Date('2026-12-17T10:00:00Z'));
    expect(dash.totalAvailableBalancePaise).toBe(72_500_00);
    expect(dash.currentMonthExpensePaise).toBe(2_500_00);
    expect(dash.accounts.find((a) => a.id === card.id)?.currentBalancePaise).toBe(0);

    // Reversing bill payment atomically restores bank cash to ₹80,000 and card due to -₹7,500
    await reverseTransaction(userId, payment.id);
    dash = await getDashboardSummary(userId, new Date('2026-12-17T10:00:00Z'));
    expect(dash.totalAvailableBalancePaise).toBe(80_000_00);
    expect(dash.accounts.find((a) => a.id === card.id)?.currentBalancePaise).toBe(-7_500_00);
  });
  it('reports verified card statements separately and builds a recorded 7-day review without treating investments as cash', async () => {
    const { userId, accountId } = await seedTestUser('weekly-review@example.test');
    await createAccount(userId, {
      name: 'Investments',
      type: 'investment',
      openingBalanceRupees: '100000',
    });
    const card = await createAccount(userId, {
      name: 'Statement card',
      type: 'credit_card',
      openingBalanceRupees: '-5000',
    });
    await updateAccount(userId, card.id, {
      statement: { statementDate: '2026-12-10', dueDate: '2026-12-28', remainingRupees: '1000' },
    });
    await createAccount(userId, {
      name: 'Unverified card',
      type: 'credit_card',
      openingBalanceRupees: '-10000',
    });
    await createStandaloneTransaction(userId, {
      type: 'expense',
      accountId,
      amountRupees: '100',
      description: 'Groceries',
      date: '2026-12-17',
    });
    const report = await getAnalyticsReport(
      userId,
      { months: 3 },
      new Date('2026-12-22T12:00:00Z'),
    );
    expect(report.weeklyReview).toMatchObject({
      startDate: '2026-12-16',
      endDate: '2026-12-22',
      incomePaise: 0,
      expensePaise: 10000,
      entryCount: 1,
    });
    expect(report.cashCommitments).toMatchObject({
      cashPaise: 4990000,
      cardStatementsPaise: 100000,
      cardsToVerify: 1,
      afterRecordedPaise: 4890000,
    });
    expect(
      (await getDashboardSummary(userId)).accounts.find((a) => a.id === card.id)
        ?.currentBalancePaise,
    ).toBe(-500000);
  });
  it('validates import categories and refuses card credits as income before ledger mutation', async () => {
    const { userId, accountId } = await seedTestUser('categorized-import@kaasu.test', 100000);
    const other = await seedTestUser('categorized-other@kaasu.test');
    const category = await CategoryModel.findOne({ userId, kind: 'expense' });
    const foreign = await CategoryModel.findOne({ userId: other.userId, kind: 'expense' });
    const incomeCategory = await CategoryModel.findOne({ userId, kind: 'income' });
    const row = {
      row: 2,
      date: '2026-01-02',
      type: 'expense' as const,
      amountRupees: '25.15',
      description: 'Groceries',
      occurrence: 1,
    };
    for (const invalid of [foreign, incomeCategory]) {
      await expect(
        importStatement(userId, {
          accountId,
          rows: [{ ...row, categoryId: invalid!._id.toString() }],
        }),
      ).rejects.toThrow(/category/);
    }
    expect((await AccountModel.findById(accountId))!.currentBalancePaise).toBe(100000);
    await importStatement(userId, {
      accountId,
      rows: [{ ...row, categoryId: category!._id.toString() }],
    });
    expect(
      (
        await TransactionModel.findOne({ userId, description: 'Groceries' })
      )?.categoryId?.toString(),
    ).toBe(category!._id.toString());
    expect((await AccountModel.findById(accountId))!.currentBalancePaise).toBe(97485);
    const card = await createAccount(userId, {
      name: 'Credit card',
      type: 'credit_card',
      openingBalanceRupees: '-1000',
    });
    const input = {
      accountId: card.id,
      rows: [{ ...row, description: 'Card payment', type: 'income' as const }],
    };
    expect((await previewStatement(userId, input))[0]).toMatchObject({
      blockedReason: expect.any(String),
      reviewReason: expect.any(String),
    });
    await expect(importStatement(userId, input)).rejects.toThrow(/Card credits/);
    expect((await AccountModel.findById(card.id))!.currentBalancePaise).toBe(-100000);
  });
  it('merges selected portfolio snapshots server-side without overwriting newer valuations', async () => {
    const { userId } = await seedTestUser('portfolio-plan@kaasu.test');
    const holding = {
      name: 'Fund',
      kind: 'mutual_fund' as const,
      source: 'Folio',
      identifier: '',
      units: '',
      costRupees: '100.00',
      valueRupees: '120.00',
      asOf: '2026-01-03',
    };
    const other = { ...holding, name: 'Other fund' };
    await savePortfolio(userId, { revision: 0, holdings: [holding, other] });
    await expect(
      savePortfolio(userId, {
        revision: 1,
        mode: 'import',
        holdings: [{ ...holding, asOf: '2026-01-01' }],
      }),
    ).rejects.toThrow(/newer/);
    const result = await savePortfolio(userId, {
      revision: 1,
      mode: 'import',
      holdings: [{ ...holding, valueRupees: '130.00', asOf: '2026-01-04' }],
    });
    expect(result.revision).toBe(2);
    expect(result.holdings).toMatchObject([
      { ...holding, valueRupees: '130.00', asOf: '2026-01-04' },
      other,
    ]);
    await expect(
      savePortfolio(userId, { revision: 1, mode: 'import', holdings: [holding] }),
    ).rejects.toThrow(/changed/);
  });
  it('keeps dashboard month and budget correct at the IST boundary, and aligns custom month buckets', async () => {
    const { userId, accountId } = await seedTestUser('calendar-report@kaasu.test');
    await updateUserSettings(userId, { monthlyBudgetRupees: '2500' });
    for (const [date, amountRupees] of [
      ['2026-01-02', '20'],
      ['2026-01-29', '90'],
      ['2026-02-02', '30'],
      ['2026-02-25', '80'],
    ]) {
      await createStandaloneTransaction(userId, {
        type: 'expense',
        accountId,
        date: date!,
        amountRupees: amountRupees!,
        description: 'Test expense',
      });
    }
    const dashboard = await getDashboardSummary(userId, new Date('2026-01-31T18:31:00Z'));
    expect(dashboard.systemStatus.monthLabel).toBe('February 2026');
    expect(dashboard.monthlyBudgetPaise).toBe(250000);
    const report = await getAnalyticsReport(
      userId,
      { startDate: '2026-01-01', endDate: '2026-02-28' },
      new Date('2026-02-02T12:00:00Z'),
    );
    expect(report.monthlyComparison.map((m) => [m.monthKey, m.expensePaise])).toEqual([
      ['2026-01', 11000],
      ['2026-02', 11000],
    ]);
    expect(report.totals.expensePaise).toBe(22000);
    expect(report.monthOverMonth).toMatchObject({
      currentExpensePaise: 3000,
      previousExpensePaise: 2000,
      comparisonThroughDay: 2,
      expenseDeltaPaise: 1000,
    });
  });
});
