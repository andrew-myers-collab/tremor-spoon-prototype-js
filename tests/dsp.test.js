'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/config');
const bq = require('../src/biquad');
const { Complementary } = require('../src/attitude');
const { WFLC, TWO_PI } = require('../src/wflc');
const P = require('../src/predict');
const { PyRandom } = require('../src/mt');
const fmt = require('../src/pyfmt');
const { interp } = require('../src/scenarios');

const near = (a, b, tol = 1e-12) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const nearAll = (a, b, tol = 1e-12) => a.forEach((x, i) => near(x, b[i], tol));

test('highpass coefficients match the original', () => {
  nearAll(bq.highpass(3.0, 200, 0.7071), [0.9355261472147435, -1.871052294429487, 0.9355261472147435, -1.8668911626483358, 0.8752134262106382]);
});

test('lowpass coefficients match the original', () => {
  nearAll(bq.lowpass(12.0, 200, 0.7071), [0.027859710934028847, 0.05571942186805769, 0.027859710934028847, -1.4754775210413549, 0.5869163647774703]);
});

test('band-pass response at 6 Hz', () => {
  const sec = bq.bandpassSections(200, 3.0, 12.0, 0.7071);
  const [m, p] = bq.chainResponse(sec, 6.0, 200);
  near(m, 0.9423915680860899);
  near(p, 0.0055781158676626585);
});

test('response agrees with a sine measurement', () => {
  const ch = new bq.Chain(bq.bandpassSections(200, 3.0, 12.0, 0.7071));
  let peak = 0;
  for (let k = 0; k < 2000; k++) {
    const y = ch.step(Math.sin((2 * Math.PI * 6 * k) / 200));
    if (k > 1000) peak = Math.max(peak, Math.abs(y));
  }
  near(peak, 0.9424, 0.01);
});

test('direct form I impulse response starts at b0, then b1 - a1 b0', () => {
  const co = bq.lowpass(12.0, 200, 0.7071);
  const f = new bq.Biquad(co);
  near(f.step(1), co[0]);
  near(f.step(0), co[1] - co[3] * co[0]);
});

test('complementary filter settles on a constant angle', () => {
  const c = new Complementary(C.ALPHA, C.FS);
  let est = 0;
  for (let k = 0; k < 2000; k++) est = c.update(0, 10);
  near(est, 10, 1e-9);
});

test('complementary filter: gyro bias gives a bounded error', () => {
  const c = new Complementary(C.ALPHA, C.FS);
  let est = 0;
  for (let k = 0; k < 4000; k++) est = c.update(0.5, 0);
  // steady error = alpha * bias / fs / (1 - alpha)
  near(est, (0.98 * 0.5) / 200 / 0.02, 1e-6);
});

test('WFLC with zero input stays at zero weights', () => {
  const w = new WFLC({ fs: 200, mu0: C.MU0, mu1: C.MU1, fInit: 8, fLo: 3, fHi: 12 });
  for (let k = 0; k < 100; k++) near(w.update(0), 0);
  assert.equal(w.W1, 0);
  assert.equal(w.W2, 0);
});

test('WFLC converges to a 6 Hz sine', () => {
  const w = new WFLC({ fs: 200, mu0: C.MU0, mu1: C.MU1, fInit: 8, fLo: 3, fHi: 12 });
  for (let k = 0; k < 4000; k++) w.update(5 * Math.sin((2 * Math.PI * 6 * k) / 200));
  near(w.fHat(), 6.0, 0.05);
});

test('WFLC frequency stays inside the 3 to 12 Hz clamp', () => {
  const w = new WFLC({ fs: 200, mu0: 1e-3, mu1: C.MU1, fInit: 8, fLo: 3, fHi: 12 });
  for (let k = 0; k < 3000; k++) {
    w.update(20 * Math.sin((2 * Math.PI * 2 * k) / 200));
    assert.ok(w.fHat() >= 3 - 1e-9 && w.fHat() <= 12 + 1e-9);
  }
});

test('WFLC phase stays in [0, 2 pi)', () => {
  const w = new WFLC({ fs: 200, mu0: C.MU0, mu1: C.MU1, fInit: 12, fLo: 3, fHi: 12 });
  for (let k = 0; k < 500; k++) {
    w.update(Math.sin(k));
    assert.ok(w.p >= 0 && w.p < TWO_PI);
  }
});

test('WFLC power estimate and floor', () => {
  const w = new WFLC({ fs: 200, mu0: C.MU0, mu1: C.MU1, fInit: 8, fLo: 3, fHi: 12 });
  w.update(2);
  near(w.pw, 0.995 * 1 + 0.005 * 4);
  for (let k = 0; k < 5000; k++) w.update(0);
  assert.ok(w.pw < C.P_FLOOR); // the step uses max(pw, P_FLOOR)
});

test('delay formula D = dead + half hold + one sample', () => {
  near(P.totalDelay(0.005, 50, 200), 0.02);
});

test('compensation matches the original at 6 Hz', () => {
  const [adv, g] = P.compensation(6.0, 1.0, 0.0);
  near(adv, 1.4000271094115488);
  near(g, 1.2523933940670349);
});

test('advance is the sum of both phase parts', () => {
  const [, sPh] = P.servoResponse(6.0, C.SERVO_TAU, 0.02);
  const [adv] = P.compensation(6.0, 1.0, 0.3);
  near(adv, -0.3 - sPh);
});

test('gain is capped at GAIN_CAP', () => {
  const [, g] = P.compensation(6.0, 0.01, 0.0);
  assert.equal(g, C.GAIN_CAP);
});

test('command is zero in mode off and clipped to the limit', () => {
  assert.equal(P.command(5, 5, 1, 0, 1, 30, 'off'), 0);
  const big = Math.max(...Array.from({ length: 64 }, (_, k) => P.command(500, 0, k / 10, 0, 2, 30, 'cancel')));
  assert.equal(big, 30);
});

test('interp: ends, middle, empty', () => {
  assert.deepEqual(interp([[0, 5, 4], [20, 8, 4]], 10), [6.5, 4]);
  assert.deepEqual(interp([[0, 5, 4], [20, 8, 4]], 99), [8, 4]);
  assert.deepEqual(interp([], 1), [0, 0]);
});

test('random matches Python for several seeds', () => {
  assert.equal(new PyRandom(1).random(), 0.13436424411240122);
  assert.equal(new PyRandom(0).random(), 0.8444218515250481);
  assert.equal(new PyRandom(-3).random(), 0.23796462709189137);
  assert.equal(new PyRandom(2 ** 40 + 5).random(), 0.5043802970418443);
});

test('gauss matches Python, including the cached second value', () => {
  const r = new PyRandom(11);
  assert.deepEqual([r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1)], [-1.224072675713965, 0.3775881983015979, 0.9949996276709397]);
});

test('Python-style formatting: half to even, minus zero, %g', () => {
  assert.equal(fmt.fixed(0.125, 2), '0.12');
  assert.equal(fmt.fixed(0.375, 2), '0.38');
  assert.equal(fmt.fixed(-0.0004, 1), '-0.0');
  assert.equal(fmt.fixed(2.675, 2), '2.67');
  assert.equal(fmt.round(-0.001, 2), -0);
  assert.equal(fmt.general(2.5), '2.5');
  assert.equal(fmt.general(5), '5');
  assert.equal(fmt.general(1e6), '1e+06');
  assert.equal(fmt.floatJson(-6), '-6.0');
  assert.equal(fmt.floatJson(0.05), '0.05');
  assert.equal(fmt.roundHalfEven(2.5), 2);
  assert.equal(fmt.roundHalfEven(3.5), 4);
});
