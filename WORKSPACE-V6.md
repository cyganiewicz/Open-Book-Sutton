# OpenBook V6 — specialized financial workspaces (staging candidate)

Based on V5. Financial planning navigation now separates debt, revenue, reserves, forecasts, policies, calendar and tax rates from the publication center. The legacy transparency editor remains accessible from that center to preserve V3–V5 drafts and publication controls.

## Debt workflow
1. Add an issue with official original principal, outstanding principal, balance date, issue/maturity dates, purpose and source.
2. Optionally link existing capital projects. Multiple links do not allocate or duplicate debt balances.
3. Import the first sheet of an Excel workbook or CSV with exact headers `date,principal,interest` (ISO dates YYYY-MM-DD; numeric dollar amounts), or add payments manually. Only payments after the balance date belong here. Check the unreconciled principal amount.
4. Save internal records before navigating away. At Publication center, publish both debt snapshots together after checking completeness and sources. All issues require a common reporting date, and scheduled principal must equal outstanding principal for each issue. Existing feature settings continue to control public visibility.

## Other modules
Revenue estimates and reserve balances have period filters and calculated totals; forecast records have scenario filters and one-year growth calculations; policy records have manually entered numerator/denominator ratios; calendar and tax rate records are internal registers. These are initial editors with shared form primitives, not fully integrated professional workflows. They do not automatically publish. No statutory levy calculator, automatic forecast integration, reserve transaction ledger, attachments, project-level allocation, historical actual debt payment tracking, automated notifications or audit history are included. Existing published data are not automatically converted into issue-level debt records; verify against original schedules.

## Deployment
Back up the database; deploy to a separate staging branch. Run npm ci, npx prisma generate, npx prisma migrate deploy, npm run typecheck, npm test, npm run build. The additive migration creates Town.financeWorkspace (JSON text); prior published/draft fields remain unchanged. Existing single-town admin authorization is inherited, not a multi-tenant security model. Database backup is essential: transfer/export integration for new records has not been added. Do not use production until browser, permission, import, data and publication tests pass.

Validation performed: core TypeScript type check, three focused debt tests, SQLite migration replay including preservation of an existing published value, source syntax parse and archive integrity. Full dependency-backed typecheck, Next build, browser and live integration tests were not performed. No new dependencies.
