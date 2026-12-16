# MEPIT — Grüne Project Intelligence Platform

MEP engineering intelligence platform for Grüne Designs: capture MEP cost, load and energy
KPIs per project, validate them against engineering rules, and benchmark new projects
against approved history.

## Features (boards)

- **Board 1 — Create project** (`/board1/create-project`): guided multi-section intake form
  (identity, architectural, HVAC, electrical, plumbing, fire, facade, sustainability, cost
  summary), draft autosave, auto-fill from typology profiles, KPI-completeness warnings.
- **Board 2 — Repository** (`/board2/repository`): browse projects by status, open a project
  for its inputs, KPI outputs, validation panel, stage snapshots with a stage-comparison
  table, and inline admin edits.
- **Board 3 — KPI Engine** (`/board3/kpi-engine`): run the formula engine and similarity
  analysis over projects; results surface per project and on the repository page.
- **Dashboard** (`/dashboard`): project counts by status, formula count, recent activity,
  rate-limit status.
- **Admin** (`/admin/…`): KPI library, validation rules, approvals — role-gated (`admin`).

## Stack

- **Next.js 16** (App Router, server components + client components), **React 19**,
  **TypeScript**
- **Tailwind CSS v4** with project design tokens in `src/app/globals.css`
- **Supabase**: Postgres with row-level security, auth via session cookies, schema in
  `supabase/migrations/`
- **Vercel** for deployment; **Node.js >= 22.18.0** (see `engines` in `package.json`)

## Getting started

```bash
cp .env.example .env.local   # then fill in the values
npm ci
npm run dev                  # http://localhost:3000
```

Environment variables (see `.env.example` — server-only, never expose the service-role key):

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Supabase project URL (server) |
| `SUPABASE_ANON_KEY` | Supabase anon key (server) |
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role key — server-only, never client-exposed |
| `RATE_LIMIT_SECRET` | HMAC secret for rate-limit tokens (>= 32 bytes) |
| `ALLOW_PUBLIC_SIGNUP` | `false` to keep signup invite-only |
| `REQUIRE_ADMIN_MFA` | Require MFA for admins |
| `TRUST_PROXY_HEADERS` | Only behind a trusted proxy |

A local Supabase stack (`supabase start`) requires Docker; without it, point `.env.local`
at an existing Supabase project.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js dev server / production build / serve |
| `npm run lint` | ESLint |
| `npm test` | `node --test tests/*.test.mjs` (engine, override, validation, session tests) |
| `npm run ui:check` / `ui:fix` | 21st design linter (local) |
| `npm run ui:find` | Search the 21st component catalog |
| `npm run ui:context` / `ui:context:check` | Refresh/check 21st design context |
| `npm run deploy:prod` | Deploy the current build to production (Vercel) |
| `npm run ci:dispatch` | Trigger the GitHub Actions workflow manually |
| `npm run ci:push` | `git push` + production deploy + workflow dispatch |

> CI note: push events do not trigger workflows on this fork — use `npm run ci:dispatch`
> (or the 6-hour cron on `main`).

## Database migrations

- Migrations live in `supabase/migrations/` as `NNN_description.sql` and apply in filename
  order. Once a migration is applied it is **append-only**: never edit it, add a new one.
- `.migrations-applied` (repo root) is the ledger of what has been applied to production —
  one filename per line. Update it every time you apply a migration.
- `scripts/check-migrations-ci.sh` (the CI **Migrations** job) fails if a migration file is
  missing from the ledger, or a ledger entry has no file.
- **Currently pending: 014, 015, 016** — ordered checklist with proof SQL:
  [`docs/MIGRATIONS_TO_APPLY.md`](docs/MIGRATIONS_TO_APPLY.md). The CI Migrations job fails
  on purpose until they are applied.

## Security

See [`SECURITY.md`](SECURITY.md). Roles are `contributor` and `admin`; RLS is enforced
(004/005), rate limiting is table-backed (012/013), and submissions are re-validated
server-side before any status transition.

## KPI catalog (25 KPIs)

Values are computed by the engine in `src/lib/engineering.ts` (`runFormulaEngine`). The
category column matches the `kpi_formulas` seed (migration 002) as corrected by migration
015. The **cost KPIs are direct**: inputs are stored in ₹/sq.ft (converted by migration
008) and the engine returns that stored value as-is — no division.

| KPI Code | Display Name | Category | Formula (engine) | Unit |
|---|---|---|---|---|
| PLANT_ROOM_PCT | Plant Room % | Space Planning | Plant Room Area ÷ BUA | % |
| LEASABLE_PLANT_ROOM_PCT | Leasable Plant Room % | Space Planning | Leasable Plant Room Area ÷ BUA | % |
| SHAFT_AREA_PCT | Shaft Area % | Space Planning | Shaft Area ÷ BUA | % |
| POPULATION | Population | HVAC | (Office Area ÷ Office Density) + (F&B Area ÷ F&B Density) | Persons |
| COOLING_LOAD_DENSITY | Cooling Load Density | HVAC | Carpet Area ÷ Total TR | sqft/TR |
| CFM_SQFT | CFM/sqft | HVAC | Total Airflow ÷ Carpet Area | CFM/sqft |
| KW_PER_TR | kW/TR | HVAC | Annual Energy ÷ (Total TR × Operating Hours) | kW/TR |
| HVAC_RS_SQFT | HVAC Rs/sqft | Cost | Direct stored ₹/sq.ft | ₹/sqft |
| TOTAL_VA_SQFT_CARPET | Total VA/sqft (Carpet) | Electrical | (Tenant + Common Area Power × 1000) ÷ Carpet Area | VA/sqft |
| TOTAL_VA_SQFT_SALEABLE | Total VA/sqft (Saleable) | Electrical | Total Power ÷ Saleable Area | VA/sqft |
| TOTAL_VA_SQFT_BUA | Total VA/sqft (BUA) | Electrical | Total Connected Load ÷ BUA | VA/sqft |
| TRANSFORMER_DENSITY | Transformer Density | Electrical | (Transformer Capacity × 1000) ÷ BUA | VA/sqft |
| LIGHTING_W_SQFT | Lighting W/sqft | Electrical | Lighting Load ÷ Carpet Area | W/sqft |
| DG_LOAD_DENSITY | DG Load Density | DG | DG Capacity ÷ BUA | kVA/sqft |
| DG_CAPACITY_DENSITY | DG Capacity Density | DG | (DG Capacity × Loading Factor) ÷ BUA | kVA/sqft |
| EPI | EPI | Electrical | Annual Energy ÷ Gross Area | kWh/sqft/yr |
| TOTAL_MEP_RS_SQFT | Total MEP Rs/sqft | Cost | Direct stored ₹/sq.ft | ₹/sqft |
| ELECTRICAL_RS_SQFT | Electrical Rs/sqft | Cost | Direct stored ₹/sq.ft | ₹/sqft |
| DG_RS_SQFT | DG Rs/sqft | Cost | Direct stored ₹/sq.ft | ₹/sqft |
| FF_RS_SQFT | Fire Fighting Rs/sqft | Cost | Direct stored ₹/sq.ft | ₹/sqft |
| STP_RS_SQFT | STP Rs/sqft | Cost | Direct stored ₹/sq.ft | ₹/sqft |
| PHE_RS_SQFT | PHE Rs/sqft | Cost | Direct stored ₹/sq.ft | ₹/sqft |
| BMS_RS_SQFT | BMS Rs/sqft | Cost | Direct stored ₹/sq.ft | ₹/sqft |
| FAPA_RS_SQFT | FAPA Rs/sqft | Cost | Direct stored ₹/sq.ft | ₹/sqft |
| CCTV_RS_SQFT | CCTV Rs/sqft | Cost | Direct stored ₹/sq.ft | ₹/sqft |

Engine notes:

- **Overrides win**: for the eight KPIs mapped to a form-computed field (e.g.
  `plant_room_bua_pct` → PLANT_ROOM_PCT), a value entered/overridden in the project form is
  stored in `project_inputs.extended_fields` and takes precedence over recompute
  (`override()` in `engineering.ts`); the form always shows both the override and the live
  "Calculated:" line, so divergence is visible, never hidden.
- **Nulls stay null**: division/multiplication is null-safe — a missing input yields *null*
  ("Not provided" in the UI), not 0.
- **Operating hours** for kW/TR default to 3000 hrs/yr (Indian commercial office
  assumption) and can be overridden per project in `extended_fields`.
- **EPI category** was seeded as `Sustainability` in 002/003; migration 015 corrects it to
  `Electrical` (pending — see Migrations above).

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — how the system fits together
- [`docs/MIGRATIONS_TO_APPLY.md`](docs/MIGRATIONS_TO_APPLY.md) — pending 014–016 checklist
- [`SECURITY.md`](SECURITY.md) — security model and reporting
