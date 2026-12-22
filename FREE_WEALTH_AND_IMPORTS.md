# Kaasu free statement and wealth workflows

## What's implemented
- Web and native Wealth screens: manual investment snapshots, edit/remove, CSV/TSV review and consolidation by source plus identifier (or name), recorded allocation, partial valuation coverage and unrealized change only where both cost and value are known.
- Portfolio state is scoped to the authenticated account, revision-protected against stale writes, separate from the cash ledger and included in JSON export.
- Web CSV/TSV file upload or paste; native paste. Explicit account selection, preview, individual review and atomic posting of up to 200 ordinary income/expense rows. Durable row fingerprint and possible-duplicate flags guard reimports; original files are not uploaded.
- Recognizes standard date/description/type/amount or date/description/debit/credit headers and common aliases. Validations and rejected rows are displayed. Ordinary transactions only: use existing dedicated flows for transfers, credit-card payments, refunds, borrowing/lending and repayments. No balance opening adjustment is inferred.
- No new paid APIs or subscriptions, browser-bank scraping, email/SMS permissions, credential storage or market-data feed.

## Scope and honest limitations
- PDF and password-protected CAS extraction is not implemented; users copy/export holdings to a CSV/TSV template. Bank statements vary, and unsupported exports need conversion. Native file picker is not implemented; paste is supported.
- Snapshot values and cost are supplied by the user. AMFI terms restrict reuse; no shared price feed is embedded without a confirmed permission. No automatic AA, broker, Gmail or biller connection is activated. No trade execution or investment recommendations.
- Existing investment account balances and detailed holdings are kept separate to avoid double counting. No speculative net-worth history or XIRR without transaction history. Valuations carry dates; unknowns aren't treated as zero.
- Existing infrastructure still incurs operating costs. Physical device testing, account deletion, and deployment remain separate release gates.

## Verification
- 64 web unit tests (including 5 new import/portfolio tests), 25 ACID database integration tests (including 2 new scenarios); web and native TypeScript checks and web ESLint passed.
- Isolated production build (NEXT_DIST_DIR=.next-production) passed; all 10 full-stack checks passed. Chromium verified both new routes in dark/light themes at 375x812, 402x874, 768x1024 and 1440x1000. At 402x874 the actual holding add, holdings CSV, statement import and duplicate reimport flows passed.
- No live financial accounts or production data used; native physical-device test remains outstanding. The regular development build directory was subject to a dev/production cache collision, resolved for QA by the isolated directory.
