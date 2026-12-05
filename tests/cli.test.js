'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { runCli } = require('./helpers');
const sim = require('../src/sim');
const { BY_NAME, SCENARIOS } = require('../src/scenarios');

const BIN = path.join(__dirname, '..', 'bin', 'cli.js');

test('rule: every scenario meets its limit', () => {
  for (const s of SCENARIOS) assert.equal(sim.run(s).pass, true, s.name);
});

test('rule: pass is null when the mode is not the scenario mode', () => {
  assert.equal(sim.run(BY_NAME.get('tremor_6hz'), 'off').pass, null);
});

test('rule: a limit that is not met gives pass false', () => {
  const s = { ...BY_NAME.get('tremor_6hz'), limit_db: -60.0 };
  assert.equal(sim.run(s).pass, false);
});

test('rule: large_tremor saturates the servo', () => {
  assert.ok(sim.run(BY_NAME.get('large_tremor')).sat_count > 0);
});

test('rule: mode off gives TR of 0 dB', () => {
  assert.equal(Math.abs(sim.run(BY_NAME.get('tremor_6hz'), 'off').tr_db), 0);
});

test('same seed gives the same result; another seed changes the traces', () => {
  const a = sim.run(BY_NAME.get('tremor_9hz'));
  const b = sim.run(BY_NAME.get('tremor_9hz'));
  const c = sim.run(BY_NAME.get('tremor_9hz'), null, 99);
  assert.deepEqual(a.trace.spoon_deg, b.trace.spoon_deg);
  assert.notDeepEqual(a.trace.spoon_deg, c.trace.spoon_deg);
});

test('trace has 4001 samples at 200 Hz', () => {
  const r = sim.run(BY_NAME.get('off_mode'));
  assert.equal(r.trace.t_s.length, 4001);
  assert.equal(r.trace.t_s[1], 0.005);
});

test('exit 2: unknown scenario', () => {
  const r = runCli(['simulate', 'nope']);
  assert.equal(r.code, 2);
  assert.match(r.err, /unknown scenario: nope/);
});

test('exit 2: no scenario and no --all', () => {
  assert.equal(runCli(['simulate']).code, 2);
});

test('exit 2: both a name and --all', () => {
  assert.equal(runCli(['simulate', 'tremor_6hz', '--all']).code, 2);
});

test('exit 2: --csv with --all', () => {
  assert.equal(runCli(['simulate', '--all', '--csv', 'x.csv']).code, 2);
});

test('exit 2: bad option values', () => {
  assert.equal(runCli(['simulate', 'tremor_6hz', '--mode', 'fast']).code, 2);
  assert.equal(runCli(['simulate', 'tremor_6hz', '--format', 'xml']).code, 2);
  assert.equal(runCli(['simulate', 'tremor_6hz', '--seed', 'abc']).code, 2);
  assert.equal(runCli(['simulate', 'tremor_6hz', '--seed']).code, 2);
  assert.equal(runCli(['sweep', '--amp', 'big']).code, 2);
});

test('exit 2: unknown option, unknown command, no command', () => {
  assert.equal(runCli(['simulate', 'tremor_6hz', '--bogus']).code, 2);
  assert.equal(runCli(['frobnicate']).code, 2);
  assert.equal(runCli([]).code, 2);
  assert.equal(runCli(['demo', 'extra']).code, 2);
});

test('json report has the keys of the original in order', () => {
  const r = runCli(['simulate', 'off_mode', '--format', 'json']);
  assert.equal(r.code, 0);
  const keys = Object.keys(JSON.parse(r.out).scenarios[0]);
  assert.deepEqual(keys, ['name', 'mode', 'tr_db', 'vol_err_deg', 'f_hat_hz', 'sat_count', 'limit', 'pass']);
});

test('demo: bin/cli.js demo exits 0 and prints the summary', () => {
  const r = spawnSync(process.execPath, [BIN, 'demo'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /10 scenario\(s\): 10 PASS, 0 FAIL/);
  assert.match(r.stdout, /Simulation only\. A real spoon, servo, and hand will differ\./);
});

test('process exit code is 2 for a usage error', () => {
  const r = spawnSync(process.execPath, [BIN, 'simulate', 'nope'], { encoding: 'utf8' });
  assert.equal(r.status, 2);
});
