'use strict';

// Complementary filter: est_k = alpha (est_(k-1) + gyro_k / fs) + (1 - alpha) acc_k.
class Complementary {
  constructor(alpha, fs) {
    this.alpha = alpha;
    this.fs = fs;
    this.est = null;
  }

  update(gyroDps, accDeg) {
    if (this.est === null) {
      this.est = accDeg; // start from the accelerometer angle
      return this.est;
    }
    const a = this.alpha;
    this.est = a * (this.est + gyroDps / this.fs) + (1 - a) * accDeg;
    return this.est;
  }
}

module.exports = { Complementary };
