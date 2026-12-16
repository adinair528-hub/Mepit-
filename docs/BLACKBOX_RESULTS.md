# Black-box test results (T-phase)

- Run: 2026-12-16T15:41:18.676Z  ·  Target: http://localhost:3100  ·  Rows: 75
- Score: **75/75** — 100/100
- Runner: `scripts/blackbox.mjs` · matrix: `docs/BLACKBOX_MATRIX.md`

| ID | Area | Check | Result | Detail |
|---|---|---|---|---|
| A1 | Boot | GET / redirects to /dashboard | PASS | status=307 location=/dashboard |
| A2 | Boot | unauthenticated / lands on /login | PASS | status=200 url=http://localhost:3100/login?redirect=%2Fdashboard |
| A3 | Boot | GET /login 200 with CSP header | PASS | status=200 csp=true |
| B1 | Auth | wrong password -> 401 | PASS | status=401 error=Invalid email or password |
| B2 | Auth | malformed JSON -> 400 | PASS | status=400 |
| B3 | Auth | valid login -> 200 + secure session cookies | PASS | status=200 session=true refresh=true |
| B4 | Auth | public signup disabled -> 403 | PASS | status=403 error=Account registration is managed by an administrator |
| B5 | Security | foreign Origin mutation -> 403 | PASS | status=403 error=Request origin rejected |
| B6 | Security | missing Origin mutation (prod) -> 403 | PASS | status=403 error=Request origin rejected |
| A4 | Boot | authenticated / lands on /dashboard | PASS | status=200 url=http://localhost:3100/dashboard |
| C1 | Unauth | GET /api/projects without session -> 401 | PASS | status=401 error=Unauthorized |
| C2 | Unauth | GET /api/dashboard without session -> 401 | PASS | status=401 error=Unauthorized |
| C3 | Unauth | GET /api/kpi-formulas without session -> 401 | PASS | status=401 error=Unauthorized |
| C4 | Unauth | GET /api/users without session -> 401 | PASS | status=401 error=Unauthorized |
| C5 | Unauth | GET /api/audit-log without session -> 401 | PASS | status=401 error=Unauthorized |
| C6 | Unauth | protected page redirects to /login | PASS | status=307 location=/login?redirect=%2Fboard1%2Fcreate-project |
| E1 | API | users/me returns admin identity | PASS | status=200 role=admin |
| E2 | API | GET /api/projects -> 200 array | PASS | status=200 len=6 |
| E3 | API | admin submitted_by bypass -> 200 array | PASS | status=200 |
| E4 | API | status_in filter honoured | PASS | status=200 bad=0 |
| E5 | API | invalid status_in dropped gracefully -> 200 array | PASS | status=200 |
| E6 | API | dashboard payload is an object | PASS | status=200 keys=3 |
| E7 | API | KPI catalog >=25 with HVAC_RS_SQFT + EPI | PASS | status=200 len=25 |
| E8 | API | validation rules >=7 | PASS | status=200 len=17 |
| E9 | API | by-status/draft -> 200 array | PASS | status=200 |
| E10 | API | rate-limit status exposes auth bucket (5/min) | PASS | status=200 |
| E11 | API | audit-log (admin) -> 200 array | PASS | status=200 |
| F1 | CRUD | create BBTEST project -> 201 | PASS | status=201 status_field=draft |
| F2 | CRUD | create with empty payload -> 400 | PASS | status=400 |
| F3 | CRUD | read back created project | PASS | status=200 |
| F4 | CRUD | rename project -> 200 | PASS | status=200 |
| F4b | CRUD | unknown field rejected (strict) -> 400 | PASS | status=400 |
| D1 | Page | GET /dashboard -> 200 HTML | PASS | status=200 |
| D2 | Page | GET /board1/create-project -> 200 HTML | PASS | status=200 |
| D3 | Page | GET /board2/repository -> 200 HTML | PASS | status=200 |
| D4 | Page | GET /board2/repository/599c3f38-f4ca-4f42-8117-82321c777ad0 -> 200 HTML | PASS | status=200 |
| D5 | Page | GET /board3/kpi-engine -> 200 HTML | PASS | status=200 |
| D6 | Page | GET /admin/kpi-library -> 200 HTML | PASS | status=200 |
| D7 | Page | GET /admin/approvals -> 200 HTML | PASS | status=200 |
| D8 | Leak | service-role key absent from dashboard HTML | PASS | leaked=false |
| F5 | Workflow | submit before inputs -> 400 + validation_errors | PASS | status=400 errors=8 |
| F6 | Workflow | invalid transition draft->approved -> 400 | PASS | status=400 error=Cannot transition from 'draft' to 'approved' |
| F7 | Inputs | negative total_tr -> 400 | PASS | status=400 |
| F8 | Inputs | save required inputs -> 201 | PASS | status=201 |
| F9 | Inputs | inputs round-trip | PASS | status=200 total_tr=100 |
| F10 | Workflow | draft->submitted with required inputs -> 200 | PASS | status=200 prev=draft |
| F11 | Workflow | submitted->under_review (admin) -> 200 | PASS | status=200 |
| F12 | Workflow | under_review->approved (admin) -> 200 | PASS | status=200 |
| F13 | Workflow | invalid transition approved->submitted -> 400 | PASS | status=400 |
| F14 | KPI | KPI preview -> 200 array >=25 with formula metadata | PASS | status=200 len=25 |
| F15 | KPI | KPI store -> 201 array >=25 | PASS | status=201 len=25 |
| F16 | KPI | stored KPIs readable -> 200 array >=25 | PASS | status=200 len=25 |
| F17 | KPI | clear KPIs -> 200 | PASS | status=200 |
| F18 | KPI | KPIs empty after clear | PASS | status=200 len=0 |
| F19 | KPI | KPIs restored -> 201 | PASS | status=201 |
| F20 | API | project bundle -> 200 JSON | PASS | status=200 |
| F21 | Validation | validate with data -> 200 rule array | PASS | status=200 len=9 |
| F22 | Validation | validate without data -> 400 | PASS | status=400 |
| G1 | Admin | list users includes test account | PASS | status=200 len=2 |
| G2 | Admin | create BBTEST_KPI formula -> 201 | PASS | status=201 |
| G3 | Admin | patch formula -> 200 | PASS | status=200 |
| G4 | Admin | delete formula -> 200 | PASS | status=200 |
| H1 | RateLimit | account limiter: 401 x6 then 429 + Retry-After | PASS | statuses=401,401,401,401,401,401,429 retry-after=1800 |
| H2 | RateLimit | write bucket returns 429 within <=40 attempts | PASS | stop_at=9 statuses=200,200,200,200,200,200,200,200,… |
| I1 | Security | login CSP includes script-src | PASS | status=200 |
| I2 | Security | API responses are no-store | PASS | status=200 cc=no-store, max-age=0 |
| I3 | Leak | service-role key absent from login HTML | PASS | leaked=false |
| K1 | Cleanup | service role sees BBTEST project | PASS | status=200 len=1 |
| K2 | Cleanup | delete inputs/outputs/audit -> 204 | PASS | statuses=200,200,200 |
| K3 | Cleanup | delete BBTEST project -> 204 | PASS | status=200 |
| K4 | Cleanup | no BBTEST rows remain (projects + formulas) | PASS | projects=0 formulas=0 |
| K5 | Cleanup | deleted project -> 404 via API | PASS | status=404 |
| L1 | Logout | logout clears both cookies | PASS | status=200 cleared=2 |
| L2 | Logout | API after cookie clear -> 401 | PASS | status=401 |
| L3 | Logout | page after cookie clear -> /login | PASS | status=307 location=/login?redirect=%2Fdashboard |

