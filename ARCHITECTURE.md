# KAASU — System Architecture

## 1. Architectural Overview

KAASU follows a layered full-stack architecture inside Next.js App Router with strict separation between presentation, API routing, domain logic, financial engine, and persistence:

```
┌────────────────────────────────────────────────────────────────────┐
│ Presentation Layer (src/app, src/components, src/features)         │
│ - Mobile-first responsive UI (iPhone 17 primary, Desktop adaptive) │
│ - Server-owned amounts; UI computes display progress and percentages                          │
├────────────────────────────────────────────────────────────────────┤
│ API Route Layer (src/app/api/*)                                    │
│ - Auth.js session enforcement (userId strictly from session)       │
│ - Zod schema validation & idempotency key extraction               │
│ - Uniform JSON envelopes & safe error mapping                      │
├────────────────────────────────────────────────────────────────────┤
│ Service & Domain Layer (src/services/*)                            │
│ - Account, Transaction, People, Lending/Borrowing, Loan/EMI,       │
│   Dashboard, Analytics, Search, Export, Audit, Idempotency         │
│ - MongoDB Replica Set multi-document ACID transactions             │
├────────────────────────────────────────────────────────────────────┤
│ Financial Engine (src/lib/money/*)                                 │
│ - Safe decimal string -> integer paise parser (zero parseFloat)    │
│ - en-IN INR formatter (Intl.NumberFormat)                          │
│ - Pure, unit-tested accounting calculations & EMI schedule engine  │
├────────────────────────────────────────────────────────────────────┤
│ Persistence Layer (src/models/*, src/lib/db/*)                     │
│ - Mongoose strict schemas with userId scoping & compound indexes   │
│ - AuditLog & IdempotencyRecord collections                         │
└────────────────────────────────────────────────────────────────────┘
```

## 2. Accounting Semantics & Financial Rules

| Event | Cash Balance | Income | Expense | Receivables | Payables | Loan Principal |
| --- | --- | --- | --- | --- | --- | --- |
| Income | +Amount | +Amount | — | — | — | — |
| Expense | -Amount | — | +Amount | — | — | — |
| Transfer | -From / +To | — | — | — | — | — |
| Money Lent | -Amount | — | — | +Amount | — | — |
| Money Borrowed | +Amount | — | — | — | +Amount | — |
| Repayment Received | +Amount | — | — | -Amount | — | — |
| Repayment Paid | -Amount | — | — | — | -Amount | — |
| EMI Payment | -Amount | — | +Interest (only if known) | — | — | -Principal (only if known) |

- **No Automatic Offsetting**: Person-to-user receivables and user-to-person payables are stored and reported separately.
- **No Inferred Principal/Interest**: If a loan lacks complete amortization inputs, KAASU records cash outflow without fabricating principal reduction or interest expense.
- **No Auto-Paid EMIs**: Passing a due date transitions an unpaid installment to `overdue`, never `paid`.
- **Reversals Over Deletion**: Financial ledger entries are reversed with auditable counter-entries rather than silently erased.

## 3. Security & Privacy Architecture

- **Authentication**: Auth.js v5 with Argon2id (`@node-rs/argon2`) password hashing, HTTP-only SameSite cookies, built-in CSRF protection, and `tokenVersion` revocation checks.
- **Authorization**: Every Mongoose query and mutation enforces `{ userId: session.user.id }`. Document IDs belonging to other users return `404` / `403`.
- **Concurrency & Idempotency**: Financial mutations accept an `Idempotency-Key` header and use MongoDB multi-document transactions with atomic conditional guards to prevent double-counting and overpayment.
- **Headers & Caching**: API responses return `Cache-Control: no-store`. Service worker never caches `/api/*` or authenticated HTML routes.

## Transaction and delivery updates

`withDbTransaction` uses Mongoose transaction async-local storage and reuses a current session for nested services. `dbAll` executes service queries sequentially inside a transaction, retaining parallel reads outside one. An idempotency record is acquired and completed inside the same transaction as its financial writes and audit entries. Snapshot exports use that same boundary to keep pagination stable during concurrent writes.

Authentication pages remain reachable with a revoked cookie. Server layouts and API handlers verify the session and database token version; middleware checks cookie presence only and imports no Node-only authentication library. Custom mutations reject browser Origins that differ from the canonical `AUTH_URL`. MongoDB TTL buckets provide shared fixed-window rate limits.

Password recovery has a configurable email adapter and single-use hashed tokens. Tests use a local email stub and disposable MongoDB data. Production requires a verified sender and provider credentials. See [RELEASE_REVIEW.md](./RELEASE_REVIEW.md) for the feature and acceptance record.
