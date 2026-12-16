#!/usr/bin/env node
// Black-box HTTP test runner for the T-phase matrix (docs/BLACKBOX_MATRIX.md).
// Assumes a production build is served at BB_BASE_URL (default http://localhost:3100):
//   npx next start -p 3100
// Credentials come from env: BB_EMAIL, BB_PASSWORD (required, never committed).
// Test rows are prefixed BBTEST- and are deleted via the service-role REST API at the
// end of every run (including crashed runs). Secrets are never printed.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.BB_BASE_URL ?? 'http://localhost:3100').replace(/\/$/, '');
const EMAIL = process.env.BB_EMAIL;
const PASSWORD = process.env.BB_PASSWORD;

if (!EMAIL || !PASSWORD) {
  console.error('BB_EMAIL and BB_PASSWORD must be set in the environment (see docs/BLACKBOX_MATRIX.md).');
  process.exit(2);
}

function loadEnvFile() {
  const env = {};
  const path = resolve(ROOT, '.env.local');
  if (!existsSync(path)) {
    console.error('.env.local is missing — cannot reach Supabase for cleanup.');
    process.exit(2);
  }
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    env[match[1]] = value;
  }
  return env;
}

const ENV = loadEnvFile();
const SUPABASE_URL = ENV.NEXT_PUBLIC_SUPABASE_URL ?? ENV.SUPABASE_URL;
const SERVICE_KEY = ENV.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('.env.local must define NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for cleanup.');
  process.exit(2);
}

const ORIGIN = BASE;
const STAMP = Date.now();
const PROJECT_NAME = `BBTEST-${STAMP}-blackbox`;

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

const results = [];

function record(id, area, name, pass, detail = '') {
  const safe = String(detail).replace(/\s+/g, ' ').slice(0, 240);
  results.push({ id, area, name, pass, detail: safe });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${id.padEnd(4)} ${name}${pass ? '' : `  -- ${safe}`}`);
}

async function hit(method, path, opts = {}) {
  const url = path.startsWith('http') ? path : BASE + path;
  const headers = { ...(opts.headers ?? {}) };
  // Production middleware rejects mutations without a matching Origin unless
  // origin: null is passed explicitly (row B6).
  if (opts.origin !== null) headers.origin = opts.origin ?? ORIGIN;
  if (opts.cookie) headers.cookie = opts.cookie;
  let body = opts.body;
  if (body !== undefined && typeof body !== 'string') {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const res = await fetch(url, {
    method,
    headers,
    body,
    redirect: opts.redirect ?? 'follow',
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return {
    status: res.status,
    headers: res.headers,
    text,
    json,
    url: res.url,
    location: res.headers.get('location'),
    setCookies: typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [],
  };
}

function sessionCookie(setCookies) {
  const pairs = [];
  for (const sc of setCookies) {
    const [pair] = sc.split(';');
    const eq = pair.indexOf('=');
    const name = pair.slice(0, eq);
    const value = pair.slice(eq + 1);
    if (value !== '' && (name === '__session' || name === '__refresh')) pairs.push(pair);
  }
  return pairs.join('; ');
}

function cookieCleared(setCookies, name) {
  return setCookies.some((sc) => {
    const [pair] = sc.split(';');
    const eq = pair.indexOf('=');
    return (
      pair.slice(0, eq) === name &&
      (pair.slice(eq + 1) === '' || /max-age=0/i.test(sc))
    );
  });
}

function pathnameOf(url) {
  try {
    return new URL(url).pathname;
  } catch {
    return String(url);
  }
}

async function svc(method, pathAndQuery, body) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathAndQuery}`, {
    method,
    headers: {
      apikey: SERVICE_KEY,
      authorization: `Bearer ${SERVICE_KEY}`,
      'content-type': 'application/json',
      prefer: 'return=representation',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

// Remove every BBTEST row left behind by this or a previous run.
async function cleanBBTEST() {
  const projects = await svc('GET', 'projects?select=id&project_name=like.BBTEST-*');
  for (const project of projects.json ?? []) {
    await svc('DELETE', `project_kpi_outputs?project_id=eq.${project.id}`);
    await svc('DELETE', `project_inputs?project_id=eq.${project.id}`);
    await svc('DELETE', `audit_log?entity_id=eq.${project.id}`);
    await svc('DELETE', `projects?id=eq.${project.id}`);
  }
  const formulas = await svc('GET', 'kpi_formulas?select=id&kpi_code=like.BBTEST_*');
  for (const formula of formulas.json ?? []) {
    await svc('DELETE', `kpi_formulas?id=eq.${formula.id}`);
  }
}

// ---------------------------------------------------------------------------
// rows
// ---------------------------------------------------------------------------

let cookie = '';
let projectId = '';
let formulaId = '';
const randomUuid = '00000000-0000-4000-8000-000000000000';

async function run() {
  // ---- A: boot & public --------------------------------------------------
  {
    const a1 = await hit('GET', '/', { redirect: 'manual' });
    record('A1', 'Boot', 'GET / redirects to /dashboard',
      a1.status >= 300 && a1.status < 400 && (a1.location ?? '').includes('/dashboard'),
      `status=${a1.status} location=${a1.location}`);

    const a2 = await hit('GET', '/', { redirect: 'follow' });
    record('A2', 'Boot', 'unauthenticated / lands on /login',
      a2.status === 200 && pathnameOf(a2.url) === '/login',
      `status=${a2.status} url=${a2.url}`);

    const a3 = await hit('GET', '/login');
    const a3Csp = a3.headers.get('content-security-policy');
    record('A3', 'Boot', 'GET /login 200 with CSP header',
      a3.status === 200 && a3.text.includes('<html') && Boolean(a3Csp),
      `status=${a3.status} csp=${Boolean(a3Csp)}`);
  }

  // ---- B: auth API -------------------------------------------------------
  {
    const b1 = await hit('POST', '/api/auth/session', {
      body: { email: EMAIL, password: 'definitely-wrong-password' },
    });
    record('B1', 'Auth', 'wrong password -> 401',
      b1.status === 401 && b1.json?.error === 'Invalid email or password',
      `status=${b1.status} error=${b1.json?.error}`);

    const b2 = await hit('POST', '/api/auth/session', { body: 'not-json{' });
    record('B2', 'Auth', 'malformed JSON -> 400', b2.status === 400, `status=${b2.status}`);

    const b3 = await hit('POST', '/api/auth/session', { body: { email: EMAIL, password: PASSWORD } });
    cookie = sessionCookie(b3.setCookies);
    const sessionSc = b3.setCookies.find((sc) => sc.startsWith('__session='));
    const refreshSc = b3.setCookies.find((sc) => sc.startsWith('__refresh='));
    record('B3', 'Auth', 'valid login -> 200 + secure session cookies',
      b3.status === 200 && b3.json?.success === true && Boolean(sessionSc) && Boolean(refreshSc) &&
        /httponly/i.test(sessionSc ?? '') && /max-age=3600/i.test(sessionSc ?? ''),
      `status=${b3.status} session=${Boolean(sessionSc)} refresh=${Boolean(refreshSc)}`);

    const b4 = await hit('POST', '/api/auth/session?signup=1', {
      body: { email: `bbtest+${STAMP}@example.invalid`, password: 'Whatever123!' },
    });
    record('B4', 'Auth', 'public signup disabled -> 403',
      b4.status === 403 && String(b4.json?.error ?? '').includes('administrator'),
      `status=${b4.status} error=${b4.json?.error}`);

    const b5 = await hit('POST', '/api/auth/session', {
      body: { email: EMAIL, password: PASSWORD },
      origin: 'https://evil.example',
    });
    record('B5', 'Security', 'foreign Origin mutation -> 403',
      b5.status === 403 && b5.json?.error === 'Request origin rejected',
      `status=${b5.status} error=${b5.json?.error}`);

    const b6 = await hit('POST', '/api/auth/session', {
      body: { email: EMAIL, password: PASSWORD },
      origin: null,
    });
    record('B6', 'Security', 'missing Origin mutation (prod) -> 403',
      b6.status === 403 && b6.json?.error === 'Request origin rejected',
      `status=${b6.status} error=${b6.json?.error}`);
  }

  if (!cookie) throw new Error('login failed (B3) — aborting run');

  // ---- A4: public root with a valid session (needs the cookie from B3) ----
  {
    const a4 = await hit('GET', '/', { cookie, redirect: 'follow' });
    record('A4', 'Boot', 'authenticated / lands on /dashboard',
      a4.status === 200 && pathnameOf(a4.url) === '/dashboard',
      `status=${a4.status} url=${a4.url}`);
  }

  // ---- C: unauthenticated access ----------------------------------------
  {
    const unauth = [
      ['C1', '/api/projects'],
      ['C2', '/api/dashboard'],
      ['C3', '/api/kpi-formulas'],
      ['C4', '/api/users'],
      ['C5', '/api/audit-log'],
    ];
    for (const [id, path] of unauth) {
      const res = await hit('GET', path);
      record(id, 'Unauth', `GET ${path} without session -> 401`,
        res.status === 401 && res.json?.error === 'Unauthorized',
        `status=${res.status} error=${res.json?.error}`);
    }

    const c6 = await hit('GET', '/board1/create-project', { redirect: 'manual' });
    record('C6', 'Unauth', 'protected page redirects to /login',
      c6.status >= 300 && c6.status < 400 && (c6.location ?? '').includes('/login'),
      `status=${c6.status} location=${c6.location}`);
  }

  // ---- E: authenticated APIs ---------------------------------------------
  {
    const e1 = await hit('GET', '/api/users/me', { cookie });
    record('E1', 'API', 'users/me returns admin identity',
      e1.status === 200 && e1.json?.role === 'admin' && e1.json?.email === EMAIL,
      `status=${e1.status} role=${e1.json?.role}`);

    const e2 = await hit('GET', '/api/projects', { cookie });
    record('E2', 'API', 'GET /api/projects -> 200 array',
      e2.status === 200 && Array.isArray(e2.json),
      `status=${e2.status} len=${Array.isArray(e2.json) ? e2.json.length : 'n/a'}`);

    const e3 = await hit('GET', `/api/projects?submitted_by=${randomUuid}`, { cookie });
    record('E3', 'API', 'admin submitted_by bypass -> 200 array',
      e3.status === 200 && Array.isArray(e3.json),
      `status=${e3.status}`);

    const e4 = await hit('GET', '/api/projects?status_in=draft,approved', { cookie });
    const e4ok = e4.status === 200 && Array.isArray(e4.json) &&
      e4.json.every((p) => p.status === 'draft' || p.status === 'approved');
    record('E4', 'API', 'status_in filter honoured', e4ok,
      `status=${e4.status} bad=${e4ok ? 0 : 'yes'}`);

    const e5 = await hit('GET', '/api/projects?status_in=bogus', { cookie });
    record('E5', 'API', 'invalid status_in dropped gracefully -> 200 array',
      e5.status === 200 && Array.isArray(e5.json),
      `status=${e5.status}`);

    const e6 = await hit('GET', '/api/dashboard', { cookie });
    record('E6', 'API', 'dashboard payload is an object',
      e6.status === 200 && e6.json !== null && typeof e6.json === 'object' && !Array.isArray(e6.json) &&
        Object.keys(e6.json).length >= 1,
      `status=${e6.status} keys=${e6.json && typeof e6.json === 'object' ? Object.keys(e6.json).length : 'n/a'}`);

    const e7 = await hit('GET', '/api/kpi-formulas', { cookie });
    const e7codes = Array.isArray(e7.json) ? e7.json.map((f) => f.kpi_code) : [];
    record('E7', 'API', 'KPI catalog >=25 with HVAC_RS_SQFT + EPI',
      e7.status === 200 && e7codes.length >= 25 && e7codes.includes('HVAC_RS_SQFT') && e7codes.includes('EPI'),
      `status=${e7.status} len=${e7codes.length}`);

    const e8 = await hit('GET', '/api/validation-rules', { cookie });
    record('E8', 'API', 'validation rules >=7',
      e8.status === 200 && Array.isArray(e8.json) && e8.json.length >= 7,
      `status=${e8.status} len=${Array.isArray(e8.json) ? e8.json.length : 'n/a'}`);

    const e9 = await hit('GET', '/api/projects/by-status/draft', { cookie });
    record('E9', 'API', 'by-status/draft -> 200 array',
      e9.status === 200 && Array.isArray(e9.json),
      `status=${e9.status}`);

    const e10 = await hit('GET', '/api/rate-limit/status', { cookie });
    record('E10', 'API', 'rate-limit status exposes auth bucket (5/min)',
      e10.status === 200 && e10.text.includes('"maxRequests":5'),
      `status=${e10.status}`);

    const e11 = await hit('GET', '/api/audit-log', { cookie });
    record('E11', 'API', 'audit-log (admin) -> 200 array',
      e11.status === 200 && Array.isArray(e11.json),
      `status=${e11.status}`);
  }

  // ---- F1-F4b: project CRUD ----------------------------------------------
  {
    const f1 = await hit('POST', '/api/projects', {
      cookie,
      body: {
        project_name: PROJECT_NAME,
        typology: 'Office',
        project_stage: 'concept',
        location_city: 'Bengaluru',
        location_state: 'Karnataka',
        project_year: 2026,
        built_up_area: 1000,
        carpet_area: 800,
        saleable_area: 700,
        leasable_area: 650,
      },
    });
    projectId = f1.json?.id ?? '';
    record('F1', 'CRUD', 'create BBTEST project -> 201',
      f1.status === 201 && /^[0-9a-f-]{36}$/i.test(projectId) && f1.json?.status === 'draft',
      `status=${f1.status} status_field=${f1.json?.status}`);

    const f2 = await hit('POST', '/api/projects', { cookie, body: {} });
    record('F2', 'CRUD', 'create with empty payload -> 400', f2.status === 400, `status=${f2.status}`);

    const f3 = await hit('GET', `/api/projects/${projectId}`, { cookie });
    record('F3', 'CRUD', 'read back created project',
      f3.status === 200 && f3.json?.project_name === PROJECT_NAME,
      `status=${f3.status}`);

    const renamed = `${PROJECT_NAME}-v2`;
    const f4 = await hit('PATCH', `/api/projects/${projectId}`, {
      cookie,
      body: { project_name: renamed },
    });
    record('F4', 'CRUD', 'rename project -> 200',
      f4.status === 200 && f4.json?.project_name === renamed,
      `status=${f4.status}`);

    const f4b = await hit('PATCH', `/api/projects/${projectId}`, {
      cookie,
      body: { bogus_field: 1 },
    });
    record('F4b', 'CRUD', 'unknown field rejected (strict) -> 400', f4b.status === 400, `status=${f4b.status}`);
  }

  // ---- D: authenticated pages (needs projectId) ---------------------------
  {
    const pages = [
      ['D1', '/dashboard'],
      ['D2', '/board1/create-project'],
      ['D3', '/board2/repository'],
      ['D4', `/board2/repository/${projectId}`],
      ['D5', '/board3/kpi-engine'],
      ['D6', '/admin/kpi-library'],
      ['D7', '/admin/approvals'],
    ];
    for (const [id, path] of pages) {
      const res = await hit('GET', path, { cookie });
      record(id, 'Page', `GET ${path} -> 200 HTML`,
        res.status === 200 && res.text.includes('<html'),
        `status=${res.status}`);
    }

    const d1 = await hit('GET', '/dashboard', { cookie });
    const leaked = d1.text.includes(SERVICE_KEY);
    record('D8', 'Leak', 'service-role key absent from dashboard HTML', !leaked, `leaked=${leaked}`);
  }

  // ---- F5-F22: workflow, inputs, KPIs, validation -------------------------
  {
    const f5 = await hit('PATCH', `/api/projects/${projectId}/status`, {
      cookie,
      body: { status: 'submitted' },
    });
    record('F5', 'Workflow', 'submit before inputs -> 400 + validation_errors',
      f5.status === 400 && Array.isArray(f5.json?.validation_errors) && f5.json.validation_errors.length >= 4,
      `status=${f5.status} errors=${Array.isArray(f5.json?.validation_errors) ? f5.json.validation_errors.length : 'n/a'}`);

    const f6 = await hit('PATCH', `/api/projects/${projectId}/status`, {
      cookie,
      body: { status: 'approved' },
    });
    record('F6', 'Workflow', 'invalid transition draft->approved -> 400',
      f6.status === 400 && String(f6.json?.error ?? '').includes('Cannot transition'),
      `status=${f6.status} error=${f6.json?.error}`);

    const f7 = await hit('PUT', `/api/projects/${projectId}/inputs`, {
      cookie,
      body: { total_tr: -5 },
    });
    record('F7', 'Inputs', 'negative total_tr -> 400', f7.status === 400, `status=${f7.status}`);

    const requiredInputs = {
      total_tr: 100,
      tenant_power_kva: 500,
      transformer_capacity_kva: 1000,
      dg_capacity_kva: 400,
      total_mep_cost: 1500,
      hvac_cost: 400,
      electrical_cost: 350,
      annual_energy_kwh: 1_500_000,
      operating_hours: 3000,
      plant_room_area: 50,
      gross_area: 1000,
    };
    const f8 = await hit('PUT', `/api/projects/${projectId}/inputs`, {
      cookie,
      body: requiredInputs,
    });
    record('F8', 'Inputs', 'save required inputs -> 201', f8.status === 201, `status=${f8.status}`);

    const f9 = await hit('GET', `/api/projects/${projectId}/inputs`, { cookie });
    record('F9', 'Inputs', 'inputs round-trip',
      f9.status === 200 && f9.json?.total_tr === 100 && f9.json?.total_mep_cost === 1500,
      `status=${f9.status} total_tr=${f9.json?.total_tr}`);

    const f10 = await hit('PATCH', `/api/projects/${projectId}/status`, {
      cookie,
      body: { status: 'submitted' },
    });
    record('F10', 'Workflow', 'draft->submitted with required inputs -> 200',
      f10.status === 200 && f10.json?.success === true && f10.json?.previous_status === 'draft',
      `status=${f10.status} prev=${f10.json?.previous_status}`);

    const f11 = await hit('PATCH', `/api/projects/${projectId}/status`, {
      cookie,
      body: { status: 'under_review' },
    });
    record('F11', 'Workflow', 'submitted->under_review (admin) -> 200',
      f11.status === 200 && f11.json?.previous_status === 'submitted',
      `status=${f11.status}`);

    const f12 = await hit('PATCH', `/api/projects/${projectId}/status`, {
      cookie,
      body: { status: 'approved' },
    });
    record('F12', 'Workflow', 'under_review->approved (admin) -> 200',
      f12.status === 200 && f12.json?.previous_status === 'under_review',
      `status=${f12.status}`);

    const f13 = await hit('PATCH', `/api/projects/${projectId}/status`, {
      cookie,
      body: { status: 'submitted' },
    });
    record('F13', 'Workflow', 'invalid transition approved->submitted -> 400',
      f13.status === 400 && String(f13.json?.error ?? '').includes('Cannot transition'),
      `status=${f13.status}`);

    const f14 = await hit('POST', `/api/projects/${projectId}/kpis`, {
      cookie,
      body: { preview: true },
    });
    record('F14', 'KPI', 'KPI preview -> 200 array >=25 with formula metadata',
      f14.status === 200 && Array.isArray(f14.json) && f14.json.length >= 25 &&
        Boolean(f14.json[0]?.kpi_formula),
      `status=${f14.status} len=${Array.isArray(f14.json) ? f14.json.length : 'n/a'}`);

    const f15 = await hit('POST', `/api/projects/${projectId}/kpis`, { cookie, body: {} });
    record('F15', 'KPI', 'KPI store -> 201 array >=25',
      f15.status === 201 && Array.isArray(f15.json) && f15.json.length >= 25,
      `status=${f15.status} len=${Array.isArray(f15.json) ? f15.json.length : 'n/a'}`);

    const f16 = await hit('GET', `/api/projects/${projectId}/kpis`, { cookie });
    record('F16', 'KPI', 'stored KPIs readable -> 200 array >=25',
      f16.status === 200 && Array.isArray(f16.json) && f16.json.length >= 25,
      `status=${f16.status} len=${Array.isArray(f16.json) ? f16.json.length : 'n/a'}`);

    const f17 = await hit('DELETE', `/api/projects/${projectId}/kpis`, { cookie });
    record('F17', 'KPI', 'clear KPIs -> 200', f17.status === 200 && f17.json?.success === true,
      `status=${f17.status}`);

    const f18 = await hit('GET', `/api/projects/${projectId}/kpis`, { cookie });
    record('F18', 'KPI', 'KPIs empty after clear',
      f18.status === 200 && Array.isArray(f18.json) && f18.json.length === 0,
      `status=${f18.status} len=${Array.isArray(f18.json) ? f18.json.length : 'n/a'}`);

    const f19 = await hit('POST', `/api/projects/${projectId}/kpis`, { cookie, body: {} });
    record('F19', 'KPI', 'KPIs restored -> 201', f19.status === 201, `status=${f19.status}`);

    const f20 = await hit('GET', `/api/projects/${projectId}/bundle`, { cookie });
    record('F20', 'API', 'project bundle -> 200 JSON',
      f20.status === 200 && f20.json !== null && typeof f20.json === 'object',
      `status=${f20.status}`);

    const f21 = await hit('POST', '/api/validate', { cookie, body: { data: { total_tr: 100 } } });
    record('F21', 'Validation', 'validate with data -> 200 rule array',
      f21.status === 200 && Array.isArray(f21.json),
      `status=${f21.status} len=${Array.isArray(f21.json) ? f21.json.length : 'n/a'}`);

    const f22 = await hit('POST', '/api/validate', { cookie, body: {} });
    record('F22', 'Validation', 'validate without data -> 400', f22.status === 400, `status=${f22.status}`);
  }

  // ---- G: admin CRUD ------------------------------------------------------
  {
    const g1 = await hit('GET', '/api/users', { cookie });
    record('G1', 'Admin', 'list users includes test account',
      g1.status === 200 && Array.isArray(g1.json) && g1.json.some((u) => u.email === EMAIL),
      `status=${g1.status} len=${Array.isArray(g1.json) ? g1.json.length : 'n/a'}`);

    const g2 = await hit('POST', '/api/kpi-formulas', {
      cookie,
      body: {
        kpi_code: 'BBTEST_KPI',
        kpi_name: 'BBTEST KPI',
        category: 'Cost',
        numerator_expression: 'Test numerator',
        denominator_expression: 'Test denominator',
        unit: 'unit',
        description: 'black-box runner row',
      },
    });
    formulaId = g2.json?.id ?? '';
    record('G2', 'Admin', 'create BBTEST_KPI formula -> 201',
      g2.status === 201 && /^[0-9a-f-]{36}$/i.test(formulaId),
      `status=${g2.status}`);

    const g3 = await hit('PATCH', `/api/kpi-formulas/${formulaId}`, {
      cookie,
      body: { description: 'updated by black-box runner' },
    });
    record('G3', 'Admin', 'patch formula -> 200', g3.status === 200, `status=${g3.status}`);

    const g4 = await hit('DELETE', `/api/kpi-formulas/${formulaId}`, { cookie });
    record('G4', 'Admin', 'delete formula -> 200', g4.status === 200, `status=${g4.status}`);
    formulaId = '';
  }

  // ---- H1: account auth limiter (policy: 6 attempts / 15 min, block on 7th) ----
  {
    const statuses = [];
    let retryAfter = null;
    for (let i = 0; i < 7; i += 1) {
      const res = await hit('POST', '/api/auth/session', {
        body: { email: `bbtest.nobody.${STAMP}@example.invalid`, password: 'wrong-password' },
      });
      statuses.push(res.status);
      if (res.status === 429) {
        retryAfter = res.headers.get('retry-after');
        break;
      }
    }
    record('H1', 'RateLimit', 'account limiter: 401 x6 then 429 + Retry-After',
      statuses.slice(0, 6).every((s) => s === 401) && statuses[6] === 429 && retryAfter !== null,
      `statuses=${statuses.join(',')} retry-after=${retryAfter}`);
  }

  // ---- H2: write bucket hammer (must run while the window is open) --------
  {
    const statuses = [];
    let stop = -1;
    for (let i = 0; i < 40; i += 1) {
      const res = await hit('POST', '/api/validate', { cookie, body: { data: {} } });
      statuses.push(res.status);
      if (res.status === 429) {
        stop = i;
        break;
      }
      if (res.status !== 200) break;
    }
    record('H2', 'RateLimit', 'write bucket returns 429 within <=40 attempts',
      stop >= 0 && stop <= 39 && statuses.slice(0, stop).every((s) => s === 200),
      `stop_at=${stop} statuses=${statuses.slice(0, 8).join(',')}${statuses.length > 8 ? ',…' : ''}`);
  }

  // ---- I: security headers & leak checks ---------------------------------
  {
    const i1 = await hit('GET', '/login');
    const csp = i1.headers.get('content-security-policy') ?? '';
    record('I1', 'Security', 'login CSP includes script-src',
      i1.status === 200 && csp.includes('script-src'), `status=${i1.status}`);

    const i2 = await hit('GET', '/api/projects', { cookie });
    record('I2', 'Security', 'API responses are no-store',
      i2.status === 200 && (i2.headers.get('cache-control') ?? '').includes('no-store'),
      `status=${i2.status} cc=${i2.headers.get('cache-control')}`);

    const i3 = await hit('GET', '/login');
    const leaked = i3.text.includes(SERVICE_KEY);
    record('I3', 'Leak', 'service-role key absent from login HTML', !leaked, `leaked=${leaked}`);
  }

  // ---- K: cleanup verification (service role) -----------------------------
  {
    const k1 = await svc('GET', 'projects?select=id&project_name=like.BBTEST-*');
    record('K1', 'Cleanup', 'service role sees BBTEST project',
      k1.status === 200 && Array.isArray(k1.json) && k1.json.length >= 1,
      `status=${k1.status} len=${Array.isArray(k1.json) ? k1.json.length : 'n/a'}`);

    const k2statuses = [];
    k2statuses.push((await svc('DELETE', `project_kpi_outputs?project_id=eq.${projectId}`)).status);
    k2statuses.push((await svc('DELETE', `project_inputs?project_id=eq.${projectId}`)).status);
    k2statuses.push((await svc('DELETE', `audit_log?entity_id=eq.${projectId}`)).status);
    record('K2', 'Cleanup', 'delete inputs/outputs/audit -> 204',
      k2statuses.every((s) => s === 204 || s === 200), `statuses=${k2statuses.join(',')}`);

    const k3 = await svc('DELETE', `projects?id=eq.${projectId}`);
    record('K3', 'Cleanup', 'delete BBTEST project -> 204', k3.status === 204 || k3.status === 200,
      `status=${k3.status}`);

    const k4projects = await svc('GET', 'projects?select=id&project_name=like.BBTEST-*');
    const k4formulas = await svc('GET', 'kpi_formulas?select=id&kpi_code=like.BBTEST_*');
    record('K4', 'Cleanup', 'no BBTEST rows remain (projects + formulas)',
      Array.isArray(k4projects.json) && k4projects.json.length === 0 &&
        Array.isArray(k4formulas.json) && k4formulas.json.length === 0,
      `projects=${Array.isArray(k4projects.json) ? k4projects.json.length : 'n/a'} formulas=${Array.isArray(k4formulas.json) ? k4formulas.json.length : 'n/a'}`);

    const k5 = await hit('GET', `/api/projects/${projectId}`, { cookie });
    record('K5', 'Cleanup', 'deleted project -> 404 via API', k5.status === 404, `status=${k5.status}`);
  }

  // ---- L: logout ----------------------------------------------------------
  {
    const l1 = await hit('DELETE', '/api/auth/session', { cookie });
    record('L1', 'Logout', 'logout clears both cookies',
      l1.status === 200 && cookieCleared(l1.setCookies, '__session') && cookieCleared(l1.setCookies, '__refresh'),
      `status=${l1.status} cleared=${l1.setCookies.length}`);

    const l2 = await hit('GET', '/api/projects');
    record('L2', 'Logout', 'API after cookie clear -> 401',
      l2.status === 401, `status=${l2.status}`);

    const l3 = await hit('GET', '/dashboard', { redirect: 'manual' });
    record('L3', 'Logout', 'page after cookie clear -> /login',
      l3.status >= 300 && l3.status < 400 && (l3.location ?? '').includes('/login'),
      `status=${l3.status} location=${l3.location}`);
  }
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

function writeResults(crash = '') {
  const total = results.length;
  const passed = results.filter((r) => r.pass).length;
  const lines = [];
  lines.push('# Black-box test results (T-phase)');
  lines.push('');
  lines.push(`- Run: ${new Date().toISOString()}  ·  Target: ${BASE}  ·  Rows: ${total}`);
  lines.push(`- Score: **${passed}/${total}**${passed === total && !crash ? ' — 100/100' : ''}`);
  lines.push('- Runner: `scripts/blackbox.mjs` · matrix: `docs/BLACKBOX_MATRIX.md`');
  if (crash) lines.push(`- Crash: ${crash}`);
  lines.push('');
  lines.push('| ID | Area | Check | Result | Detail |');
  lines.push('|---|---|---|---|---|');
  for (const r of results) {
    lines.push(`| ${r.id} | ${r.area} | ${r.name.replace(/\|/g, '\\|')} | ${r.pass ? 'PASS' : '**FAIL**'} | ${r.detail.replace(/\|/g, '\\|')} |`);
  }
  lines.push('');
  mkdirSync(resolve(ROOT, 'docs'), { recursive: true });
  writeFileSync(resolve(ROOT, 'docs', 'BLACKBOX_RESULTS.md'), lines.join('\n') + '\n', 'utf8');
  return { total, passed };
}

let crash = '';
try {
  await cleanBBTEST(); // pre-clean leftovers from any earlier run
  await run();
} catch (error) {
  crash = error instanceof Error ? error.message : String(error);
  console.error(`RUN CRASHED: ${crash}`);
} finally {
  try {
    await cleanBBTEST(); // always remove BBTEST rows
  } catch (error) {
    console.error(`cleanup failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  const { total, passed } = writeResults(crash);
  const score = total === 0 ? 0 : Math.round((passed / total) * 100);
  console.log(`\nScore: ${passed}/${total} (${score}%)${crash ? ' — CRASHED' : ''}`);
  process.exit(!crash && passed === total ? 0 : 1);
}
