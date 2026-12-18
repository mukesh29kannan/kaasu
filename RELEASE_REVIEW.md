# Kaasu — mobile release review

Date: 18 December 2026 (Asia/Kolkata). This is an engineering verification record, not a promise that every possible defect has been eliminated.

## Product and design coverage

The shared design now covers overview, activity and filters, people and person detail, lending, borrowing, loans and loan detail, insights, settings, registration, login, password recovery/reset, offline, 404 and error states. All share the forest/paper palette, editorial opening, layered cards, sculpted controls, safe-area spacing, accessible focus styles and mobile bottom-sheet forms. The workspace sheet exposes every page from a 402px screen; desktop keeps its sidebar. Motion follows the system preference, and pointer tilt is restricted to fine hover pointers.

Shared components include `PageIntro`, `DepthSurface`, `ArtBackdrop`, `LedgerSculpture`, `StatusScreen`, `PasswordInput`, focus-managed confirmation dialogs, account/category editors, consistent inputs, buttons, charts and skeletons. Decorative layers are hidden from assistive technology and cannot intercept taps.

## Completed functionality and integrity fixes

- Balance-correction forms record signed adjustments without inflating income or expenses.
- Account editing, zero-balance archival, restoration and synchronized default preferences. A remaining balance must be moved before archival; history is preserved.
- Category editing, archival/restoration, accessible color selection and search navigation to category-filtered activity.
- Person-specific lending/borrowing and repayment forms preselect the correct person and obligation. Contact fields can be cleared.
- Loan metadata editing; interest-first allocation for known partial EMI schedules with explicit split overrides; overpayment/closed-loan protection; original unpaid schedule entries shown as cancelled after principal closure, never invented payments. Revised lender schedules are not fabricated after a prepayment.
- Paginated activity supports account, category, person and loan history. Detail pages link to the full history instead of presenting a capped list as the complete ledger.
- The financial mutation, audit records and idempotency replay response commit in the same MongoDB transaction. Nested services reuse the session, and their queries inherit it. Concurrent requests sharing a key cannot debit twice. Failed transactions roll back both the mutation and its replay record.
- Financial account increments guard the safe-integer range atomically. Domain writes and audits are transactional. Invalid query parameters, budgets and component amounts return validation errors.
- JSON and CSV exports use a snapshot transaction. CSV no longer silently stops at 5,000 records. JSON includes complete transactions, loan installments and preferences.
- Rate limits use atomic MongoDB buckets with TTL cleanup, shared by application instances. Rate-limit responses include `Retry-After`.
- Recovery supports a Resend-compatible email endpoint, server-side token hashing, single-use atomic consumption, expiry and session revocation. Missing email configuration and delivery failure produce honest unavailable states. Failed sends revoke their token. Development token exposure requires an explicit flag and is disabled in production.
- Same-origin browser mutation checks use the configured public URL, including deployments with an internal application hostname. API authentication and page layouts validate session revocation against the database. Revoked sessions can return to sign-in without a redirect loop.
- Retry keys survive a lost response while the form remains open; simultaneous identical submissions share one request. Stale data requests cannot overwrite newer filter results.
- Search uses server matches without hiding note/contact matches through a second client filter. The command dialog and workspace sheet trap focus, support Escape and restore focus.
- PWA assets include PNG icons for iOS. Only explicit public assets and the offline fallback are cached; API data, private HTML and RSC payloads are excluded. Offline retry returns to the overview.
- Production builds use `.next-production`, while development uses `.next`, preventing an active development instance from corrupting production QA output. The middleware does only a fast cookie-presence redirect; cryptographic and revocation checks remain on the server. The previous Auth.js Edge compilation warning is removed.

## Running the checks

```powershell
npm ci
npm run lint
npm run test
npm run format:check
npm run build
npx playwright install webkit
npm run test:fullstack
```

The full-stack runner starts a disposable MongoDB replica set, a local email stub and a production server. It never uses personal application data or sends real emails. It checks API contracts, real mobile workflows, accessibility with axe, responsive layouts, both appearance modes, reduced motion, offline privacy and the Playwright smoke projects. Installed Chrome is used for Chromium; Playwright provides WebKit. Screenshots and machine-readable accessibility results are written to `artifacts/`.

## Deployment configuration still supplied by the owner

Set a strong `AUTH_SECRET`, production replica-set `MONGODB_URI`, canonical HTTPS `AUTH_URL`, `RESEND_API_KEY` and verified `EMAIL_FROM`. Leave `EMAIL_API_URL` unset for Resend, or configure a trusted compatible gateway. Keep `ALLOW_DEV_RESET_TOKEN=false` and `ALLOW_UNSAFE_STANDALONE_DB=false` on public servers. The sender/domain and actual inbox delivery cannot be verified without the owner's provider credentials. The adapter follows the [Resend send-email contract](https://github.com/resend/resend-openapi/blob/main/resend.yaml).

Use a trusted reverse proxy that replaces forwarded-IP headers, enable database backups and monitor failed requests. Idempotency keys are retained for 24 hours; requests after that retention window are new operations. The explicit standalone development opt-in does not provide financial atomicity. Large exports are snapshot-consistent but currently buffered in memory; very large datasets should use a queued/streamed export.

WebKit viewport tests approximate Safari rendering. Physical iPhone 17 safe areas, the on-screen keyboard, VoiceOver and Home Screen installation still need a hardware acceptance pass. No actual production deployment or external email delivery has been performed in this workspace.

## Final verification — 18 December 2026

| Check | Result |
| --- | --- |
| Production build, isolated output | PASS (35/35 pages) |
| TypeScript, ESLint, Prettier | PASS |
| Unit and replica-set integration | PASS — 58 tests, 8 files |
| Full mobile workflows | PASS — Chrome and WebKit |
| Authenticated route checks | PASS — 50 checks across 10 routes and 5 engine/viewport combinations |
| Playwright smoke | PASS — 9 tests across desktop Chrome, mobile Chrome and mobile WebKit |
| Horizontal overflow / uncaught page errors | None in the route checks |
| Automated accessibility | PASS for serious/critical WCAG-tagged violations in the checked states |
| Offline fallback, reconnect and private-cache exclusion | PASS in both engines |
| Recovery email, single-use reset, old-session revocation | PASS against a local email stub |

Machine-readable results: [artifacts/qa-results.json](./artifacts/qa-results.json). Each accessibility state has a separate JSON report. Browser checks cover 402 × 874 and 375 × 812 in both engines and 1440 × 1000 in Chrome. The final test data lived only in a disposable replica set. No real messages were sent and no personal database was modified.
