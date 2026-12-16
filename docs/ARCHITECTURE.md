# MEPIT Architecture

Written from the codebase (commit `76240e6`). Every claim here is traceable to the file
cited inline; working notes for the finish effort live in `docs/MASTER_STATE.md`.

## 1. System overview

```
Browser ──► Next.js 16 app (Vercel) ──► Supabase (Postgres + Auth)
             SSR / RSC + client          RLS, session cookies
```

- One backend: the Next.js app itself. API routes under `src/app/api/*` talk to Supabase
  with server-only credentials (`SUPABASE_URL`, `SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY`); the service-role key never reaches the client.
- No other services, queues, or workers. Cron/CI entry points are GitHub Actions plus
  `scripts/*.mjs`.

## 2. Auth & authorization

- `middleware.ts` (Next 16 still supports the `middleware` file name; its docs mark it
  deprecated in favour of `proxy` — no build warning today, rename deferred) validates the
  session cookie with a local JWT expiry check and gates the `(app)` route group.
- Roles: `contributor | admin` (`src/types/index.ts:1`). Admin pages additionally wrap in
  `RoleGuard` (`admin/kpi-library`, `admin/validation-rules`, `admin/approvals`); the app
  layout itself only requires authentication.
- Rate limiting is table-backed (`security_rate_limits`, migrations 012/013) with tokens
  keyed by `RATE_LIMIT_SECRET`.

## 3. Route map

| Area | Routes |
|---|---|
| App (authed) | `/dashboard`, `/board1/create-project`, `/board2/repository[/:id]`, `/board3/kpi-engine`, `/admin/{kpi-library,validation-rules,approvals,users}` |
| API | `projects` (+`[id]`, `bundle`, `inputs`, `kpis`, `status`, `by-status`, `inputs-batch`), `kpi-formulas` (+`[id]`), `validation-rules` (+`[id]`), `validate`, `users` (+`me`), `dashboard`, `rate-limit/status` |
| Public | `/login` |

Server data fetching lives in `src/lib/project-data.ts`; heavy pages are split into a
server `page.tsx` and a `*-client.tsx` (repository, kpi-engine) so lists render
server-side.

## 4. Data model (`supabase/migrations/`)

Current schema is migration 002 (001's `profiles`/`project_layer1`/`project_layer2`/
`kpi_master` are legacy, superseded):

- **users** — app roles.
- **projects** — identity fields, `status` workflow
  `draft → submitted → under_review → approved | rejected`, project stage, stage snapshots
  (010/011) that power the stage-comparison table.
- **project_inputs** — raw engineering inputs plus **`extended_fields` (JSONB)** which
  carries computed values and user overrides; the single store both the form and the KPI
  engine read.
- **kpi_formulas** — the 25-KPI catalog (seeded by 002, category fix for EPI in 015).
- **project_kpi_outputs** — stored KPI results per project.
- **validation_rules** — rule rows: `required`, `min_value`, `max_value`, `cross_field`,
  plus `min_sum_of` + `tolerance_pct` (016) and a uniqueness guarantee (014).
- **audit_log** — append-only, readable by all (002 policies).
- **security_rate_limits** — 012/013.

RLS: locked down in 004/005; migrations are append-only once applied, with the production
ledger in `.migrations-applied` (checked by CI — see Migrations in README).

## 5. KPI engine (`src/lib/engineering.ts`)

- `runFormulaEngine()` (:3) is a pure switch over the 25 KPI codes, null-safe via
  `safeDiv`/`safeMul` — missing inputs yield `null`, never `0`.
- **Override path** (:53–56): `override()` reads the form's stored `extended_fields` value
  first; eight KPIs are mapped 1:1 to form-computed fields (full mapping table in
  `docs/MASTER_STATE.md`). The form shows the override *and* the live calculated line, so
  the two can diverge visibly but never silently.
- **Cost KPIs are passthrough** (:102–177): inputs are stored in ₹/sq.ft (migration 008
  converted them), so the engine returns the stored column — no division despite the
  `numerator/denominator` text in the `kpi_formulas` seed (legacy metadata).
- `calculateSimilarity()` (:184) + `src/lib/learning-engine.ts` (two-phase scoring,
  confidence with outlier/match factors) power "similar projects" benchmarks.

## 6. Validation layers

1. **Client (form)** — `buildProjectFieldErrors` gates the five core project fields;
   `runValidation` evaluates `validation_rules` on submit; missing KPI inputs produce an
   advisory amber banner (non-blocking).
2. **Server (state transition)** — `POST …/status` re-checks required rules
   (`status/route.ts:90–96`) before any transition; the server never trusts the client's
   validation result.
3. **Engine** — `src/lib/validation-engine.ts`: `evaluateValidationRules()` (:15) evaluates
   all rule types; `getRequiredValidationErrors()` (:114) extracts the blocking subset.
   `cross_field` rules are advisory by design.

## 7. Form → KPI data flow

```
create-project form
  ├─ project fields ────────────────► projects row
  ├─ inputs + computed/overrides ───► project_inputs (+ extended_fields)   [collectExtendedFields]
  └─ stage snapshot ────────────────► stage snapshot rows                  [on submit]
repository/[id]
  ├─ loads inputs (Promise.all: project + inputs) ─► live validation panel + KPI recompute
  └─ inline admin edit ─► upsert ─► KPI recalc ─► reload
```

Both sides read the same keys, which is why overrides cannot disagree between the form and
the KPI panel for mapped fields (covered by `tests/kpi-override.test.mjs`).

## 8. Testing & CI

- `npm test` → `node --test tests/*.test.mjs` (43 tests: formula engine, overrides,
  validation, session/refresh behaviour). Unflagged TS type-stripping needs Node ≥ 22.18.
- `.github/workflows/ci.yml` — five jobs: `lint`, `typecheck`, `test`, `migrations`
  (`scripts/check-migrations-ci.sh`), `build` (needs the first three). Node 22.
- Push events do not run on this fork: trigger with `npm run ci:dispatch` (or the 6-hour
  cron on `main`); production deploy is `scripts/deploy-prod.mjs` (`npm run ci:push` =
  push + deploy + dispatch).

## 9. UI conventions

- Design tokens (grune palette) in `src/app/globals.css`; shadcn-style primitives in
  `src/components/ui/`. `badge.tsx` is adapted from the 21st.dev catalog (provenance header
  in the file).
- KPI formulas, units, and the stage list are frozen product decisions — see
  `docs/MASTER_STATE.md` (FROZEN observations) before touching them.
