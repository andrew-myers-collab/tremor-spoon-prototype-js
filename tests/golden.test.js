'use strict';
// Each golden case was made by running the original on its synthetic scenarios.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runCli } = require('./helpers');

const GOLDEN = path.join(__dirname, '..', 'golden');
const read = (name) => fs.readFileSync(path.join(GOLDEN, name), 'utf8').replace(/\r\n/g, '\n');
const cases = JSON.parse(read('cases.json'));

for (const c of cases) {
  test(`golden ${c.name}`, () => {
    let args = c.args;
    let csvPath = null;
    if (c.csv) {
      csvPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tremor-')), 'out.csv');
      args = args.map((a) => (a === '@CSV@' ? csvPath : a));
    }
    const r = runCli(args);
    assert.equal(r.code, c.exit);
    if (c.stdout) assert.equal(r.out, read(c.stdout));
    if (c.stderr !== undefined) assert.equal(r.err, c.stderr);
    if (csvPath) {
      const got = fs.readFileSync(csvPath, 'utf8').replace(/\r\n/g, '\n');
      assert.equal(got, read(c.csv));
      fs.rmSync(path.dirname(csvPath), { recursive: true });
    }
  });
}

test('golden set has at least 3 run cases and 1 error case', () => {
  assert.ok(cases.filter((c) => c.exit === 0).length >= 3);
  assert.ok(cases.some((c) => c.exit === 2));
});

test('golden demo output has 10 PASS lines in scenario order', () => {
  const names = read('demo.out').split('\n').slice(0, 10).map((l) => l.split(' ')[0]);
  assert.deepEqual(names, [
    'tremor_4hz', 'tremor_6hz', 'tremor_9hz', 'tremor_12hz', 'freq_drift',
    'amp_mod', 'gyro_bias', 'voluntary_only', 'large_tremor', 'off_mode',
  ]);
});
