import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.js';

const update = readFileSync(join(ROOT, '.github', 'workflows', 'update.yml'), 'utf8');
const ci = readFileSync(join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');

test('every job has timeout-minutes: 10', () => {
  for (const [name, text] of [['update', update], ['ci', ci]]) {
    const jobs = (text.match(/^  [a-z][\w-]*:\n    runs-on:/gm) || []).length;
    const timeouts = (text.match(/^    timeout-minutes: 10$/gm) || []).length;
    assert.ok(jobs > 0, name);
    assert.equal(timeouts, jobs, name);
  }
});

test('manual dispatch has a boolean allow_rate_jump input wired to ALLOW_RATE_JUMP on the fetch step', () => {
  assert.match(update, /workflow_dispatch:\n    inputs:\n      allow_rate_jump:\n        description: [^\n]+\n        type: boolean\n        default: false/);
  const fetchStep = update.match(/- name: Fetch BCV rate[\s\S]*?run: node scripts\/fetch-bcv\.js/)[0];
  assert.match(fetchStep, /ALLOW_RATE_JUMP: \$\{\{ inputs\.allow_rate_jump && '1' \|\| '0' \}\}/);
});

test('a separate freshness step runs after the deploy and can fail the job', () => {
  const deploy = update.indexOf('uses: actions/deploy-pages');
  const check = update.indexOf('run: node scripts/check-freshness.js');
  assert.ok(deploy > 0 && check > deploy);
  assert.doesNotMatch(update.slice(deploy), /continue-on-error/);
});
