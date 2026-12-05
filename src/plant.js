'use strict';
// Synthetic handle motion and IMU model (simulation only).
const { interp } = require('./scenarios');
const { PyRandom } = require('./mt');

// Handle angle = voluntary sine + tremor sine with interpolated frequency and amplitude.
class Handle {
  constructor(scn, plantHz) {
    this.knots = scn.tremor;
    [this.vf, this.va] = scn.voluntary;
    this.dt = 1.0 / plantHz;
    this.phase = 0.0;
    this.j = 0;
    this.t = 0.0;
    this.last = 0.0;
    this.theta = 0.0;
  }

  // theta_h at step i (t = i dt). Integrates the tremor phase.
  step(i) {
    this.t = i * this.dt;
    // Move the knot cursor forward, then interpolate inside one segment.
    while (this.j + 2 < this.knots.length && this.t > this.knots[this.j + 1][0]) this.j++;
    const [f, a] = interp(this.knots.slice(this.j, this.j + 2), this.t);
    if (i) this.phase += 2 * Math.PI * f * this.dt;
    this.last = this.theta;
    this.theta = this.va * Math.sin(2 * Math.PI * this.vf * this.t) + a * Math.sin(this.phase);
    return this.theta;
  }

  // d(theta_h)/dt as a backward difference over one plant step.
  rate() {
    return (this.theta - this.last) / this.dt;
  }
}

// gyro = rate + bias + N(0, 0.05); accel angle = theta + N(0, 0.5).
class IMU {
  constructor(bias, seed, gyroSd = 0.05, accSd = 0.5) {
    this.rnd = new PyRandom(seed);
    this.bias = bias;
    this.gyroSd = gyroSd;
    this.accSd = accSd;
  }

  read(theta, rate) {
    const g = rate + this.bias + this.rnd.gauss(0, this.gyroSd);
    return [g, theta + this.rnd.gauss(0, this.accSd)];
  }
}

module.exports = { Handle, IMU };
