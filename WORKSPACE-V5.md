# OpenBook V5 — Internal workspace

Based on OpenBook V4. This release prioritizes administrators and department staff; public route files and public styles are preserved. New CSS is scoped to `.ob-workspace` and internal-only component classes.

## Implemented
- Administrative command center: live operating-budget totals and submission status, capital review counts, checkbook review and public reporting shortcuts. Existing alerts retained.
- Operating budget: compare adopted baseline, departmental requests and working recommendations; status pipeline, filters, sorting, fiscal-year selection (administrator only), and create a subsequent cycle from an adopted baseline. Existing submission, return, recommendation and email actions remain.
- Scenario worksheet: enter available funding and an incremental expense adjustment; compare request or working recommendation basis and calculate remaining funding/gap. Temporary browser state only; no automatic revenue assumptions, saved scenarios, or publishing. Use funding matching the scope of the department requests. Working recommendation uses the existing fallback to requested amounts, not approved appropriations.
- Account editor: wider workspace, sticky table headers in bounded scrolling ledger, existing edit and autosave behavior retained. Personnel: direct navigation and cycle context; import/adjust behavior unchanged.
- Capital: project inventory summary and funding-capacity comparison using the existing analysis engine; no changes to project ranking, amounts or statuses.
- Staff overview: signed-in user's own assigned budget requests, deadline, shortcuts for enabled modules. Login and invitation acceptance route to overview rather than hardcoded capital screen.
- Navigation: clearer module labels, public reporting group, conditional personnel shortcut; no new permissions.

## Deployment / verification
No schema migration or dependency changes from V4. Existing V3 migration still required if upgrading from an earlier release. Source and test syntax checked with TypeScript parser; no full dependency-backed build, runtime/browser validation, integration test or formal accessibility audit performed. Existing single-municipality admin model is unchanged. Test in staging with administrator and staff accounts, including disabled modules, prior-year cycle selection, creating a cycle, draft edits, submission transitions, personnel import, capital analysis, and public publishing.

## Deferred
Persistent scenarios, a revenue planning ledger, multiyear forecasting integration, position-to-account reconciliation, and controlled publication from budget development to public disclosures require additional data and workflow design. Do not mistake this release for a replacement for the accounting system or an adopted-budget publishing mechanism.
