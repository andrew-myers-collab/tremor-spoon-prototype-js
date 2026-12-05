'use strict';
// Synthetic test scenarios. All motion is made up.
const DURATION = 20.0;
const VOL = [0.3, 15.0];
const BIAS = 0.5;

const steady = (freq, amp) => [
  [0.0, freq, amp],
  [DURATION, freq, amp],
];

function scn(name, tremor, opts = {}) {
  return {
    name,
    tremor,
    voluntary: VOL,
    gyro_bias_dps: BIAS,
    seed: 1,
    limit_db: null,
    vol_limit_deg: null,
    mode: 'cancel',
    servo_rms_limit: null,
    need_sat: false,
    tr_abs_db: null,
    ...opts,
  };
}

// amp_mod: 6 Hz, amplitude 5 + 3 sin(2 pi 0.2 t), as knots every 0.1 s.
const AMP_MOD = Array.from({ length: 201 }, (_, k) => [
  k * 0.1,
  6.0,
  5 + 3 * Math.sin(2 * Math.PI * 0.2 * k * 0.1),
]);

const SCENARIOS = [
  scn('tremor_4hz', steady(4, 5), { limit_db: -6.0, vol_limit_deg: 1.0, seed: 11 }),
  scn('tremor_6hz', steady(6, 5), { limit_db: -6.0, vol_limit_deg: 1.0, seed: 12 }),
  scn('tremor_9hz', steady(9, 3), { limit_db: -6.0, seed: 13 }),
  scn('tremor_12hz', steady(12, 2), { limit_db: -3.0, seed: 14 }),
  scn(
    'freq_drift',
    [
      [0.0, 5, 4],
      [DURATION, 8, 4],
    ],
    { limit_db: -4.0, seed: 15 },
  ),
  scn('amp_mod', AMP_MOD, { limit_db: -6.0, seed: 16 }),
  scn('gyro_bias', steady(6, 5), { limit_db: -6.0, gyro_bias_dps: 5.0, seed: 17 }),
  scn('voluntary_only', [], { vol_limit_deg: 1.0, voluntary: [0.5, 20.0], seed: 18, servo_rms_limit: 1.0 }),
  scn('large_tremor', steady(6, 25), { limit_db: 0.0, seed: 19, need_sat: true }),
  scn('off_mode', steady(6, 5), { seed: 20, mode: 'off', tr_abs_db: 0.2 }),
];

const BY_NAME = new Map(SCENARIOS.map((s) => [s.name, s]));

const sweepScenario = (freq, amp) => scn(`sweep_${freq}hz`, steady(freq, amp), { seed: 100 + freq });

// Frequency and amplitude at time t from linearly interpolated knots.
function interp(knots, t) {
  if (knots.length === 0) return [0.0, 0.0];
  if (t <= knots[0][0]) return [knots[0][1], knots[0][2]];
  for (let k = 0; k + 1 < knots.length; k++) {
    const [t0, f0, a0] = knots[k];
    const [t1, f1, a1] = knots[k + 1];
    if (t <= t1) {
      const r = (t - t0) / (t1 - t0);
      return [f0 + r * (f1 - f0), a0 + r * (a1 - a0)];
    }
  }
  const last = knots[knots.length - 1];
  return [last[1], last[2]];
}

function limitText(s, fmt) {
  const parts = [];
  if (s.limit_db !== null) parts.push(`${fmt.fixed(s.limit_db, 1)} dB`);
  if (s.tr_abs_db !== null) parts.push(`|TR| <= ${fmt.fixed(s.tr_abs_db, 1)} dB`);
  if (s.vol_limit_deg !== null) parts.push(`vol_err ${fmt.fixed(s.vol_limit_deg, 1)} deg`);
  if (s.servo_rms_limit !== null) parts.push(`servo RMS ${fmt.fixed(s.servo_rms_limit, 1)} deg`);
  if (s.need_sat) parts.push('sat > 0');
  return parts.join(', ');
}

module.exports = { DURATION, SCENARIOS, BY_NAME, sweepScenario, interp, limitText };
