# Unreleased — 18 December 2026

- Completed the paper/forest design across every existing screen, shared controls and mobile sheets.
- Added editing/restoration, contextual ledger actions, balance corrections and full-history navigation.
- Made idempotency and financial mutations atomic, guarded balance overflow, fixed defaults, partial EMI splits and consistent interest analytics.
- Added shared rate limiting, snapshot exports, email recovery, single-use reset tokens and revoked-session handling.
- Replaced custom overlays/native confirmations with accessible dialogs and improved chart labels, focus and keyboard behavior.
- Added private-data-safe offline caching, iOS PNG icons and separate development/production build outputs.
- Verified with 58 unit/integration tests, complete mobile workflows in Chrome/WebKit, 50 route checks and 9 browser smoke tests.

---

# Changelog

All notable changes to **KAASU** are documented in this file.

## [2.0.0] - 2026-12-17
### Complete Luxury Fintech UI/UX Redesign (CRED-Inspired)
- Established Deep Black (`#080808`), Dark Charcoal (`#111111`), Sculpted Obsidian Card (`#171717`), Off-White (`#F5F5F0`), Muted Grey (`#888888`), and Brushed Champagne Gold (`#D4AF6A`) luxury design system with light mode gallery theme.
- Redesigned Dashboard (`/home`) with personalized time-of-day greeting, Black-Metal Hero Liquidity Vault (`CurrencyTicker` + `RadialGauge`), 6-month trend mini-chart, quick action tiles, EMI summary, accounts grid, recent transactions, and expense breakdown.
- Redesigned Transactions (`/activity`) with IST date grouping (`Today`, `Yesterday`, formatted dates), merchant/category Lucide iconography, collapsible filters, and receipt-style Transaction Detail sheet.
- Redesigned Insights (`/insights`) with live Budget Utilization (connected to `/api/settings`), Savings Progress ring, and custom luxury obsidian-and-gold Recharts visualizations.
- Unified Auth, People, Lending/Borrowing, Loans/EMI, Settings, Command Palette, Mobile Bottom Navigation, 404, Error, and Offline pages under the new design system while preserving 100% of APIs, database schemas, and financial accounting accuracy.

## [1.1.0] - 2026-12-17
### Creative Redesign, Palette & Onboarding Polish
- Adopted custom 5-color palette across dark/light themes, PWA manifest/icons, and Recharts charts: Powder Blush (`#FFA69E`), Eggshell (`#FAF3DD`), Icy Aqua (`#B8F2E6`), Light Blue (`#AED9E0`), and Blue Slate (`#5E6472`).
- Added Animata-inspired motion component library in `src/components/animata/` (`CurrencyTicker`, `GibberishText`, `TypingText`, `SpotlightCard`, `SwipeButton`, `RadialGauge`, `BlurFade`, `WaveReveal`).
- Redesigned Auth screens with split-pane architectural terminal showcase and streamlined `/register` to Name, Email, and Password only (removed initial bank account/balance prompt).
- Upgraded App Shell with spring `layoutId` navigation pills and a floating iPhone 17 dock, and rebuilt `/home` into an asymmetric Bento Command Centre.
- Added explicit dev-only opt-in `ALLOW_UNSAFE_STANDALONE_DB=true` for standalone local MongoDB alongside `npm run db:init-rs` replica-set initializer.

## [1.0.0] - 2026-12-17

### Phase 0 — Workspace Inspection & Setup
- Initialized Next.js 15 (App Router), React 19, TypeScript strict mode (`noUncheckedIndexedAccess`, `noImplicitOverride`), Tailwind CSS, ESLint, Prettier, Vitest, and Playwright.
- Added MongoDB single-node replica set `docker-compose.yml`, `.env.example`, `README.md`, `ARCHITECTURE.md`, `IMPLEMENTATION_STATUS.md`, and `CHANGELOG.md`.

### Phase 1 — Design System & Application Shell
- Created centralized dark (default) and light mode CSS design tokens with `tabular-nums`, subtle grid surfaces, iOS safe-area insets, and reduced-motion accessibility.
- Built reusable UI component library (`Button`, `Input`, `Select`, `Textarea`, `Card`, `Badge`, `SheetDialogContent` adaptive modal/mobile bottom sheet, `MoneyDisplay`, `TransactionRow`, `EmptyState`, `ErrorState`, `Skeleton`).
- Built adaptive Application Shell: collapsible Desktop Sidebar, iPhone-first 4-section Bottom Navigation + Quick-Add FAB, verified `/api/health` system status indicator, Theme Selector, Profile Menu, and Raycast-style Global Command Palette (`Cmd/Ctrl + K`).

### Phase 2 — Terminal Login & Authentication
- Implemented Auth.js v5 (`next-auth`) with Argon2id (`@node-rs/argon2`) password hashing, HTTP-only cookies, CSRF protection, Edge middleware route protection, `tokenVersion` session revocation, and forgot/reset password flow.
- Built developer workstation terminal Login (`/login`), Registration (`/register`), Forgot Password (`/forgot-password`), and Reset Password (`/reset-password`) flows.

### Phase 3 — Database & Domain Foundation
- Built strict Mongoose models with compound user-scoped indexes and uniqueness constraints: `User`, `UserSettings`, `Account`, `Category`, `Person`, `Obligation`, `Repayment`, `Loan`, `LoanInstallment`, `Transaction`, `AuditLog`, `IdempotencyRecord`.
- Implemented MongoDB Replica Set multi-document ACID transaction helper (`withDbTransaction`) with zero unsafe fallback.
- Implemented `Idempotency-Key` protection and sanitized `AuditLog` tracking.

### Phase 4 — Financial Engine
- Built integer paise parser (`parseRupeesToPaise`, zero `parseFloat()`), `en-IN` INR formatter (`formatPaise`, `formatPaiseCompact`), pure accounting semantics engine (`src/lib/money/accounting.ts`), and honest Loan/EMI schedule engine (`src/lib/money/loans.ts`).

### Phases 5–7 — Core Financial Modules
- **Accounts & Transactions (`/activity`)**: Full CRUD, multi-criteria filtering, debounced search, sorting, pagination, metadata editing, and audited reversals.
- **People, Lending, Borrowing & Repayments (`/people`, `/people/[id]`, `/lending`, `/borrowing`)**: Independent non-offset person-wise receivables and payables ledgers, partial & full repayments with atomic concurrency guards.
- **Loans & EMI (`/loans`, `/loans/[id]`)**: Transparent reducing/flat/unknown EMI schedules, overdue detection (never auto-marked paid), partial & full EMI payments, and prepayments.

### Phases 8–10 — Dashboard, Insights, Search, Settings & Exports
- Connected real-time database-backed Dashboard (`/home`) with strictly separated financial KPIs, overdue alerts, accounts strip, spending summary, upcoming EMIs, and recent transactions.
- Built Recharts Insights & Analytics (`/insights`) anchored in `Asia/Kolkata` timezone boundaries (zero fabricated chart data).
- Built Global Search (`/api/search`), Category Management, Preferences, Session Revocation (`/settings`), RFC-4180 formula-safe CSV export, and JSON snapshot export (`/api/export`).

### Phase 11 — PWA & Mobile Polish
- Added `public/manifest.json`, SVG app icons & Apple touch icon, privacy-first `public/sw.js` (never caches `/api/*` or authenticated HTML), `/offline` fallback page, and global React Error Boundary.

### Phases 12–13 — QA, Verification & Deployment Documentation
- Verified TypeScript strict check, ESLint, unit tests, MongoDB Replica Set ACID integration tests (Scenarios A–H), Playwright E2E suite, and production build.
- Documented local setup, Docker/Atlas MongoDB Replica Set deployment, backups, and security hardening in `README.md`.
