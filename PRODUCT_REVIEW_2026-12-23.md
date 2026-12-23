# Kaasu — product, design and engineering review

## Product direction

Kaasu should be a calm, trustworthy personal money book for Indian users: record money, understand what remains, see what is due, and reconcile with evidence. Cash, card debt, personal receivables/payables, loan principal and independently valued investments are different quantities. Do not suggest they are one interchangeable balance, or display unknowable values as zero.

Keep the existing dark/light monochrome vault, editorial headings, numeric typography, and optional living tree. The tree is an expression of recorded cash, not a score or a judgement. Remain free: no paid tiers, ads, upgrade prompts, paid data integrations or new external services in this iteration. Hosting, email and GitHub usage are still subject to their existing quotas and terms; a free-to-use product is not a promise of unlimited free infrastructure.

## What the existing application does well

| Area | Existing capability and judgement |
| --- | --- |
| Daily ledger | Bank, cash, UPI, wallet and credit card accounts; income, expense, transfer, balance adjustments, transaction search/filter, metadata editing and explicit reversals. Exact integer paise and transactional balance updates are worth preserving. |
| People and obligations | Lent and borrowed balances, repayments, due dates and reminders are separate, not netted. Keep that clarity. Sharing a reminder is not proof of delivery. |
| Cards and loans | Recorded card statements/debt and EMI schedules have distinct accounting semantics. Unknown loan principal and unverified card dues must stay explicitly unknown. |
| Wealth | Manual or CSV/TSV snapshots of mutual funds, stocks, ETFs and other assets. Not live prices; no browser scraping or credential collection. |
| Data ownership | CSV and JSON export, session revocation, password recovery, scoped queries and hashed passwords. |
| Platforms | Next.js responsive PWA and Expo React Native app with encrypted account-scoped queue/caches and widgets. Actual device validation is separate from browser and unit results. |

## Findings and implementation

### 1. User psychology and human behavior

- Users need to know exactly what will change before they submit financial data. An ambiguous debit or credit is not proof of spending or income. Bulk import now excludes explicit transfer/refund/repayment-like descriptions and unsupported card credits. The review shows the selected debit/credit totals and estimated next ledger balance. Individual review and confirmation remain mandatory; description hints are conservative, not a classifier or guarantee.
- Users expect the privacy choice to be respected after refresh and navigation, not reset silently. Home concealment is remembered per account in the browser tab and on the native device. Home waits for that preference before showing amounts. This is a shoulder-surfing aid, not encryption, authentication or a whole-app lock.
- Early users need a low-effort starting point. The existing opening-balance setup now links directly to statement import. Balance adjustments still are not income.
- Be careful with comparison and goal feedback. The monthly target on Home is optional, displays only recorded expenses, and says how much remains or is above the target without making unsolicited financial recommendations. Comparisons now identify elapsed days in the current and earlier month, rather than comparing a partial month to an entire month with no explanation.

### 2. UX and interaction

- Statement imports: assign an optional valid category to each selected row, see the balance impact, skip known duplicates and review possible duplicates separately. Explicit card credits cannot be imported as income, even through the API; use a proper payment/adjustment action instead. Existing fingerprints and idempotency remain independent of categorization. The balance preview uses the loaded account, so is intentionally an estimate, not a live bank balance or a lock on concurrent entries.
- Portfolio: select which holdings to import, see existing/new classifications, and exclude an older or absent valuation when it would replace a known one. On refresh, indexed editing drafts and old import selections are cleared rather than risk editing the wrong holding. Explicit manual editing is still allowed. A dated, mixed-date portfolio must not be represented as the value of the entire portfolio on one day.
- Home: expose the monthly spending target, timestamp the full ledger snapshot, remove redundant overview microcopy, and retain the signature tree and existing quick actions. Exact monthly chart values can be expanded as text.
- Native Insights: no blank error page or silently overwritten range. Failed loads offer retry, cached reports are marked, and delayed results are ignored if a newer request was started.
- File reads disable conflicting import actions while the selected file is being read.

### 3. UI and accessibility

The prior mobile Home capture showed the correct signature visual system, but redundant headings, multiple upper-case labels, a long set of financial sections and a relatively late detailed trend. This iteration preserves the vault, theme, serif/mono typography and account links. It improves financial hierarchy through a quieter Home heading, dated status, meaningful spending target, clearer import row structure and an expandable exact-value chart. Use existing tokens rather than introducing another brand palette.

New controls have explicit labels, checkbox/radio semantics, disabled states, and native feedback. Spending meters have accessible progress semantics. The Home trend uses simple paired bars and a semantic monthly values list rather than requiring mouse hover. No claim of full manual WCAG conformance is made.

### 4. Front end and backend

- Removed Home's direct Recharts dependency in favor of lightweight CSS bars; detailed Insights retains richer charts. The tree remains lazily mounted. No new runtime dependencies.
- Selected statement categories are verified for account ownership, active status and matching income/expense kind on the server. The transaction is atomic; invalid categories or unsupported card credits cannot change balances.
- Portfolio has a backwards-compatible, explicit server import mode. It merges selected rows additively against the expected revision; an old or missing value cannot silently overwrite a known newer snapshot. The legacy replace mode remains for deliberate editing/deleting. Optimistic revision checks prevent concurrent overwrite.
- Correct month labels at the IST boundary. Historical reports build buckets from the requested calendar range, capped at 24 months; query the selected range and current comparison window rather than the entire intervening history. Financial query projections omit unused transaction fields, while integer-paise calculation remains in the domain logic.
- A resolved MongoDB connection promise no longer prevents a later reconnection attempt. Unexpected API logs omit raw exception messages that may contain sensitive values.
- Web sign-out/session loss clears cached data and mutation retry state. A delayed previous-session response cannot be applied to the next session. Native and web require the actual success envelope, so an unexpected HTTP 200 (e.g., proxy response) cannot be interpreted as a completed financial operation.
- Added standard Ubuntu quality checks for pushes/PRs, with isolated integration data and no production secrets. Web and mobile verification do not require a macOS runner. Native IPA/APK packaging still needs its existing platform-specific lifecycle.

## Product strategy and long-term value

**Core loop:** record or import → review balances and upcoming commitments → reconcile/correct → repeat. An effortless, accurate loop is more valuable than features that only increase navigation count.

**Differentiation:** a user-controlled, INR-first, locally familiar financial record that keeps lending/borrowing, EMIs and investment snapshots together without requiring bank login or card credentials. Data portability and transparent limitations should be product features, not footnotes. Do not claim live bank feeds, live NAVs, automated bill settlement, regulated account aggregation or investment recommendations.

**Retention:** the existing commitments list, optional tree, monthly target, weekly review and repeatable imports provide legitimate reasons to return without pressure, engagement streaks, surprise notifications or monetization. Measure usability through consenting beta users (successfully record a transaction, import a statement, correct an entry, review a card payment, and return the next week). No analytics SDK or tracking service is introduced.

## Prioritized next work

| Priority | Action | Why / acceptance |
| --- | --- | --- |
| P0 | Full account-deletion lifecycle | Reauthenticate, prevent orphan/concurrent writes, remove every account-owned collection and clear native private data/queue with an explicit recovery policy. Verify rollback and retention/backups policy; do not ship a superficial delete button. |
| P0 | Physical-device release testing | Verify Android/iOS biometric prompts, storage interruption, widget notification privacy, sign-out, offline queue, file/share behavior, keyboard and screen-reader focus. Test installable signed/distributed builds; a browser or typecheck is insufficient. Verify hosted iOS runner acquisition independently. |
| P0 | Ledger reconciliation workflow | Add verified balance/date history and explicit correction delta against the recorded account. Verify transfer/card/refund paths and concurrent writes; no silent rewriting or invented income. |
| P1 | Import coverage | Collect anonymized, consented sample formats; support explicit column mapping and review for nonstandard statements. Add safe transfer/payment matching before broader card-credit import. Avoid PDF OCR/password extraction claims until tested. |
| P1 | Recurring transactions and goals | Draft upcoming entries based on confirmed user templates, never automatically mark dues paid. Keep goals separate from cash and liabilities. |
| P1 | Accessibility and usability beta | Conduct real-device text scaling, keyboard, contrast, VoiceOver/TalkBack, long labels and slow network studies. Ask users whether they understand recorded vs actual balances. |
| P2 | Portfolio history and possible supported feeds | Preserve dated portfolio versions and use confirmed, legitimate sources only. Study costs/terms/consent before implementing any provider, never promise that connections remain free. |
| P2 | Infrastructure and recovery | Verify real-user backup/restore procedures, capacity/cost ceilings, dependency-update process, incident handling and documented support. |

No production deploy, live customer data migration, banking connection or paid service is part of this change.

## Verification on the updated source

- Web: TypeScript, ESLint, production Next.js build; 97 automated tests across 14 files, including 28 isolated MongoDB integration scenarios.
- Native: TypeScript and all 8 unit tests now pass with the checked-in mobile dependencies. These use mocked storage/network interfaces, not a signed installable build.
- Chromium production server: financial workflow and session-independent import checks passed on disposable records. Import and wealth pages passed at 375×812, 402×874, 768×1024 and 1440×1000 in both themes.
- The Chromium responsive matrix recorded 422 checks across authenticated and anonymous routes, themes, viewports and interactions with zero recorded errors. The checks include clipped monetary content, record overflow, navigation breakpoints and theme persistence, with automated accessibility checks on selected views.
- WebKit production-server workflows and route checks passed at 375×812 and 402×874. The initial combined run reached the end of Chromium verification but could not find WebKit in the sandbox browser cache. The remaining checks passed after pointing Playwright to the installed browser directory and selecting WebKit with `KAASU_QA_BROWSER=webkit`.
- All 9 standalone Playwright tests passed across desktop Chromium, mobile Chromium and mobile WebKit. All 10 production-server full-stack QA checks passed in the targeted rerun, including session revocation. This is an isolated local production build, not the public deployment.
- Review captures are generated locally under `artifacts/` (ignored, test data only). Exact-value Home chart, spending target, snapshot label and import review were inspected in the browser output. Automated checks do not replace manual assistive technology or physical device testing.
- Standard Linux CI covers builds and isolated API smoke tests; actual GitHub execution must be verified after pushing the workflow. No production deployment was performed.
