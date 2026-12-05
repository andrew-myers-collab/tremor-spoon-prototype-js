'use strict';
// Closed simulation loop: handle -> IMU -> canceller -> servo -> spoon.
const C = require('./config');
const { Complementary } = require('./attitude');
const { Chain, chainResponse } = require('./biquad');
const { bpSections, compute } = require('./metrics');
const { Handle, IMU } = require('./plant');
const { Canceller } = require('./predict');
const { DURATION } = require('./scenarios');
const { Servo } = require('./servo');
const { WFLC } = require('./wflc');
const fmt = require('./pyfmt');

function makeCanceller(cfg = C) {
  const sec = bpSections(cfg.FS);
  const wflc = new WFLC({
    fs: cfg.FS,
    mu0: cfg.MU0,
    mu1: cfg.MU1,
    fInit: cfg.F_INIT,
    fLo: cfg.BP_LO,
    fHi: cfg.BP_HI,
    pRef: cfg.P_REF,
    pAlpha: cfg.P_ALPHA,
    pFloor: cfg.P_FLOOR,
  });
  return new Canceller(cfg, new Complementary(cfg.ALPHA, cfg.FS), new Chain(sec), wflc, (f) =>
    chainResponse(sec, f, cfg.FS),
  );
}

// true / false, or null when the limits do not apply (other mode).
function passes(scn, r, mode) {
  if (mode !== scn.mode) return null;
  let ok = true;
  if (scn.limit_db !== null) ok = ok && r.tr_db <= scn.limit_db;
  if (scn.tr_abs_db !== null) ok = ok && Math.abs(r.tr_db) <= scn.tr_abs_db;
  if (scn.vol_limit_deg !== null) ok = ok && r.vol_err_deg <= scn.vol_limit_deg;
  if (scn.servo_rms_limit !== null) ok = ok && r.servo_rms_deg <= scn.servo_rms_limit;
  if (scn.need_sat) ok = ok && r.sat_count > 0;
  return ok;
}

// Run one scenario. Return a result with metrics and 200 Hz traces.
function run(scn, mode = null, seed = null) {
  mode = mode || scn.mode;
  seed = seed === null ? scn.seed : seed;
  const handle = new Handle(scn, C.PLANT_HZ);
  const imu = new IMU(scn.gyro_bias_dps, seed);
  const canc = makeCanceller();
  canc.mode = mode;
  const servo = new Servo();
  const ratio = C.PLANT_HZ / C.FS;
  let cmd = 0.0;
  const tr = { t_s: [], handle_deg: [], spoon_deg: [], servo_cmd_deg: [], f_hat_hz: [], servo: [] };
  const steps = Math.trunc(DURATION * C.PLANT_HZ) + 1;
  for (let i = 0; i < steps; i++) {
    const th = handle.step(i);
    const out = servo.step(cmd); // servo sees the command from the last tick
    if (i % ratio === 0) {
      cmd = canc.step(...imu.read(th, handle.rate()));
      tr.t_s.push(handle.t);
      tr.handle_deg.push(th);
      tr.spoon_deg.push(th + out);
      tr.servo_cmd_deg.push(cmd);
      tr.f_hat_hz.push(canc.wflc.fHat());
      tr.servo.push(out);
    }
  }
  const [trDb, volErr, servoRms] = compute(tr.t_s, tr.handle_deg, tr.spoon_deg, tr.servo, C.FS);
  const res = {
    name: scn.name,
    mode,
    tr_db: fmt.round(trDb, 2),
    vol_err_deg: fmt.round(volErr, 3),
    f_hat_hz: fmt.round(canc.wflc.fHat(), 2),
    sat_count: servo.sat,
    limit: scn.limit_db,
    servo_rms_deg: servoRms,
  };
  res.pass = passes(scn, res, mode);
  res.trace = tr;
  return res;
}

module.exports = { makeCanceller, run, passes };
