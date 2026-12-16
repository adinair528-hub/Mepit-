# MASTER STATE (working memory — update after every phase)
Branch: finish/master-v1   Last commit: df382d4 (P0 commit pending)   Node: v24.14.1

## Phase status
- [x] P0 setup/baseline   - [x] P1 safety net   - [x] P2 migrations   - [x] P3 dead code
- [ ] P4 audit            - [ ] P5 UI (21st)     - [ ] P6 docs         - [ ] P7 final
- [ ] T  black-box matrix (appended user requirement: 100/100 before "done")

## Baseline vs 2.9: DIFFERENCES (all environmental or from the 6 commits after bcdd2b6)
1. `npm test` PASSES here (43/43) both with and without `--test-isolation=none`.
   2.9 recorded `node: bad option: --test-isolation=none`. Cause: 2.9 sandbox = Node 22.23.5,
   this machine = Node 24.14.1. Flag exists only on newer Node → P1 still fixes the script for CI.
2. `npm run build` PASSES (exit 0). 2.9's font-fetch failure was sandbox network; this machine
   has network. Build is now verified, not blocked.
3. Provenance: prompt says `Adithya-ux-2006/Mepit-` HEAD bcdd2b6 / 66 commits. Actual: origin =
   `adinair528-hub/Mepit-` (fork, account loss is known context), HEAD df382d4, 72 commits.
   bcdd2b6 IS an ancestor of HEAD (+6 commits: 1b1069b, 7ea167a, perf work df382d4 etc.).
   No content contradiction — the prompt's repo is a strict subset. Proceeding on the fork.
4. Line counts in 2.3 shifted by the perf work already on this branch:
   - middleware.ts simplified (local JWT expiry check; removed per-request Supabase getClaims call).
   - repository list and kpi-engine split into server `page.tsx` + `*-client.tsx` (data now
     server-rendered via `src/lib/project-data.ts`).
   - NEW `src/lib/project-input-schema.ts`: zod schemas moved out of project-input-config.ts
     (client bundles no longer ship zod). project-input-config.ts is now ~1,049 lines.
   - `src/app/layout.tsx`: Geist_Mono removed; `globals.css` --font-mono = system stack.
   - package.json: `deploy:prod`, `ci:push` now = push && deploy-prod && dispatch-ci.
5. `tsc` exit 0, `lint` clean, 43/43 tests — same as 2.9 (match).
6. CI (ci.yml) matches 2.10-2 description: Node 20, 6 Firebase + 2 NEXT_PUBLIC_SUPABASE lines,
   no test job, no migration check. (Known: push events never trigger on this fork; dispatch
   script + 6h cron are the workarounds — predates this prompt, unchanged here.)

## Gate log (phase → tsc / lint / test / build result)
- P0 baseline: tsc=0, lint=0, test=43/43 pass, build=0 (Node 24.14.1, network OK)
- tests without `--test-isolation` flag: 43/43 pass → flag is removable (P1)
- P1: tsc=0, lint=0, test=43/43 (new script), build=0; ci.yml parses (js-yaml):
  jobs lint,typecheck,test,build; build.needs=[lint,typecheck,test]; node-version 22 x4;
  0 FIREBASE lines; test job = npm ci + npm test. Migration check intentionally NOT added (P2).
- P2: tsc=0, lint=0, test=43/43; ci.yml parses: jobs lint,typecheck,test,migrations,build;
  migrations step = `bash scripts/check-migrations-ci.sh`; check run locally via Git bash →
  exit 1 exactly the 014/015/016 warnings (fails ON PURPOSE until applied — by design).
- P3 commit ee8702f (git rm services.ts): tsc=0, lint=0, test=43/43.
- P3 commit e884075 (Firebase comments + audit-report move): tsc=0, lint=0, test=43/43, build=0.

## Decisions & assumptions (one line each, with reason)
- P0: proceeding on fork despite provenance delta — bcdd2b6 is an ancestor; user ordered continuation.
- P0: no `npm ci` re-run needed — node_modules already installed and gate green (recorded honestly).
- P0 baseline: 21st = CLI only (`npx 21st` 1.19.0, devDep @21st-dev/cli, ui:* scripts). No 21st MCP
  tools in tool list, no `API_KEY_21ST` env, no 21st skill loaded. `opencode.json` has soorajnair
  agent (do not modify). P5 decision deferred to P5-0 with this evidence.
- P0: no Docker (`docker` not found) → no local Supabase stack; supabase CLI 2.114.0 present but
  unusable without Docker. Black-box tests (T) must target a running app against the configured
  Supabase, with BBTEST-marked rows and service-role cleanup of only those rows.
- Assumption (P1): unflagged TS type stripping needs Node >= 22.18.0 → engines set to
  ">=22.18.0" (slightly stricter than prompt's literal ">=22", follows its "decide honestly" rule).
- P1: CI build env = SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY + RATE_LIMIT_SECRET
  placeholders (names from .env.example); NEXT_PUBLIC_SUPABASE_* dropped because only the dead
  services.ts reads them (grep-verified: `@/lib/supabase` imported solely by services.ts).

## Needs a decision (client / user)
- `src/lib/supabase.ts` (browser Supabase client) is now unreferenced after services.ts
  removal. Prompt forbids deleting files not on its list → left in place. Recommend deletion
  (browser-never-talks-to-Supabase architecture), but waiting for user approval.

## Needs the user (DB / browser / credentials)
- P2 DONE as info task: apply 014→015→016 in production, then add the three filenames to
  `.migrations-applied`. Ordered checklist with proof-SQL: `docs/MIGRATIONS_TO_APPLY.md`.
  Until then the CI "Migrations" job fails on purpose (verified exit 1 locally).
- T: full GUI black-box in a real browser needs a browser automation tool (none available in this
  session); HTTP-level black-box against a local `next start` is the substitute — recorded as scope.

## 21st: wiring found? CLI-only (npx 21st 1.19.0; no MCP tool, no API_KEY_21ST, no skill)
  usage: get_usage tool NOT available (no 21st skill in session)  installs used: 0/2

## UI changes shipped: candidate | source | deps added | acceptance check
- (none yet)

## Findings (code-verified vs runtime-verified), each with file:line
- P2 (code-verified): 016's rule is fully supported by the engine — `min_sum_of` +
  `tolerance_pct` at `validation-engine.ts:59-73` (default 0.01 = the rule's value); fields
  `bua_substructure`/`bua_superstructure` exist at `project-input-config.ts:161-162`.
- P2 (code-verified): 016's cross_field rule is ADVISORY, not blocking — blocking is
  `required`-only at `create-project/page.tsx:1448` and `status/route.ts:90-96`.
- P2 (code-verified): 015 safe either way — both 'Electrical' and 'Sustainability' are in the
  hardcoded category lists (`types/index.ts:17`, `admin/kpi-library/page.tsx:32`,
  `kpi-engine-client.tsx:122`, `repository/[id]/page.tsx:454`).
- P2 (code-verified): 014 pre-state only causes repeated identical advisory messages
  (`validation-engine.ts:21` loops all rules, no dedupe); no crash. Post-014, admin API
  duplicate-rule create now 500s (unique violation) instead of silently duplicating.
- P2 (code-verified): 016 WITHOUT 014 first would insert a duplicate row per run
  (`ON CONFLICT DO NOTHING` has no target and no unique index yet) → order 014→015→016.
- P3 (code-verified): services.ts was dead — repo-wide grep found only a doc comment
  (`api.ts:8`). Its `runFormulaEngine` (services.ts:350-529) is logic-identical to
  `engineering.ts:3-182`; `calculateSimilarity` identical to `engineering.ts:184-243`.
  Unique helpers `getSimilarProjectsAsync` (750-783) and `calculateConfidence` (787-823)
  have live, richer equivalents in `learning-engine.ts:144-158` (two-phase scoring) and
  `learning-engine.ts:224-256` (confidence with outlier/match factors). Deleted in ee8702f.
- P3 (code-verified): deleting services.ts orphaned `src/lib/supabase.ts` (its only
  importer; grep now returns 0). NOT deleted — not on the prompt's list; see Needs a decision.

## FROZEN observations (record only, change nothing)
- (none yet)
