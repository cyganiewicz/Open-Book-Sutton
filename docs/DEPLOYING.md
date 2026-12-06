# Building new features safely: staging, switches and deploys

Goal: you can build and try new features with real data **without residents or department staff ever seeing them**, and you can ship to production without risking the live site.

There are three layers of protection. Use all three.

| Layer | What it protects against | Where |
|---|---|---|
| **Feature switches** (Off / Admins only / On) | A half-finished feature appearing on the live site | Admin → Site → Features |
| **Staging environment** | Experiments touching real data or emailing real people | A second Railway environment |
| **Automated checks** | A change that doesn't compile, breaks the build, or breaks a migration | GitHub Actions (runs by itself) |

---

## 1. Feature switches

Every switchable feature (a "module") has three settings, set per town:

- **Off** – hidden from everyone, including its menu items. Its pages and APIs answer "not found".
- **Admins only** – only a signed-in administrator can see it. Use this to try a feature in production with real data.
- **On** – live for the people it is meant for.

Rules we follow:

1. **Every new feature ships Off.** It is registered in `src/lib/modules/registry.ts` with `defaultMode: "off"`. A test (`tests/modules.test.ts`) fails if a new module is added any other way.
2. Capital planning and Open Checkbook were already live, so they default to **On**; nothing changed when switches were introduced.
3. Switches are enforced on the server for pages and APIs. Hiding a menu link is never the only protection.
4. Turning a module Off does **not** delete its data. Turn it back On and everything is there.

Typical life of a new feature: build it (Off) → deploy to production (still invisible) → set **Admins only** and test with real data → set **On** when ready. If something is wrong, set it back to Off; no redeploy needed.

## 2. Staging environment (one-time setup in Railway)

Staging is a full second copy of OpenBook with its **own database**, so nothing you do there can touch production data.

1. In your Railway project, create a new **environment** named `staging` (Project → Environments → New Environment; "duplicate production" is fine).
2. In the staging environment's service:
   - **Source branch:** `staging` (production stays on `main`).
   - **Volume:** its own volume, mounted where production's is. Never share a volume or `DATABASE_URL` with production.
   - **Variables:**

     | Variable | Value |
     |---|---|
     | `APP_ENV` | `staging` |
     | `DATABASE_URL` | points at staging's own volume (same form as production, e.g. `file:/data/openbook.db`) |
     | `APP_URL` | staging's own address (Railway gives it one, e.g. `https://openbook-staging.up.railway.app`) |
     | `RESEND_API_KEY` | optional. Leave unset to block all email, or set it together with `STAGING_EMAIL_TO` |
     | `STAGING_EMAIL_TO` | optional. Your own address: every staging email is redirected here and marked `[STAGING]` |
     | `EMAIL_FROM`, `EMAIL_REPLY_TO` | same as production if you use `STAGING_EMAIL_TO` |

3. What `APP_ENV=staging` does automatically:
   - shows an orange **STAGING** banner on every page;
   - tells search engines not to index it (`noindex` and `robots.txt` disallow all);
   - skips Google Analytics;
   - **never emails real people**: email is blocked, or redirected to `STAGING_EMAIL_TO`. Admin → Email says which.
4. Fill staging with data. Use **Admin → Transfer** to export from production and import into staging, or upload sample files. Do not put real personnel or payroll data in staging unless Town Counsel has confirmed it is appropriate; prefer scrubbed or sample data.

> **Town Counsel:** confirm that a staging copy holding any non-public data (future payroll or personnel information, unpublished committee ratings) is covered by the town's records, privacy and retention policies.

## 3. Branches and the normal workflow

- `main` = production. Railway deploys it automatically.
- `staging` = staging. Railway deploys it automatically.
- Work happens on a feature branch, then:

```
feature branch ──pull request──▶ staging ──(test)──▶ pull request ──▶ main
```

1. Create a branch (e.g. `committee-review`), commit your changes.
2. Open a pull request into `staging`. GitHub runs the **Checks** workflow (type-check, build, tests). Wait for the green check.
3. Merge. Railway deploys to staging. Try it there.
4. When happy, open a pull request from `staging` into `main`, wait for green, merge. Railway deploys to production. New features are still **Off** there until you flip the switch.

Uploading files through the GitHub website works too: upload to a branch, not straight to `main`.

## 4. Database changes (migrations)

The server runs `prisma migrate deploy` every time it starts, so a migration reaches production the moment code does. To keep that safe:

- **Additive only.** New tables and new columns (with a default) are fine. Do not drop or rename tables or columns in the same release that stops using them. If something must go, do it in two releases: first stop using it, later remove it. The automated tests reject `DROP TABLE` / `DROP COLUMN` in new migrations.
- **Back up before every production deploy that has a migration.** Production uses SQLite on a Railway volume. Copy the database file first (Railway volume backups, or Admin → Transfer export). A copy takes a minute and is the only real undo for a bad migration.
- Test the migration on staging first, ideally on a copy of production data.

## 5. Rolling back

- **A feature misbehaves:** set it to **Off** in Admin → Features. Immediate, no deploy.
- **A deploy breaks something:** in Railway, redeploy the previous deployment. Code rolls back; the database does not, which is why migrations are additive (old code still works with a new column).
- **A migration corrupted data:** restore the backup you took before deploying.

## 6. Checklist for adding a feature

- [ ] Registered in `src/lib/modules/registry.ts` with `defaultMode: "off"`
- [ ] Every page and API of the feature calls `gatePage("key")` / `gateApi("key")` (see `src/lib/modules/server.ts`)
- [ ] Menu links hidden when Off (admin: `MODULE_ADMIN_HREFS`; public: `hiddenPaths` in `src/app/[townSlug]/layout.tsx`)
- [ ] Migration is additive
- [ ] Merged to `staging`, checks green, tried there
- [ ] Merged to `main`, switched to **Admins only**, tried with real data
- [ ] Switched **On**

## Known limits

- Switches are all-or-nothing per module. Per-department or per-person rollout is not supported.
- Staging email redirect and blocking apply to anything sent through `src/lib/email.ts`. If a future feature sends mail another way, route it through `sendEmail`.
- Lint (`npm run lint`) reports older issues and is not part of the automated checks yet.
