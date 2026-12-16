# MASTER STATE (working memory — update after every phase)
Branch: finish/master-v1   Last commit: 4ed74d4 (T-phase commit pending)   Node: v24.14.1

## Phase status
- [x] P0 setup/baseline   - [x] P1 safety net   - [x] P2 migrations   - [x] P3 dead code
- [x] P4 audit            - [x] P5 UI (21st)     - [x] P6 docs         - [x] P7 final
- [x] T  black-box matrix (appended user requirement: 100/100 before "done") — 75/75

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
- P4 commit 492858b (kpi-engine error state): tsc=0, lint=0, test=43/43. (End-of-P4 build
  deferred to P5's build per Section 5 — build was green at end of P3.)
- P5: tsc=0, lint=0, test=43/43 after final edits; build=0 end-of-P5 (all routes, ƒ Proxy
  (Middleware)); `npx 21st check` exit 0 — 0 NEW findings on touched files (only pre-existing
  stage-comparison:97 text-[11px] and :110 uppercase remain; motion-transition-all at
  create-project:2158 is the pre-existing progress bar, line-shifted by the inserts).

- P5 commit 76240e6: tsc=0, lint=0, test=43/43 (same run as above), build=0.
- P6: tsc=0, lint=0, test=43/43 after README rewrite + docs/ARCHITECTURE.md (docs-only).
  Claims verified while writing: next=16.2.9 / react=19.2.4 (package.json), 8 override()
  sites (engineering.ts:70-126), cost KPIs direct passthrough (:102-177), EPI category fix
  (015), TOTAL_MEP_RS_SQFT category 'Cost' (002:310) — old README's "Commercial" is not
  even in the KpiCategory union (types/index.ts:17).
- P7 final full gate (fresh run after 805df21): tsc=0, lint=0, test=43/43, build=0
  (all routes, ƒ Proxy (Middleware), Node 24.14.1). P0→P7 gates: every commit gated green.
- T-phase: matrix (docs/BLACKBOX_MATRIX.md, 75 rows) run against `next start -p 3100`
  (production build + real Supabase from .env.local). Run 1: 73/74 — H1 wrong (expected
  429 on 6th login, real account policy blocks on 7th) + A4 documented but not implemented.
  Fixes: H1 → 7 attempts asserting 401×6 + 429 + Retry-After; A4 added. Run 2: **75/75
  (100%), runner exit 0** → docs/BLACKBOX_RESULTS.md. Gate green before commit
  (tsc=0, lint=0, 43/43). Cleanup verified: K4 shows 0 BBTEST projects + 0 BBTEST formulas;
  runner also re-cleans in a finally block (crash-safe).

## Decisions & assumptions (one line each, with reason)
- T-phase: HTTP-level black-box only — no Docker (no local Supabase; runs hit the real
  project from .env.local with BBTEST-prefixed rows + service-role cleanup) and no
  browser-automation tool in session (GUI rendering not asserted; SSR status/HTML/CSP is).
- T-phase: credentials passed via BB_EMAIL/BB_PASSWORD env vars — never committed; the
  runner only prints statuses/booleans (leak rows assert `includes(key)===false`).
- T-phase finding (verified, not a defect): login is guarded by the TABLE-backed
  `authLimitPolicies` (account 6/15 min, IP 20/15 min; success clears both keys), not by
  the in-memory 5/min `rateLimits.auth` preset — H1 row asserts 401×6 then 429 + Retry-After.
- T-phase: EPI category NOT asserted against prod (migration 015 still pending — E7 checks
  kpi_code presence only).
- P6: Master prompt's Section 2 prose is NOT in this repo (grep *.md: no "Section 2", no
  "Master Finish", no "ARCHITECTURE"; CLAUDE.md = generic guidelines) → docs/ARCHITECTURE.md
  written from the verified codebase with file:line citations; recorded as a deviation
  (verbatim transcription impossible).
- P6: README KPI table corrections sourced to code — cost KPIs = direct stored ₹/sq.ft,
  EPI category = Electrical (015), TOTAL_MEP_RS_SQFT category = Cost (002 seed).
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
- P4: kpi-engine silent-failure fixed minimally (error state + red banner next to Generate);
  repository inline-edit error already visible (saveError 731-732) → untouched. P4-1/2/3/4/6
  were read-only audits; formula/mapping questions routed to Needs a decision (FROZEN rule).
- P4 draft-save nuance (assumption): persist() early-returns on 5 core project fields for
  BOTH draft and submit (create-project:1425-1433 → buildProjectFieldErrors 656-666). Read as
  intentional: a projects row cannot exist without name/typology/stage/city/year. Draft still
  skips ALL design-parameter validation (1435 only runs for submitted) and never navigates away.

## Needs a decision (client / user)
- `src/lib/supabase.ts` (browser Supabase client) is now unreferenced after services.ts
  removal. Prompt forbids deleting files not on its list → left in place. Recommend deletion
  (browser-never-talks-to-Supabase architecture), but waiting for user approval.
- P4 PROVEN formula mismatch (code-verified): form `va_sqft_bua_total` = base density +
  `va_sqft_bua_ev` (`project-input-config.ts:654-657`, evVaSqft at :550) but KPI
  `TOTAL_VA_SQFT_BUA` omits the EV term (`engineering.ts:125-133`). Disagrees whenever
  EV load > 0 and no override is set. Fixing requires changing either the KPI formula
  (forbidden: no KPI formula changes) or the form compute (changes displayed value) → client call.
- P4 ambiguous override clusters (FROZEN §6, record only): cooling-load = 4 form fields
  (`project-input-config.ts:184-186,299`) vs 1 KPI COOLING_LOAD_DENSITY mapping only
  `cooling_load_carpet` (`engineering.ts:88`); transformer cluster (`:371,373` vs
  TRANSFORMER_DENSITY `:135` on raw kVA); DG cluster (`:375-380` vs DG KPIs `:141-147`
  on raw kVA). Overrides on the non-mapped siblings are ignored by the KPI panel.
- P4 null-vs-0 display edge (code-verified): form coerces null→0 via `Number(x)||0`
  (`project-input-config.ts:526-541`), KPI returns null via safeDiv/safeMul
  (`engineering.ts:58-66`) — e.g. `plant_room_area` null + BUA set → form shows 0%,
  KPI panel shows null. Display-only; fix direction unclear → client call.

## Needs the user (DB / browser / credentials)
- P2 DONE as info task: apply 014→015→016 in production, then add the three filenames to
  `.migrations-applied`. Ordered checklist with proof-SQL: `docs/MIGRATIONS_TO_APPLY.md`.
  Until then the CI "Migrations" job fails on purpose (verified exit 1 locally).
- T: full GUI black-box in a real browser needs a browser automation tool (none available in this
  session); HTTP-level black-box against a local `next start` is the substitute — recorded as scope.

## 21st: CLI-only (npx 21st 1.19.0; no MCP tool, no API_KEY_21ST, no skill)
  usage: get_usage tool NOT available (no 21st skill in session) → used `npx 21st usage --json`.
  P5 evidence (2026-12-16): freeRetrievalsPerDay=2, remaining=0 today (resets ~11 h); credits
  balance=0. Catalog path: `npx 21st find "badge" --limit 5 --json` = FREE search → id 3560
  ReUI Badge (sean0205 / ReUI library / MIT / 1356 installs); `npx 21st find 3560`
  (get_component) returned the source ONCE — captured but truncated by my own `-First 80`
  (kept: base cva string + interfaces + variant block start); retry → "Free 21st component
  limit reached (2/day, resets in about 11 h)". `npx 21st add sean0205/badge-2` (official
  install) FAILS on this machine: "Failed to launch npx: spawn npx ENOENT" (Windows spawns
  `npx` without shell/PATHEXT); direct `npx shadcn add https://21st.dev/r/...` →
  "Authentication required" (needs API_KEY_21ST env; deliberately NOT extracted from
  auth.json per secret rule). installs used: 0/2 (both attempts failed pre-install).
  Shipped: src/components/ui/badge.tsx = adapted subset of the retrieved catalog source
  (provenance header in file; base+interfaces verbatim, variant values completed against
  project tokens — globals.css defines no --destructive-foreground, so destructive follows
  button.tsx:18-19 tinted style); `radix-ui` added as the component's declared npm dep.
  `npx 21st check` (free, local): exit 0, 0 new findings on this phase's files.

### P5 ranking (candidate audit complete; at most 2 chosen, all-7 admission test)
- CHOSEN #1 = A. Form section completeness badges (create-project nav, :2121-2160).
  Problem: sticky section nav shows titles + overall progress % but no per-section counts of
  KPI-blocking missing fields; engineers discover gaps only after Save/Submit, when the amber
  banner (:2337-2367) lists everything at once and jumps to step 0.
  Data source: buildKpiMissingWarnings(form) (:693-730) — synchronous, already computes exactly
  "KPI-blocking missing fields" with a stepKey per group. Attribution per field:
  stepOwningField() = config render location (ENGINEERING_SERVICE_GROUPS fields+subGroups =
  precisely what renderGroupContent renders, :1715-1740; verified field-by-field: total_tr→hvac
  config:712, lighting_load_w→hvac :722, hvac_cost→hvac :786, electrical/bms/cctv_cost→
  electrical-dg :871/:878/:886, stp/phe_cost→plumbing-phe :951, ff/fapa_cost→fire-fighting
  :977/:986, dg_capacity_kva→electrical-dg :828, transformer_capacity_kva→electrical-dg :817,
  location_*→identity custom render :2191-2250,
  total_mep_cost→TOTAL_COST_FIELDS config:1014 rendered :2317), falling back to the group's
  stepKey for fields with no step input (dg_cost→total via Cost Summary table :2284;
  total_airflow_cfm + annual_energy_kwh→builder's electrical-dg, banner-only inputs — no
  render site, grep-verified).
  Why stepKey alone is NOT used: the builder lumps total_tr/lighting_load_w (HVAC fields) into
  stepKey 'electrical-dg' (:707-713) → badges would point at the wrong section.
  Acceptance: empty form → each section's badge count = number of KPI-missing fields rendering
  in it — identity 2, hvac 3, electrical-dg 7 (5 config + 2 banner-only fallback),
  plumbing-phe 2, fire-fighting 2, total 2 (sum 18 = builder's field total); fill total_tr →
  hvac badge alone decrements; badge carries sr-only "N KPI inputs missing in this section";
  zero validation/submit change (builder untouched).
- CHOSEN #2 = B. Stage comparison table readability (stage-comparison-table.tsx).
  Problems (all in one component): (1) raw hex #2563eb/#eff6ff/#1e40af foreign to grune
  tokens (:124-132); (2) 9px "CHANGED" tag absolutely positioned overlapping cell values
  (:132); (3) no sticky header row — stage names/status scroll away while scanning long field
  lists (wrapper :85, TableHeader :87).
  Acceptance: zero hex colors (border-l-primary/bg-primary/10/text-primary), CHANGED tag =
  inline Badge ≥11px never overlapping, header row sticky inside a max-h scroll viewport that
  is a keyboard-focusable labelled region, sticky first column (:89/:113) + horizontal scroll
  unchanged, identical rows/values, legend text (:628-630 in page.tsx) still accurate.
- REJECTED = C. Dashboard states: rate-limit panel already has loading (:361-362), error
  (:363-364), empty (:313-314); typology empty-checked (:495); only gap = recentActivity empty
  state (:225 renders only when >0) — too thin to rank above A/B, both of which sit on primary
  workflows. Not shipped (max 2 allowed).

## UI changes shipped: candidate | source | deps added | acceptance check
- A. Section completeness badges (create-project section navigator) | 21st catalog Badge id 3560
  (adapted — see 21st section) | radix-ui (catalog component's declared dep) | empty form →
  identity 2, hvac 3, electrical-dg 7, plumbing-phe 2, fire-fighting 2, total 2 (sums to 18 =
  builder's field total; attribution = stepOwningField config render location with stepKey
  fallback for banner-only fields); fill total_tr → hvac badge decrements alone; badge carries
  sr-only "N KPI inputs missing in this section"; buildKpiMissingWarnings + submit gates
  untouched → gate green (tsc=0, lint=0, 43/43) + build=0.
- B. Stage comparison readability (stage-comparison-table.tsx) | same Badge + Table
  containerClassName/containerProps (additive props) | none beyond A's | zero hex colors —
  cell = border-l-4 border-l-primary bg-primary/10 hover:bg-primary/15 font-bold (was
  #2563eb/#eff6ff/#1e40af), CHANGED = inline Badge default text-xs ≥12px never overlapping
  (was 9px absolute over the value); header row sticky top-0 (z-20, corner z-30) inside
  max-h-[65vh] scroll region exposed as tabIndex=0 role=region aria-label="Stage comparison
  table"; sticky first column + horizontal scroll unchanged; identical rows/values; legend
  (repository/[id]:628-630) still accurate → gate + build green.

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

### P4 findings (all code-verified; no DB/browser → nothing runtime-verified in P4)
- P4-1 mapping table (form field → KPI, override honored both sides):
  `plant_room_bua_pct`→PLANT_ROOM_PCT (engineering.ts:70), `leasable_plant_room_bua_pct`→
  LEASABLE_PLANT_ROOM_PCT (:73), `shaft_area_bua_pct`→SHAFT_AREA_PCT (:76), `population`→
  POPULATION (:79-80), `cooling_load_carpet`→COOLING_LOAD_DENSITY (:88),
  `total_va_sqft_carpet`→TOTAL_VA_SQFT_CARPET (:106), `total_va_sqft_saleable`→
  TOTAL_VA_SQFT_SALEABLE (:116), `va_sqft_bua_total`→TOTAL_VA_SQFT_BUA (:126).
  Round-trip proven: form override (renderField create-project:1580-1582, override wins,
  "Calculated:" line still shown, ComputedResult :832-835) → persisted by
  collectExtendedFields (project-input-config.ts:1066-1090; computed fields ARE in
  EXTENDED_FIELD_META :169-432, so they persist under the same key, create-project:1513)
  → KPI reads same key via override() (engineering.ts:53-56). Covered by tests/kpi-override
  (8 override tests, runtime-verified in npm test).
- P4-1 UNMAPPED form-computed fields (no KPI reads them → cannot contradict): ct_range,
  ct_approach (config:257-258), cooling_load_saleable/superstructure/density_sqft_tr
  (:184-185,599), dehumidified/fresh-air CFM (:300-301), chw/condenser pumping, cooling
  tower (:302-304), mep_package_value_crores (:176), solar_total_kwp (:338),
  water/rainwater/recharge (:430-432), va_sqft_bua_tenant/common_ex_ev (:361-362),
  transformer_sizing_after_loading, va_sqft_transformer (:371,373), dg_load_va_saleable/
  bua, va_sqft_dg_capacity, dg_set_kva_after_loading (:375-380).
- P4-1 KPIs with NO override mapping (recompute only): CFM_SQFT (:91), KW_PER_TR (:93),
  TRANSFORMER_DENSITY (:135), LIGHTING_W_SQFT (:138), DG_LOAD_DENSITY (:141),
  DG_CAPACITY_DENSITY (:144), EPI (:149); cost KPIs read raw columns (:102,152-177) so
  form input = KPI value by construction.
- P4-1 PROVEN disagreement: `va_sqft_bua_total` — see Needs a decision (EV term).
- P4-2 (a) TRUE: project-field errors block before write (create-project:1425-1433);
  submit runs runValidation → returns before createProject/updateProject (:1447-1461 vs
  :1477-1483); server re-checks in status/route.ts:90-96.
- P4-2 (b) PARTIAL (nuance recorded in Decisions): draft skips design-param validation
  (:1435 is submitted-only) and never navigates away (only router.replace adds ?id= for a
  new draft, :1527-1529; message :1530-1532); it DOES early-return on the 5 core project
  fields (:1425-1433, defs :656-666) — kept, a projects row needs them.
- P4-2 (c) TRUE: failed save keeps form state — catch :1533-1550 sets error + local draft,
  never resets `form`; finally :1551-1554 clears flags only.
- P4-2 (d) TRUE: edit hydration loads BOTH project+inputs — Promise.all(getProjectById,
  getProjectInputs) :1290-1304 → buildFormFromProject; stage-baseline copy same pattern
  :1203-1210; extended_fields flattened into form :596-597.
- P4-2 (e) TRUE: server status route rejects submit on required rules
  (status/route.ts:90-96).
- P4-3 TRUE: validation panel includes extended_fields — stored results built with
  `...i.extended_fields` (repository/[id]:384-397); live recompute while editing from
  editForm (:346-359, editForm built via flattenExtendedFields :778-782); after inline
  admin edit → upsert → KPI recalc → loadData() re-fetches and re-evaluates
  (:748-758). Rows for fields outside editableInputKeys still appended (:252-257).
- P4-4 report: autofill overwrite happens ONLY after explicit confirm dialog that states
  "This will overwrite any existing values..." (create-project:2012-2033, Confirm/Cancel);
  handleAutoFill guards typology+BUA first (:1149-1159). Marking = transient banner
  "Auto-filled N fields based on <typology>" (:1173, rendered :2006-2010); individual
  fields are NOT marked and no marker persists after save (autofilled data indistinguishable
  from entered data in the repository) — report-only per prompt. Role: button (:1982-1990)
  has NO role gating; RoleGuard exists only on admin pages (kpi-library:256,
  validation-rules:223, approvals:270); (app)/layout.tsx:9-10 only requires auth →
  autofill available to every authenticated role.
- P4-5 board3 SILENT failure proven: handleGenerate catch only console.error
  (kpi-engine-client.tsx:115-116 pre-fix), results stayed null → results block (:326)
  rendered nothing → user saw no error, no results, no empty state. FIXED in 492858b:
  generateError state + role="alert" red banner under the Generate button (matches the
  importMessage error style used in create-project:2007). Board2 NOT silent: setSaveError
  (:761) renders at :731-732 → untouched. Note: prompt cited "page.tsx:126" — actual file
  is kpi-engine-client.tsx (server/client split from perf work), pre-fix catch at :115-116.
- P4-6 record only: Next 16 bundled docs (node_modules/next/dist/docs/01-app/03-api-
  reference/03-file-conventions/proxy.md) say the `middleware` file convention is DEPRECATED
  and renamed to `proxy`; it still works and `npm run build` prints "ƒ Proxy (Middleware)"
  with no warning (P0/P1/P3 build outputs). Prompt's rule = change only if build warns or
  docs say the old name stops working → NO rename done; rename recommended later.

## FROZEN observations (record only, change nothing)
- middleware.ts uses the deprecated-but-working `middleware` name (Next 16 docs) — no build
  warning, not renamed (P4-6 rule). See Findings.
- Stage list, signup/access model, CPO/CPM labels, kW vs kVA, KL vs m³, certifications
  "at least 10", duplicated "Section 5" numbering: NOT observed directly in P4 reads; the
  ambiguous override clusters + va_sqft_bua_total EV mismatch are recorded under
  Needs a decision (they are the §6 "remaining ambiguous override mappings").
- Auto-Fill Bot overwrites engineering values only after an explicit confirm that discloses
  it (create-project:2012-2033); no per-field marking persists — left as-is per §2.10-7
  (report, do not remove).
- P4-1 (code-verified; KPI side also runtime-verified by tests/kpi-override.test.mjs): 8
  confirmed 1:1 override mappings — PLANT_ROOM_PCT←plant_room_bua_pct (engineering.ts:70),
  LEASABLE_PLANT_ROOM_PCT←leasable_plant_room_bua_pct (:73), SHAFT_AREA_PCT←shaft_area_bua_pct
  (:76), POPULATION←population (:79-80), COOLING_LOAD_DENSITY←cooling_load_carpet (:88),
  TOTAL_VA_SQFT_CARPET←total_va_sqft_carpet (:105-107), TOTAL_VA_SQFT_SALEABLE←
  total_va_sqft_saleable (:115-117), TOTAL_VA_SQFT_BUA←va_sqft_bua_total (:125-127).
  Form side: renderField shows override when numeric else recomputes (create-project:1578-1593)
  and ALWAYS also shows the live "Calculated:" line (ComputedResult 832-835) — divergence is
  visible, never hidden. Overrides persist to extended_fields (collectExtendedFields includes
  computed keys — they live in EXTENDED_FIELD_META, project-input-config:169-432; save at
  create-project:1513; restore via flattenExtendedFields 596-597) → both sides read the same
  stored value → cannot disagree for mapped fields when an override exists.
- P4-1 (code-verified): form-only computed fields with NO KPI counterpart (no disagreement
  possible): ct_range/ct_approach (:257-258), mep_package_value_crores (:176), solar_total_kwp
  (:338), water_consumption_kl_person/rainwater_tank_capacity_kl/recharge_capacity_kl
  (:430-432), va_sqft_bua_tenant/va_sqft_bua_common_ex_ev (:361-362), dehumidified/fresh_air
  cfm_sqft + pumping/cooling-tower densities (:300-304), cooling_load_saleable/
  superstructure/density_sqft_tr (:184-185,:299 — only cooling_load_carpet maps to a KPI).
  KPIs with NO override mapping (recompute from raw inputs, no same-quantity form field):
  CFM_SQFT (:90), KW_PER_TR (:93), TRANSFORMER_DENSITY (:135), LIGHTING_W_SQFT (:138),
  DG_LOAD_DENSITY (:141), DG_CAPACITY_DENSITY (:144), EPI (:149), cost KPIs (:102,:152-177
  read raw cost columns directly = same values the form stores).
- P4-2 (code-verified) invariants: (a) HOLD — validation before any write: project-field
  errors return at create-project:1425-1433, submit rules at :1447-1461 both precede
  createProject/updateProject (:1477-1479) and upsertProjectInputs (:1483); server re-check
  status/route.ts:90-96. (b) PARTIAL — draft skips design-param validation (gate at :1435 is
  submitted-only) and never navigates away (only router.replace adds ?id= for a new project
  :1527-1529); but draft early-returns on 5 core project fields (:656-666) — recorded as
  intentional (a project row needs those). (c) HOLD — failed save keeps form state: catch
  :1533-1550 sets error + writes local draft, never clears `form`; finally :1551-1554 resets
  flags. (d) HOLD — edit hydration loads project AND inputs: Promise.all(getProjectById,
  getProjectInputs) at :1293-1298 → buildFormFromProject (extended_fields flattened 596-597).
  (e) HOLD — server rejects submit on required rules: status/route.ts:90-96. No bug proven →
  no new test added.
- P4-3 (code-verified): repository detail validation panel is in sync — stored results built
  from flat inputs + extended_fields spread (repository/[id]:384-397); live recompute from
  editForm while editing (:346-359); after inline admin edit: upsert (:748) → KPI recalc
  (:749-756) → loadData() (:758) refetches and re-evaluates; computed display fills missing
  values only, stored overrides win (buildDisplayInputs :202-206).
- P4-4 (code-verified, report only): Auto-Fill overwrite requires explicit confirm —
  handleAutoFill guards typology+BUA (create-project:1149-1159), confirm dialog :2012-2033
  states "This will overwrite any existing values in the engineering fields" with Confirm/
  Cancel; confirmAutoFill :1161-1179 then writes and resets kpiWarnings. Marking = form-level
  banner only ("Auto-filled N fields based on typology", :1173 rendered :2006-2010); individual
  fields are NOT marked as synthetic. No role gating on the button (:1982-1990); RoleGuard
  exists only on admin pages (kpi-library:256, validation-rules:223, approvals:270), form page
  is auth-only (app/layout.tsx:9-10) → available to every authenticated role. Per prompt:
  report, do not remove.
- P4-5 (code-verified): board3 kpi-engine catch was SILENT — console.error only
  (kpi-engine-client.tsx:115-116), results stays null (nulled :72), results block renders
  only `if (results)` (:326) → after a failure the user saw nothing. FIXED in 492858b:
  generateError state + red role=alert banner under the Generate button (banner pattern
  copied from create-project importMessage). board2 repository inline-edit was NOT silent —
  setSaveError (:761) renders at :731-732 → untouched.
- P4-6 (code-verified): Next 16 bundled docs (node_modules/next/dist/docs/01-app/
  03-api-reference/03-file-conventions/proxy.md:11) say the `middleware` file convention is
  "deprecated and has been renamed to `proxy`" — but the build prints "ƒ Proxy (Middleware)"
  with NO deprecation warning (P0/P1/P3 build outputs) and the old name works. Per prompt
  rule ("change only if the build warns or docs say the old name stops working") → NO rename;
  record only.

## FROZEN observations (record only, change nothing)
- P4-6: middleware.ts uses the deprecated-but-functional Next 16 `middleware` convention
  (evidence above). Rename to proxy.ts is NOT required by the prompt's criteria; note for
  a future Next upgrade.
- P4-1: ambiguous override mappings (cooling-load/transformer/DG clusters) and the
  va_sqft_bua_total EV-term mismatch are FROZEN §6 items → recorded under Needs a decision,
  no code changed.
