'use strict';
// Phase and gain compensation and the servo command.
const C = require('./config');

// D = servo dead time + half a hold period + one controller sample.
const totalDelay = (dead, servoHz, fs) => dead + 0.5 / servoHz + 1.0 / fs;

// Magnitude and phase of 1 / (1 + j 2 pi f tau) times e^(-j 2 pi f D).
function servoResponse(f, tau, delay) {
  const w = 2 * Math.PI * f;
  return [1.0 / Math.sqrt(1 + (w * tau) ** 2), -Math.atan(w * tau) - w * delay];
}

// Advance (rad) and gain for the band-pass response at fHat.
function compensation(fHat, bpMag, bpPh, cfg = C) {
  const d = totalDelay(cfg.SERVO_DEAD, cfg.SERVO_HZ, cfg.FS);
  const [sMag, sPh] = servoResponse(fHat, cfg.SERVO_TAU, d);
  return [-bpPh - sPh, Math.min(cfg.GAIN_CAP, 1.0 / (bpMag * sMag))];
}

// Servo command in degrees: the negative of the predicted tremor.
function command(W1, W2, p, advance, gain, limit, mode) {
  if (mode !== 'cancel') return 0.0;
  const a = Math.sqrt(W1 * W1 + W2 * W2);
  const cmd = -gain * a * Math.sin(p + Math.atan2(W2, W1) + advance);
  return Math.max(-limit, Math.min(limit, cmd));
}

// IMU sample in, servo command out.
class Canceller {
  constructor(cfg, att, bp, wflc, bpResponse) {
    this.cfg = cfg;
    this.att = att;
    this.bp = bp;
    this.wflc = wflc;
    this.bpResponse = bpResponse; // f -> [mag, phase]
    this.mode = 'cancel';
  }

  step(gyroDps, accDeg) {
    const est = this.att.update(gyroDps, accDeg);
    this.wflc.update(this.bp.step(est));
    const w = this.wflc;
    const [mag, ph] = this.bpResponse(w.fHat());
    const [adv, g] = compensation(w.fHat(), mag, ph, this.cfg);
    return command(w.W1, w.W2, w.p, adv, g, this.cfg.SERVO_RANGE, this.mode);
  }
}

module.exports = { totalDelay, servoResponse, compensation, command, Canceller };
