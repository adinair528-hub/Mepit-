#!/usr/bin/env node
/**
 * Fire a manual CI run.
 *
 * Why this exists: on this fork, GitHub does not create workflow runs for
 * `push` events (verified: repeated pushes produced zero `push` runs, while
 * `workflow_dispatch` runs succeed). This script fills that gap so a push can
 * still be validated immediately.
 *
 * Usage:  npm run ci:dispatch
 *
 * Reads the GitHub token from the local git credential store. The token is
 * never printed or written to disk.
 */
import { execSync } from 'node:child_process';

function sh(cmd, opts = {}) {
  return execSync(cmd, {
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    ...opts,
  }).trim();
}

/** Derive owner/repo from `origin` so this keeps working if the remote moves. */
function originSlug() {
  const url = sh('git remote get-url origin');
  const m = url.match(/github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?$/);
  if (!m) throw new Error(`origin is not a GitHub URL: ${url}`);
  return m[1];
}

function githubToken() {
  // GIT_TERMINAL_PROMPT=0 makes this fail fast instead of hanging on a prompt.
  const out = sh('git credential fill', {
    input: 'protocol=https\nhost=github.com\n\n',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  const m = out.match(/^password=(.*)$/m);
  if (!m || !m[1]) throw new Error('No stored GitHub credential found for github.com');
  return m[1];
}

async function api(method, path, token, body) {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'ci-dispatch',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${method} ${path} -> HTTP ${res.status} ${text.slice(0, 200)}`);
  }
  return res.status === 204 ? null : res.json();
}

const slug = originSlug();
const token = githubToken();
const ref = sh('git rev-parse --abbrev-ref HEAD');

const { workflows } = await api('GET', `/repos/${slug}/actions/workflows`, token);
const ci = workflows.find((w) => w.path.endsWith('/ci.yml'));
if (!ci) throw new Error(`No ci.yml workflow found in ${slug}`);

await api('POST', `/repos/${slug}/actions/workflows/${ci.id}/dispatches`, token, { ref });

console.log(`CI dispatched on ${slug}@${ref} (workflow "${ci.name}")`);
console.log(`Track it: https://github.com/${slug}/actions/workflows/${ci.id}`);
