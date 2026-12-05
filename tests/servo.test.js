'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Servo } = require('../src/servo');

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const quantOk = (y) => Math.abs(y / 0.5 - Math.round(y / 0.5)) < 1e-9;

test('servo holds the command for 20 plant steps (50 Hz)', () => {
  const s = new Servo({ quant: 1e-9, dead: 0 });
  s.step(10);
  for (let k = 1; k < 20; k++) s.step(0); // new commands inside the hold are ignored
  assert.equal(s.held, 10);
  s.step(0);
  assert.equal(s.held, 0);
});

test('servo dead time is 5 steps', () => {
  const s = new Servo({ quant: 1e-9 });
  const ys = [];
  for (let k = 0; k < 8; k++) ys.push(s.step(5));
  assert.deepEqual(ys.slice(0, 5), [0, 0, 0, 0, 0]);
  assert.ok(ys[5] > 0);
});

test('servo lag reaches 63 percent after one tau', () => {
  const s = new Servo({ quant: 1e-9, dead: 0, rate: 1e9 });
  let y = 0;
  for (let k = 0; k < 20; k++) y = s.step(10);
  near(y, 10 * (1 - Math.exp(-1)), 0.05);
});

test('servo rate limit is 400 deg/s', () => {
  const s = new Servo({ quant: 1e-9, dead: 0 });
  let prev = 0;
  for (let k = 0; k < 40; k++) {
    const y = s.step(30);
    assert.ok(y - prev <= 0.4 + 1e-6);
    prev = y;
  }
  assert.ok(s.sat > 0);
});

test('servo range limit is 30 deg and counts as saturation', () => {
  const s = new Servo({ dead: 0, rate: 1e9 });
  for (let k = 0; k < 500; k++) s.step(80);
  assert.equal(s.output(), 30);
  assert.ok(s.sat > 0);
});

test('servo output is quantized to 0.5 deg', () => {
  const s = new Servo();
  for (let k = 0; k < 300; k++) assert.ok(quantOk(s.step(7.3)));
});
