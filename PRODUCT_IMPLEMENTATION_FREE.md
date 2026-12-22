# Kaasu product implementation – free release (22 December 2026)

## Product policy

- Kaasu is free for every user. No subscription, premium tier, upgrade prompts, ads or paid feature gates are introduced.
- Kaasu records and organizes personal money. It does not connect to live bank balances, transmit payments or make investment recommendations.
- Keep the current monochrome dark/light design, editorial typography, vault layout and restrained motion. The living balance tree is optional, not a financial wellness score.

## Implemented in this iteration

- Active liquid cash excludes credit cards and investments. Receiving a loan still increases recorded cash, while borrowing is tracked independently.
- Credit cards distinguish ledger outstanding from the manually verified statement date, actual due date and remaining amount. Configured recurring due days are not actual statements. Unknown limits remain unknown; statement snapshots never create or modify transactions.
- The commitments screen consolidates overdue and dated payments/receipts, including the next 12 upcoming EMI installments, and links to detailed full loan schedules. Payables and receivables are separate.
- Initial ledger setup explains a balance correction versus income. Expense/income entry supports a description fallback. Home screen privacy removes financial content from that screen until revealed, with other screens unaffected.
- The living tree is optional on the web and is mounted only when opened. Existing pause, visibility and reduced-motion behavior is retained.
- Insights replaces the speculative month-end cash forecast display with recorded cash minus dated commitments through month-end and explicit incomplete-data warnings. It includes a 7-day recorded ledger summary.
- SMS imports check same date, account, type and exact amount before recording; identical legitimate purchases are allowed after review. Default Android builds omit inbox-reading permissions; paste/import is supported. Native receiver code remains for separately approved configurations, which must explicitly add SMS permissions and enable smsAutoDetect.
- Native offline mutations use account-scoped, chunked SecureStore records, preserve pending entries on sign-out/expiry and flag unknown/permanent failures for reconciliation rather than silently dropping them. Legacy unscoped queue data is quarantined; it is not replayed for an arbitrary account.
- Reminder cooldowns sync to the account on the server, respect agreed repayment dates and require explicit follow-up confirmation. Sharing does not signal delivery. Native widgets hide financial amounts by default; notification body avoids amounts/names.
- No production server endpoint can be edited while signed in.

## Launch blockers and subsequent improvements

- Complete account-deletion lifecycle, strong reauthorization and cleanup of all user-owned records, backups, queued entries and native widget/private data; test concurrent writes and rollback before offering irreversible deletion. Existing export/session revocation remains available.
- Physical Android/iOS verification: encrypted storage interruption/recovery, actual OS permission behavior, notification/widget privacy, biometric prompts, migration from old builds, release signing, app-store review. Browser and TS tests do not establish native device behavior.
- Provide a secure, ownership-confirmed recovery/export flow for the old unscoped offline queue. Its content is never silently replayed or attributed to the currently signed-in account.
- Add a robust CSV import preview with explicit account/category mapping, per-row validation, duplicate review and idempotent retry; existing CSV/JSON export and SMS import remain.
- Add confirmed recurring-entry templates, savings goals, configurable reminder preferences and usability research/opt-in privacy-safe measurement. All features remain free when introduced.
- Manually verified statements are snapshots, not a bank reconciliation feed. They must be updated after payments/purchases; a balance change is a useful but incomplete staleness signal.
- No production deployment, real bank access, real payments, or external data migration was performed.

## Verification of this iteration

- 59 web unit tests; 23 isolated MongoDB transaction/integration tests; 5 native offline-queue tests with mocked network/SecureStore.
- Web TypeScript and ESLint checks; native TypeScript check; production Next.js build.
- Production full-stack smoke suite: all 10 checks passed using an isolated database and mail server.
- Browser smoke matrix passed Chromium at 375×812, 402×874, 768×1024 and 1440×1000; WebKit at 375×812 and 402×874. The checks cover route rendering, overflow, currency wrapping, mobile expense entry, home privacy, tree mount/unmount and its reduced-motion behavior, and theme switching. The browser matrix ran immediately before the final commitments refresh-only change, which passed TypeScript and ESLint.
- Native tests are not a substitute for physical Android/iOS release verification. No production data was used or changed.

## Free statement and wealth follow-up

See [FREE_WEALTH_AND_IMPORTS.md](./FREE_WEALTH_AND_IMPORTS.md) for the subsequent implementation. CSV/TSV imports and dated portfolio snapshots now exist on web/native; PDF extraction and regulated/paid live connections remain unavailable.
