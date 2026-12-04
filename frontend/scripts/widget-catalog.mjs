#!/usr/bin/env node
/**
 * Syncs the mechanical half (label, category, createNew() defaults, events, order) of src/appbuilder/modules/catalog/
 * with the registry and drafts files for new widgets: cd frontend && node scripts/widget-catalog.mjs
 * Runs the catalog test in write mode because the widget modules only load inside vitest/jsdom.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vitest = path.join(frontend, 'node_modules', '.bin', process.platform === 'win32' ? 'vitest.cmd' : 'vitest');
const testFile = 'src/appbuilder/modules/__tests__/widgetCatalog.test.ts';

const env = { ...process.env, WIDGET_CATALOG_WRITE: '1' };
const run = spawnSync(vitest, ['run', testFile], { cwd: frontend, env, stdio: 'inherit' });
if (run.error) {
  console.error(`could not start vitest: ${run.error.message}`);
  process.exit(1);
}
if (run.status !== 0) process.exit(run.status ?? 1);
console.log('synced: src/appbuilder/modules/catalog/ - now fill in purpose, descriptions and examples, then run vitest');
