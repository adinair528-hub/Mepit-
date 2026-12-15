#!/usr/bin/env node
/**
 * Deploy the current working tree to Vercel production.
 *
 * Requires the Vercel CLI to be logged in (`vercel login`) and the repo to be
 * linked to the `mepit` project (`.vercel/project.json`), which points at
 * https://mepit.vercel.app.
 *
 * Usage:  npm run deploy:prod
 */
import { spawnSync } from 'node:child_process';

const isWindows = process.platform === 'win32';
const result = spawnSync('vercel', ['deploy', '--prod', '--yes'], {
  stdio: 'inherit',
  shell: isWindows,
});

if (result.error) {
  console.error(`Failed to run Vercel CLI: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
