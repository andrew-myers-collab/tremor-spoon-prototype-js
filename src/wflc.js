'use strict';
// Weighted-frequency Fourier linear combiner, one harmonic.
const TWO_PI = 2 * Math.PI;

class WFLC {
  constructor({ fs, mu0, mu1, fInit, fLo, fHi, pRef = 12.5, pAlpha = 0.005, pFloor = 0.05 }) {
    this.fs = fs;
    this.pRef = pRef;
    this.pAlpha = pAlpha;
    this.pFloor = pFloor;
    this.pw = 1.0;
    this.mu0 = mu0;
    this.mu1 = mu1;
    this.wLo = (TWO_PI * fLo) / fs;
    this.wHi = (TWO_PI * fHi) / fs;
    this.w0 = (TWO_PI * fInit) / fs;
    this.W1 = 0.0;
    this.W2 = 0.0;
    this.p = 0.0;
  }

  // Take one band-passed sample; return the estimate y_k.
  update(s) {
    // A weak signal gets a larger frequency step.
    this.pw = (1 - this.pAlpha) * this.pw + this.pAlpha * s * s;
    const mu0 = (this.mu0 * this.pRef) / Math.max(this.pw, this.pFloor);
    this.p = (this.p + this.w0) % TWO_PI;
    const sp = Math.sin(this.p);
    const cp = Math.cos(this.p);
    const y = this.W1 * sp + this.W2 * cp;
    const e = s - y;
    const w0 = this.w0 + 2 * mu0 * e * (this.W1 * cp - this.W2 * sp);
    this.w0 = Math.min(this.wHi, Math.max(this.wLo, w0));
    this.W1 += 2 * this.mu1 * e * sp;
    this.W2 += 2 * this.mu1 * e * cp;
    return y;
  }

  fHat() {
    return (this.w0 * this.fs) / TWO_PI;
  }
}

module.exports = { WFLC, TWO_PI };
