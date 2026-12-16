# Migrations to apply (014–016)

Status: **not applied to production.** `.migrations-applied` lists 001–013 only; the repo has
001–016. This file is the ordered checklist. After applying, add each filename to
`.migrations-applied` (one per line) — only then will `scripts/check-migrations-ci.sh` pass.

Apply in numeric order: **014 → 015 → 016.** (016 depends on 014's unique index to be
idempotent — see below.)

---

## 014_deduplicate_validation_rules.sql

- **What it changes:** deletes duplicate `validation_rules` rows, keeping the lowest `id` per
  `(field_name, rule_type, error_message)`; then creates the unique index
  `idx_validation_rules_unique_rule` on those three columns. (009 inserted its 4 `required`
  rules as duplicates because no unique constraint existed at the time.)
- **Idempotent:** yes — the DELETE removes nothing on a second run and the index uses
  `IF NOT EXISTS`.
- **Caution (read before applying):** the dedupe key does **not** include `rule_expression`.
  Two rules with the same field/type/message but different expressions would collapse into
  one (the lower id survives). Pre-check:
  ```sql
  SELECT field_name, rule_type, error_message, COUNT(*),
         COUNT(DISTINCT rule_expression::text) AS distinct_expressions
  FROM validation_rules
  GROUP BY 1, 2, 3
  HAVING COUNT(*) > 1;
  ```
  If `distinct_expressions > 1` on any row, stop and review manually before applying.
- **Proof it is applied:**
  ```sql
  SELECT COUNT(*) FROM pg_indexes
  WHERE tablename = 'validation_rules' AND indexname = 'idx_validation_rules_unique_rule';
  -- expect 1

  SELECT field_name, rule_type, error_message, COUNT(*)
  FROM validation_rules GROUP BY 1, 2, 3 HAVING COUNT(*) > 1;
  -- expect 0 rows
  ```
- **User sees before → after:** before — duplicate rows in Admin → Validation Rules and the
  same error message repeated twice when a submit hits those fields. After — one row and one
  message per rule.
- **App tolerance:** code works before and after (code-verified). Pre-014 duplicates only
  produce repeated identical advisory messages (`validation-engine.ts:21` loops all rules, no
  dedupe). Post-014, creating an exact-duplicate rule via the admin API now fails with a
  500 instead of silently duplicating (unique violation surfaced by `sanitizeDatabaseError`).
- **Rollback:** not reversible — the deleted duplicate rows are gone (restore from backup if
  ever needed). The index can be dropped: `DROP INDEX IF EXISTS idx_validation_rules_unique_rule;`

## 015_fix_epi_category.sql

- **What it changes:** `UPDATE kpi_formulas SET category = 'Electrical' WHERE kpi_code = 'EPI';`
  (EPI was seeded under `Sustainability`.)
- **Idempotent:** yes — re-running is a no-op.
- **Proof it is applied:**
  ```sql
  SELECT category FROM kpi_formulas WHERE kpi_code = 'EPI';
  -- expect 'Electrical'
  ```
- **User sees before → after:** before — the EPI KPI is grouped under **Sustainability** in
  Admin → KPI Library and in KPI output groupings. After — grouped under **Electrical**.
- **App tolerance:** code works before and after (code-verified). Both categories exist in the
  hardcoded category lists (`src/types/index.ts:17`, `admin/kpi-library/page.tsx:32`,
  `kpi-engine-client.tsx:122`, `board2/repository/[id]/page.tsx:454`), so either value renders.
- **Rollback:** `UPDATE kpi_formulas SET category = 'Sustainability' WHERE kpi_code = 'EPI';`

## 016_add_bua_reconciliation_rule.sql

- **What it changes:** inserts a `cross_field` validation rule on `built_up_area`:
  `{"min_sum_of": ["bua_substructure", "bua_superstructure"], "tolerance_pct": 0.01}` —
  warns when Total BUA ≠ Substructure + Superstructure (1% tolerance, minimum 1 sq.ft).
- **Idempotent:** **only after 014.** `ON CONFLICT DO NOTHING` with no conflict target needs a
  unique constraint to fire; 014's index provides it. Applied after 014 → re-run is a no-op.
  Applied without 014 → every run inserts another duplicate row.
- **Proof it is applied:**
  ```sql
  SELECT COUNT(*) FROM validation_rules
  WHERE field_name = 'built_up_area' AND rule_type = 'cross_field'
    AND error_message = 'Total Built Up Area should equal the sum of Substructure and Superstructure areas.';
  -- expect 1
  ```
- **User sees before → after:** before — no BUA reconciliation check exists anywhere. After —
  an **advisory** (non-blocking) warning on the form and repository validation panel when the
  areas do not reconcile. Blocking on submit is limited to `rule_type='required'`
  (`create-project/page.tsx:1448`, `status/route.ts:90-96`), so this rule never blocks a submit.
- **App tolerance:** code works before and after (code-verified). The engine implements
  `min_sum_of` + `tolerance_pct` exactly as written (`validation-engine.ts:59-73`, default
  tolerance 0.01 matches the rule) and both `bua_*` fields exist as extended fields
  (`project-input-config.ts:161-162`).
- **Rollback:**
  ```sql
  DELETE FROM validation_rules
  WHERE field_name = 'built_up_area' AND rule_type = 'cross_field'
    AND error_message = 'Total Built Up Area should equal the sum of Substructure and Superstructure areas.';
  ```

---

## Code that breaks if 014–016 are missing

**None found (code-verified).** `project-schema-compat.ts` covers 010/011 column differences
only; 014–016 change rows inside `validation_rules` / `kpi_formulas`, both of which the app
reads generically (`SELECT *`). The app runs correctly on 001–013; applying the three
migrations only adds the behaviours described above.

## CI

`.github/workflows/ci.yml` runs `bash scripts/check-migrations-ci.sh` as the **Migrations**
job. It **fails on purpose** until the three migrations are applied and listed in
`.migrations-applied` — that is the signal, not a regression.
