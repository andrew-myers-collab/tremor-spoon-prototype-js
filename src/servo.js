'use strict';
// Hobby servo model (simulation only): hold, dead time, lag, rate, range, quantization.
const C = require('./config');
const { roundHalfEven } = require('./pyfmt');

class Servo {
  constructor({
    plantHz = C.PLANT_HZ,
    tau = C.SERVO_TAU,
    dead = C.SERVO_DEAD,
    rate = C.SERVO_RATE,
    rng = C.SERVO_RANGE,
    quant = C.SERVO_QUANT,
    hz = C.SERVO_HZ,
  } = {}) {
    this.dt = 1.0 / plantHz;
    this.holdSteps = roundHalfEven(plantHz / hz);
    this.k = 1 - Math.exp(-this.dt / tau); // exact first-order step
    this.maxStep = rate * this.dt;
    this.rng = rng;
    this.quant = quant;
    this.delay = new Array(roundHalfEven(dead * plantHz)).fill(0.0); // dead-time line
    this.i = 0;
    this.held = 0.0;
    this.y = 0.0;
    this.sat = 0;
  }

  // Advance one plant step with the current controller command; return the angle.
  step(cmd) {
    if (this.i % this.holdSteps === 0) this.held = cmd;
    this.i++;
    this.delay.push(this.held);
    const u = this.delay.length > 0 ? this.delay.shift() : this.held;
    let dy = (u - this.y) * this.k;
    let limited = Math.abs(dy) > this.maxStep;
    if (limited) dy = Math.sign(dy) * this.maxStep;
    let y = this.y + dy;
    if (Math.abs(y) >= this.rng) {
      y = Math.sign(y) * this.rng;
      limited = true;
    }
    this.y = y;
    if (limited) this.sat++;
    return this.output();
  }

  output() {
    return roundHalfEven(this.y / this.quant) * this.quant;
  }
}

module.exports = { Servo };
