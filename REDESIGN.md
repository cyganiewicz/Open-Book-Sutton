# OpenBook redesign — review build

This is a source-level visual redesign, not a database migration. The public municipal homepage, public header, shared financial page header, admin navigation and dashboard introduction, and staff layout were updated. Existing API routes, Prisma schema, migrations, authentication, and dependencies were left unchanged. The public homepage uses existing server-derived figures and module settings; the comparison is displayed only for matching revenue and expense fiscal years. Existing custom hero, process, capital and document copy is retained; the old balance promotional sentence is replaced with a factual comparison label. The configured town image is optional and no new stock imagery is included.

## Review before deployment
1. Use a separate branch and staging copy of the database. Do not overwrite the production database or environment configuration.
2. Follow SETUP.md and docs/DEPLOYING.md for the existing application. Install dependencies with `npm ci`, using a compatible Node version.
3. Run `npm run typecheck`, `npm test`, `npm run build` and the existing live test procedures against staging.
4. Verify the public homepage, all enabled/disabled module combinations, fiscal year labels, mobile navigation, staff/admin sign-in, budget and capital workflows, exports and printed documents. Check table overflow, keyboard navigation and contrast with the configured town color.
5. Review on desktop and mobile before merging.

Validation performed here: TypeScript transpilation/syntax diagnostics on changed TSX files only. Dependencies, database and browser runtime were not available for a full integration build or visual QA. Detailed editors and charts were not individually redesigned; they inherit the shared theme and workspace shell.
