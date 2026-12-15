# OpenBook V4 — consolidated public financial experience

## What changed
- Public navigation uses Operating budget, Revenue & taxes, Capital investments, Financial health and optional Financial outlook, with other resources under More. Existing URLs are retained.
- The former taxpayer calculator URL redirects to the property tax rate disclosure on Revenue & taxes after the original feature gate. The calculator is no longer rendered. Existing tax rate records are preserved.
- Revenue & taxes includes a per-$100 composition graphic derived from the existing budgeted revenue categories for the displayed fiscal year, not from a personal tax bill. Negative categories or nonpositive totals suppress this graphic.
- Financial health uses the existing reserves page and adds enabled debt-service, debt-inventory and financial-policy disclosures. A debt inventory total is calculated only when all listed principal amounts are supplied; it is not a measure of all liabilities. For reserve fund/year records, actual takes precedence over budget to avoid adding both reporting bases. Budget-only balances are still displayed and the page explains the mixed-basis limitation.
- Budget book includes enabled published budget milestones and links to official documents. Old module routes redirect to the corresponding sections, after checking their feature switches.
- Financial outlook adds historical actual revenue and expenditures directly from published budget rows, separately from manual projections. No unpublished internal requests are exposed by this addition.
- Historical trend charts now use shared Chart.js grouped bars with signed axes, currency tooltips, missing values distinct from zero and exact-value tables. Specialized charts elsewhere remain unchanged.

## Administrative workflow
Use Admin > Financial transparency and Features as before. The new Outstanding debt inventory module defaults to off. Existing module keys, published snapshots and draft records remain compatible. Each disclosure still uses the original feature gate and separate draft/published snapshots. Admin previews are labeled. No new database migration or dependency beyond V3. A V2 or older installation still requires the V3 migration.

## Deployment and validation
Back up the database, use a staging branch, install locked dependencies with npm ci, generate Prisma client, run npm run typecheck, npm test, npm run build and check the public routes and admin publishing controls. Confirm reserve accounting basis and dataset scope with finance staff. Syntax parsing passed for 243 TypeScript/TSX source and test files; three isolated new tests passed. No full build, typecheck, browser test, live database or accessibility audit was performed here. Existing admin APIs retain the single-installation/first-town architecture; this release does not establish shared multi-tenant isolation. GFOA alignment is a design goal, not a certification.
