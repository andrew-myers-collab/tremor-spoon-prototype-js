'use strict';
// Zero-phase filters and scenario metrics (simulation only).
const C = require('./config');
const { Chain, bandpassSections, lowpass } = require('./biquad');

const PAD = 200; // samples of odd reflection at each end before filtering

// Forward-backward run of biquads in series, with odd-reflection padding.
function filtfilt(sections, xs) {
  const n = Math.min(PAD, xs.length - 1);
  const last = xs[xs.length - 1];
  const head = [];
  for (let k = n; k > 0; k--) head.push(2 * xs[0] - xs[k]);
  const tail = [];
  for (let k = 1; k <= n; k++) tail.push(2 * last - xs[xs.length - 1 - k]);
  let ys = head.concat(xs, tail);
  for (let pass = 0; pass < 2; pass++) {
    const ch = new Chain(sections);
    ys = ys.reverse().map((x) => ch.step(x));
  }
  return ys.slice(n, n + xs.length);
}

function rms(xs) {
  if (xs.length === 0) return 0.0;
  let sum = 0;
  for (const x of xs) sum += x * x;
  return Math.sqrt(sum / xs.length);
}

const bpSections = (fs) => bandpassSections(fs, C.BP_LO, C.BP_HI, C.BP_Q);

// [tr_db, vol_err_deg, servo_rms_deg] over [t0, t1].
function compute(t, handle, spoon, servo, fs, t0 = 5.0, t1 = 20.0) {
  const idx = [];
  t.forEach((tk, k) => {
    if (t0 <= tk && tk <= t1) idx.push(k);
  });
  const pick = (xs) => idx.map((k) => xs[k]);
  const sec = bpSections(fs);
  const bh = filtfilt(sec, handle);
  const bs = filtfilt(sec, spoon);
  const num = rms(pick(bs));
  const den = rms(pick(bh));
  const tr = 20 * Math.log10(Math.max(num, 1e-12) / Math.max(den, 1e-12));
  const diff = spoon.map((s, k) => s - handle[k]);
  const lp = filtfilt([lowpass(1.0, fs, C.BP_Q)], diff);
  return [tr, rms(pick(lp)), rms(pick(servo))];
}

module.exports = { filtfilt, rms, bpSections, compute };
