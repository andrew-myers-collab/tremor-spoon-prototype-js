'use strict';
// RBJ cookbook biquads (W3C Audio EQ Cookbook), direct form I.

function coeffs(f0, fs, q, high) {
  const w = (2 * Math.PI * f0) / fs;
  const c = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = high ? (1 + c) / 2 : (1 - c) / 2;
  const b1 = high ? -(1 + c) : 1 - c;
  // Normalized so that a0 = 1: [b0, b1, b2, a1, a2].
  return [b0 / a0, b1 / a0, b0 / a0, (-2 * c) / a0, (1 - alpha) / a0];
}

const highpass = (f0, fs, q) => coeffs(f0, fs, q, true);
const lowpass = (f0, fs, q) => coeffs(f0, fs, q, false);

// Magnitude and phase (rad) of one biquad at frequency f.
function response(co, f, fs) {
  const [b0, b1, b2, a1, a2] = co;
  const w = (2 * Math.PI * f) / fs;
  const c1 = Math.cos(w);
  const s1 = Math.sin(w);
  const c2 = Math.cos(2 * w);
  const s2 = Math.sin(2 * w);
  const nr = b0 + b1 * c1 + b2 * c2;
  const ni = -(b1 * s1 + b2 * s2);
  const dr = 1 + a1 * c1 + a2 * c2;
  const di = -(a1 * s1 + a2 * s2);
  const mag = Math.sqrt(nr * nr + ni * ni) / Math.sqrt(dr * dr + di * di);
  return [mag, Math.atan2(ni, nr) - Math.atan2(di, dr)];
}

// Magnitude and phase of biquads in series.
function chainResponse(sections, f, fs) {
  let mag = 1.0;
  let ph = 0.0;
  for (const co of sections) {
    const [m, p] = response(co, f, fs);
    mag *= m;
    ph += p;
  }
  return [mag, ph];
}

class Biquad {
  constructor(co) {
    this.co = co;
    this.x1 = this.x2 = this.y1 = this.y2 = 0.0;
  }

  step(x) {
    const [b0, b1, b2, a1, a2] = this.co;
    const y = b0 * x + b1 * this.x1 + b2 * this.x2 - a1 * this.y1 - a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

// High-pass at lo, then low-pass at hi.
const bandpassSections = (fs, lo, hi, q) => [highpass(lo, fs, q), lowpass(hi, fs, q)];

class Chain {
  constructor(sections) {
    this.stages = sections.map((co) => new Biquad(co));
  }

  step(x) {
    for (const st of this.stages) x = st.step(x);
    return x;
  }
}

module.exports = { highpass, lowpass, response, chainResponse, Biquad, Chain, bandpassSections };
