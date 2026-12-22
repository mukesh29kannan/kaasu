# KAASU — Personal Finance Command Centre

**KAASU** (*Money / Cash*) is a mobile-first personal finance management system built for India (`INR ₹`, `en-IN`, `Asia/Kolkata`).

**Product policy:** Kaasu is free for all users, without subscriptions or gated features. It is a recorded money book, not a live bank feed or payment service. See [this release implementation](./PRODUCT_IMPLEMENTATION_FREE.md) for scope and launch gates.

---

## Core Architecture & Financial Guarantees

- **Integer Paise Engine (`src/lib/money/`)**: All monetary values are validated and persisted as integer paise (`₹1,250.75 = 125075`). Floating-point `parseFloat()` is never used for money calculations.
- **Strict Accounting Semantics**:
  - Cash balance, Income, Expenses, Money Lent (Receivables), Money Borrowed (Payables), Transfers, Loan Principal, and EMI Outflows are tracked independently — never collapsed into misleading single numbers.
  - Lending reduces cash and increases receivables without inflating expenses.
  - Borrowing increases cash and payables without inflating income.
  - Repayments update exact linked records atomically with concurrency guards preventing overpayment.
- **Independent Person Ledgers**: A person can simultaneously owe you money while you owe them money without automatic offsetting.
- **Honest Loan & EMI Engine**: Due dates passing never mark an EMI paid; unpaid past-due installments become `overdue`. Principal/interest splits are never fabricated when loan terms are incomplete.
- **MongoDB ACID Transactions & Idempotency**: Multi-document mutations execute inside MongoDB Replica Set transactions with `Idempotency-Key` protection and immutable `AuditLog` entries.
- **Reversals Over Deletion**: Standalone transactions are reversed via auditable counter-entries instead of destructive deletion.
- **Mobile-first PWA**: Designed for iPhone 17 (`402×874`) with safe-area insets, 44px touch targets, bottom navigation, Keyboard-accessible Command Palette (`Cmd/Ctrl + K`), adaptive desktop sidebar, and a privacy-first Service Worker that never caches private `/api/*` data.

---

## Technology Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS, Radix UI, Lucide Icons, Motion, Recharts, Sonner, `cmdk`, `next-themes`
- **Backend**: Next.js Route Handlers (REST), Zod validation, layered domain services (`src/services/`)
- **Database**: MongoDB 7+ & Mongoose (Replica Set required for multi-document ACID transactions)
- **Authentication**: Auth.js v5 (`next-auth`), Argon2id (`@node-rs/argon2`), HTTP-only cookies, CSRF protection, `tokenVersion` revocation, forgot/reset password flow
- **Testing**: Vitest, React Testing Library, `mongodb-memory-server` (Replica Set integration suite), Playwright (Desktop + iPhone 17 E2E suite)

---

## Local Setup

### Prerequisites
- Node.js `>= 20.18` (tested on `v22.14.0`)
- npm `>= 10`
- MongoDB 7+ running as a **Replica Set** (via Docker `docker-compose.yml` or MongoDB Atlas)

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env.local` and fill in values:
```bash
cp .env.example .env.local
```

Generate a cryptographically secure `AUTH_SECRET`:
```bash
openssl rand -base64 32
```

Required variables:

| Variable | Description | Example |
| --- | --- | --- |
| `MONGODB_URI` | MongoDB Replica Set or Atlas URI | `mongodb://localhost:27017/kaasu?replicaSet=rs0&directConnection=true` |
| `AUTH_SECRET` | 32-byte random base64 secret for Auth.js JWE sessions | `<generated-secret>` |
| `AUTH_URL` | Canonical application origin | `http://localhost:3000` |
| `NEXT_PUBLIC_APP_URL` | Public URL | `http://localhost:3000` |
| `AUTH_TRUST_HOST` | Set `true` behind Vercel/Nginx/Cloudflare proxies | `true` |

### 3. Enable Replica Set on Your Existing Local MongoDB (No Docker Needed)
KAASU intentionally refuses to fall back to unsafe non-transactional multi-document updates. If you already have MongoDB installed locally on `mongodb://localhost:27017/`, enable single-node replica set mode once (preserves all existing databases):

1. Open `C:\Program Files\MongoDB\Server\<version>\bin\mongod.cfg` as Administrator and uncomment/add:
   ```yaml
   replication:
     replSetName: "rs0"
   ```
2. Restart the MongoDB Windows service in an Administrator PowerShell:
   ```powershell
   Restart-Service MongoDB
   ```
3. Initialize `rs0` (uses the bundled Node driver — no `mongosh` required):
   ```bash
   npm run db:init-rs
   ```
4. Set `MONGODB_URI` in `.env` / `.env.local`:
   ```env
   MONGODB_URI=mongodb://127.0.0.1:27017/kaasu?replicaSet=rs0&directConnection=true
   ```

#### Alternative: Docker Single-Node Replica Set
```bash
docker compose up -d
```

#### Alternative: MongoDB Atlas
1. Create a free M0 or dedicated cluster on MongoDB Atlas (Atlas clusters are replica sets by default).
2. Whitelist your IP / deployment egress IPs and create a least-privilege database user (`readWrite` on the `kaasu` database).
3. Set `MONGODB_URI` in `.env.local` to your `mongodb+srv://...` connection string.

### 4. Run development server
```bash
npm run dev
```
Open `http://localhost:3000` — unauthenticated visitors are routed to the sign-in screen (`/login`). Choose Create an account (`/register`) to create your first account with default INR accounts and categories.

---

## Scripts & Quality Verification

```bash
npm run typecheck         # TypeScript strict mode check (tsc --noEmit)
npm run lint              # ESLint check
npm run test:unit         # Financial engine + UI component unit tests (Vitest)
npm run test:integration  # MongoDB Replica Set ACID scenario tests (Scenarios A–H)
npm run test:fullstack    # Isolated production APIs, Chrome/WebKit workflows and accessibility
npm run test:e2e          # Smoke tests against an already running application
npm run build             # Production Next.js build
npm run start             # Start production server
```

---

The native app has its own lockfile and test dependencies. From the repository root:

```bash
cd mobile
npm ci
npm run typecheck
npm test
```

After installing mobile dependencies, `npm run test:mobile` at the repository root runs the same suite.

---

## Production Build & Deployment Checklist

1. **Build Verification**:
   ```bash
   npm ci
   npm run typecheck
   npm run lint
   npm run build
   ```
2. **Environment Configuration**:
   - Provision a production MongoDB Atlas cluster (M10+ recommended for production SLA & automated backups).
   - Set `AUTH_SECRET` (unique per environment), `MONGODB_URI`, `AUTH_URL=https://your-domain.com`, `AUTH_TRUST_HOST=true`, `NODE_ENV=production`.
   - Never use local development tokens or `.env.local` secrets in production.
3. **Hosting**:
   - **Vercel / Node.js**: Deploy directly with Node 22 runtime (`serverExternalPackages: ['@node-rs/argon2', 'mongoose']` is already configured in `next.config.ts`).
   - Enforce HTTPS / TLS 1.3 at the edge (HSTS header is enabled by default).
4. **Database Backup & Recovery**:
   - Enable **MongoDB Atlas Continuous Cloud Backup** (Point-in-Time Recovery) or schedule encrypted daily `mongodump --oplog` snapshots stored in immutable object storage (S3/GCS with versioning).
   - Periodically test restoring backups to a staging cluster and verifying account balances against ledger transactions.
5. **Production Security Considerations**:
   - Rate limiting uses shared MongoDB fixed-window buckets with TTL cleanup; configure the reverse proxy to replace forwarded-IP headers.
   - Configure `RESEND_API_KEY`, a verified `EMAIL_FROM`, and canonical `AUTH_URL` for password-recovery delivery. Test real inbox delivery with your own provider; the automated suite uses a local stub. Development token exposure requires an explicit opt-in and is disabled in production.
   - Review `AuditLog` entries regularly; never log raw credentials or tokens.
   - Do not modify `public/sw.js` to cache `/api/*` or authenticated HTML routes.

---

## Project Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Layered design, accounting matrix, and security controls
- [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) — Phase-by-phase progress and verification log
- [CHANGELOG.md](./CHANGELOG.md) — Engineering changelog

## Current engineering audit

See [PROJECT_AUDIT.md](./PROJECT_AUDIT.md) for tested features, fixes, the paper-and-forest design system, reproduction commands, and remaining production limitations.

## Mobile release review

See [RELEASE_REVIEW.md](./RELEASE_REVIEW.md) for the application-wide design and feature work, regression coverage and deployment requirements. Development and production builds use separate output directories (`.next` and `.next-production`). Run `npx playwright install webkit` once, then `npm run test:fullstack` for the complete local verification suite. Screenshots are saved under `artifacts/`.
