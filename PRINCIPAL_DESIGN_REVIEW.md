# Kaasu — Principal product design review

## Launch critique

The previously verified redesign was functional but not yet a sufficiently distinctive, calm financial product. Reviewed archived actual mobile and desktop route screenshots in both appearances, including all four authentication routes and all ten dashboard routes. Main issues:

- **Authentication:** the desktop promotional feature-card felt like a generic SaaS landing page. On mobile, vertically centering forms created large, inconsistent whitespace and made recovery and registration start at different heights. Password rules were buried in a clipped placeholder.
- **Navigation:** duplicated Kaasu branding and microtype, selected sidebar backgrounds used both a border and an accent, and the workspace menu repeated a tiled dashboard aesthetic.
- **Home:** the growth tree is the distinctive asset and should remain visually dominant; individual quick-action cards, badges, outlined accounts icons and secondary panels competed with it.
- **Transactions:** all-caps date/status microcopy, tinted outlined category blocks and competing top actions degraded scanning. Primary entry action should be first; export and account are subordinate.
- **People / lending / borrowing / loans:** desktop sparse datasets left half of the content area empty because every record was a separate two-column grid card. Nested KPI boxes inflated record depth. Lending/borrowing totals led with historical amounts rather than current outstanding obligations. Status filters were too button-like.
- **Details:** repeating the strong dark dashboard aesthetic on person and loan summaries weakened the brand hierarchy. Loan principal was more prominent than outstanding principal. Monospace micro-labels made financial information feel like developer tooling. Receivables and payables still require distinct labels and direction colors; unknown principal must remain explicitly unknown.
- **Insights:** period text outranked the actual page heading; chart and KPI labels were small or technical. The primary chart and actual data remain useful and were retained.
- **Settings:** over-boxed export tiles and overly technical headings, plus excessively broad desktop forms, reduced clarity.
- **Shared components:** repeated heavy borders, hover lighting on passive cards, uppercase badges, tight form labels, decorative empty-state sparkles and boxed status screens were inconsistent with a restrained fintech UI.

## Implemented decisions

Authentication now has a consistent top-aligned mobile form, a restrained editorial desktop composition, and explicit accessible password requirements. Sidebar, mobile navigation, account sheet and command palette share simpler interaction and state cues. Shared panels are flatter, status badges use sentence-case presentation, input labels are more readable, and dialogs and system status pages have less framing. The home tree remains intact; quick actions and account rows are quieter. Activity actions are prioritized correctly. People, loans and lending/borrowing are grouped ledger lists with aligned, full-width desktop rows and stacked mobile content. A current-outstanding metric anchors each obligations ledger. Person and loan details use neutral theme-aware summaries; the loan headline is outstanding principal with original principal still provided. Insights heading/period order and terminology were simplified; settings exports use lightweight list actions and a narrower readable form width. No accounting or security services were changed.

The original contact sheets and screenshots are preserved in `artifacts/principal-review-before/`. New screenshots and browser measurements are created in `artifacts/responsive-matrix/` by the existing fullstack runner. A new matrix assertion detects overflow hidden inside the redesigned ledger records, in addition to document overflow and money wrapping. Mobile lending/borrowing uses a compact selector at widths under 640px; the summary explicitly identifies the loaded filter scope and displays it independently of pending results. The principal review exposed a dark token inheritance contrast defect and it was corrected. Responsive dialog QA now waits for actual layout frames and finite animations before measuring bounds (rather than inspecting transitional coordinates); an out-of-bounds dialog still fails and captures evidence. New tests exercise the selected-status empty state and generate workspace/command palette captures at 402px and 1440px in both appearances.

## Verification

The revised application was visually reviewed across all 14 primary routes at 320, 402 and 1440 in both appearances. See `artifacts/principal-review-after/` for six refreshed route contact sheets, eight mobile comparisons, five desktop comparisons and eight full-size workspace/command palette captures. Full-page route screenshots and raw results remain in `artifacts/responsive-matrix/`.

| Check | Result |
| --- | --- |
| TypeScript, ESLint, Prettier | Passed |
| Vitest (including MongoDB replica-set integration) | 63/63 passed |
| Next.js production build | Passed |
| Production full-stack smoke | 10/10 passed |
| Chromium and WebKit route sweeps | Passed |
| Full Chromium and WebKit business workflows | Passed on the redesigned build before final copy/spacing refinements |
| Playwright standalone | 9/9 passed on final build |
| Responsive matrix | 422/422 passed on final build; zero monitored errors, split money values or clipped record content |
| Automated accessibility | 21 route/interaction axe checks with no violations on completed full review run |

The final two small adjustments (Activity export/search fit on 320px and command-palette copy/spacing) were verified by visual inspection and by rerunning the production build, ten API smoke checks, both browser route sweeps, the full responsive matrix and nine Playwright tests. Detailed business workflows and Vitest were not repeated solely for those final presentation refinements. The final verification command exited successfully. PWA/authorization and financial API checks were retained, including session revocation. Tests used an isolated ephemeral MongoDB replica set, not production user data.

No new dependencies, backend accounting changes, security changes, or production deployment were introduced. The tree was deliberately retained as the signature visual and transactional pages made quieter. No claim is made of improved real-device rendering performance, full manual WCAG conformance, or physical-device testing: browser viewport emulation and automated accessibility audits cover only part of those requirements.
