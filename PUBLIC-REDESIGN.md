# OpenBook public portal redesign, phase 2

Based on the previous redesign, this release modifies the tenant public layout and all eleven non-homepage public routes. No schema, authentication, API or dependencies changed. Shared department preview retains its prior admin styling.

- Expenditures and revenues: separately labeled budget/actual history, missing-data markers, exact-value tables, corrected row-level CSV downloads across years, contextual explanations and drill-down sections.
- Capital and reserves: refreshed financial headers, presentation, financial interpretation notes and existing chart/filter functionality. Capital detail: project profile and separate content panels, existing status and funding history retained.
- Checkbook: updated header and payment-vs-budget context; existing transaction search and filters retained.
- Departments: searchable directory, new profiles, historical funding charts and existing staffing/goals/performance content.
- Documents and FAQs: searchable published entries and refreshed layout.
- Budget book: linked contents, revenue/expenditure visual summaries and generated-report disclaimer; print controls retained.
- Shared: tenant-aware text, higher contrast secondary text, focus indicators, reduced motion, responsive layout and print styling.

## GFOA alignment (not certification)
- Website Posting of Financial Documents: https://www.gfoa.org/materials/website-posting-financial-documents — prominent library, downloadable records and clearer generated-vs-official distinction. Remaining: publication dates and historical archive classification, document accessibility and fidelity verification.
- Making the Budget Document Easier to Understand: https://www.gfoa.org/materials/making-the-budget-document-easier-to-understand — navigation, visual summaries and plain language.
- Capital Budget Presentation: https://www.gfoa.org/materials/capital-budget-presentation — existing funding and multi-year details, distinction between requests and funded projects. Remaining: systematic operating impacts, funding completeness and strategic plan links.
- Departmental Presentation: https://www.gfoa.org/materials/departmental-presentation-in-the-operating-budget-document — existing service, staffing, goals and performance content presented more clearly; depends on municipal publication.
- Public Engagement: https://www.gfoa.org/materials/public-engagement-in-the-budget-process — FAQ and contact access; participation calendar and feedback workflow remain future work.
- Revised 2026 award criteria: https://www.gfoa.org/budget-award-2026-criteria — use as a municipal content review checklist, not a certification claim.

## Testing and deployment
TypeScript syntax parsing performed across src. Dependency installation, full typecheck/build, real database testing, browser rendering and accessibility audit not performed. Review in a staging branch with populated and empty tenants. Check reporting scope and amount types, especially reserve records, compare published totals against adopted documents and verify CSVs. Run npm ci, npm run typecheck, npm test and npm run build in your configured environment. No migration introduced. Existing features and data access rules remain in place; backend redesign deferred.
