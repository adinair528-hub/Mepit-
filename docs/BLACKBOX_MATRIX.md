# T-phase — Black-box HTTP test matrix

**Scope:** HTTP-level black-box testing of the built app (`next start`, production mode)
against the real Supabase project from `.env.local`. No Docker → no local Supabase stack;
no browser-automation tool in session → real-browser GUI testing is out of scope (recorded
in `docs/MASTER_STATE.md`). Rows marked here are executed by `scripts/blackbox.mjs`.

**Rules**

- Credentials come from the environment (`BB_EMAIL`, `BB_PASSWORD` — required; never
  committed). Test data is prefixed `BBTEST-` / `BBTEST_` and is deleted by the runner
  (service-role REST) at the end of every run, including crashed runs.
- Secrets are never printed: leak checks assert a boolean (`html.includes(key) === false`).
- Rate-limit budgets respected: the login limiter is table-backed (`authLimitPolicies`:
  account 6/15 min, IP 20/15 min — a successful login clears both keys), the in-memory API
  buckets are read 120/min and write 30/min (H2 hammers the write bucket last, on purpose).
- 100/100 = every row PASS. The run writes `docs/BLACKBOX_RESULTS.md`.

**How to run**

```powershell
npx next start -p 3100           # production build, .env.local is picked up automatically
$env:BB_EMAIL='…'; $env:BB_PASSWORD='…'
node scripts/blackbox.mjs        # optional: BB_BASE_URL=http://localhost:3100
```

## Matrix (75 rows)

| ID | Area | Request | Expected |
|---|---|---|---|
| A1 | Boot | `GET /` (no cookie, manual redirect) | 3xx → `/dashboard` |
| A2 | Boot | `GET /` (no cookie, follow) | ends at `/login`, 200 |
| A3 | Boot | `GET /login` | 200 HTML + `Content-Security-Policy` |
| A4 | Boot | `GET /` (with session cookie, follow) | ends at `/dashboard`, 200 |
| B1 | Auth | `POST /api/auth/session` wrong password | 401 `Invalid email or password` |
| B2 | Auth | `POST /api/auth/session` malformed JSON | 400 |
| B3 | Auth | `POST /api/auth/session` valid credentials | 200 `{success:true}` + `Set-Cookie __session` (HttpOnly, Max-Age=3600) and `__refresh` |
| B4 | Auth | `POST /api/auth/session?signup=1` (public signup off) | 403 registration managed |
| B5 | Security | mutation with foreign `Origin` | 403 `Request origin rejected` |
| B6 | Security | mutation with **no** `Origin` (prod) | 403 `Request origin rejected` |
| C1 | Unauth | `GET /api/projects` | 401 `Unauthorized` |
| C2 | Unauth | `GET /api/dashboard` | 401 |
| C3 | Unauth | `GET /api/kpi-formulas` | 401 |
| C4 | Unauth | `GET /api/users` | 401 |
| C5 | Unauth | `GET /api/audit-log` | 401 |
| C6 | Unauth | `GET /board1/create-project` (manual) | 3xx → `/login` |
| E1 | API | `GET /api/users/me` | 200, role `admin`, email matches |
| E2 | API | `GET /api/projects` | 200 array |
| E3 | API | `GET /api/projects?submitted_by=<random uuid>` | 200 array (admin bypass) |
| E4 | API | `GET /api/projects?status_in=draft,approved` | 200, every row in {draft, approved} |
| E5 | API | `GET /api/projects?status_in=bogus` | 200 array (invalid filter dropped) |
| E6 | API | `GET /api/dashboard` | 200 object (non-array, ≥1 key) |
| E7 | API | `GET /api/kpi-formulas` | 200 array ≥25 incl. `HVAC_RS_SQFT`, `EPI` |
| E8 | API | `GET /api/validation-rules` | 200 array ≥7 |
| E9 | API | `GET /api/projects/by-status/draft` | 200 array |
| E10 | API | `GET /api/rate-limit/status` | 200, config contains `"maxRequests":5` (auth bucket) |
| E11 | API | `GET /api/audit-log` | 200 array |
| F1 | CRUD | `POST /api/projects` valid BBTEST payload | 201, uuid id, status `draft` |
| F2 | CRUD | `POST /api/projects` `{}` | 400 |
| F3 | CRUD | `GET /api/projects/{id}` | 200, name matches |
| F4 | CRUD | `PATCH /api/projects/{id}` rename | 200, renamed |
| F4b | CRUD | `PATCH /api/projects/{id}` unknown field | 400 (strict schema) |
| F5 | Workflow | `PATCH …/status` draft→submitted, no inputs | 400 + `validation_errors` ≥4 |
| F6 | Workflow | `PATCH …/status` draft→approved | 400 invalid transition |
| F7 | Inputs | `PUT …/inputs` `total_tr:-5` | 400 |
| F8 | Inputs | `PUT …/inputs` required set (TR/tenant/transformer/DG/MEP cost) | 201 |
| F9 | Inputs | `GET …/inputs` | 200, values round-trip |
| F10 | Workflow | `PATCH …/status` draft→submitted | 200, previous `draft` |
| F11 | Workflow | `PATCH …/status` submitted→under_review | 200 |
| F12 | Workflow | `PATCH …/status` under_review→approved | 200 |
| F13 | Workflow | `PATCH …/status` approved→submitted | 400 invalid transition |
| F14 | KPI | `POST …/kpis {preview:true}` | 200 array ≥25 with `kpi_formula` |
| F15 | KPI | `POST …/kpis` (store) | 201 array ≥25 |
| F16 | KPI | `GET …/kpis` | 200 array ≥25 |
| F17 | KPI | `DELETE …/kpis` | 200 success |
| F18 | KPI | `GET …/kpis` | 200 empty array |
| F19 | KPI | `POST …/kpis` (restore) | 201 |
| F20 | API | `GET …/bundle` | 200 JSON object |
| F21 | Validation | `POST /api/validate {data:{…}}` | 200 rule-result array |
| F22 | Validation | `POST /api/validate {}` | 400 |
| D1 | Page | `GET /dashboard` (authed) | 200 HTML |
| D2 | Page | `GET /board1/create-project` | 200 HTML |
| D3 | Page | `GET /board2/repository` | 200 HTML |
| D4 | Page | `GET /board2/repository/{id}` | 200 HTML |
| D5 | Page | `GET /board3/kpi-engine` | 200 HTML |
| D6 | Page | `GET /admin/kpi-library` | 200 HTML |
| D7 | Page | `GET /admin/approvals` | 200 HTML |
| D8 | Leak | dashboard HTML vs service-role key | key absent (boolean only) |
| G1 | Admin | `GET /api/users` | 200 array incl. test account |
| G2 | Admin | `POST /api/kpi-formulas` `BBTEST_KPI` | 201 id |
| G3 | Admin | `PATCH /api/kpi-formulas/{id}` | 200 |
| G4 | Admin | `DELETE /api/kpi-formulas/{id}` | 200 |
| H1 | RateLimit | 7 × bad login, fake email (account bucket: 6 per 15 min) | 401 ×6 then 429 with `Retry-After` |
| H2 | RateLimit | hammer `POST /api/validate` until 429 (write bucket, ≤40) | 429 within ≤40 attempts, prior 200 |
| I1 | Security | `GET /login` CSP contains `script-src` | true |
| I2 | Security | `GET /api/projects` (authed) `Cache-Control` | contains `no-store` |
| I3 | Leak | login HTML vs service-role key | key absent |
| K1 | Cleanup | service REST list `BBTEST-%` projects | ≥1 (runner's own rows) |
| K2 | Cleanup | service REST delete inputs/outputs/audit | 204 each |
| K3 | Cleanup | service REST delete project | 204 |
| K4 | Cleanup | re-list BBTEST projects **and** formulas | 0 and 0 |
| K5 | Cleanup | `GET /api/projects/{id}` after delete (authed) | 404 |
| L1 | Logout | `DELETE /api/auth/session` | 200 + `__session`/`__refresh` cleared (Max-Age=0) |
| L2 | Logout | `GET /api/projects` after cookie clear | 401 |
| L3 | Logout | `GET /dashboard` after cookie clear | 3xx → `/login` |

Execution order: A1–A3 → B → A4 (needs the B3 session cookie) → C → E → F1–F4b → D →
F5–F22 → G → H1 → H2 → I → K → L.
(Insertions keep every dependency explicit: A4 needs the login from B3; D4 needs the F1
project id; H2 runs while the write window is still open; L runs after K because K5 needs
a live session. H1's account policy is `authLimitPolicies.account` = 6 attempts / 15 min,
blocked on the 7th — the in-memory 5/min preset is a different bucket.)
