> **WARNING:** This is a hobby prototype, not a medical device. Moving parts can pinch fingers and can
push a spoon against teeth or lips. Bench-test it on a fixture, not in a mouth. Do not use it for eating,
and never for a person who has trouble swallowing. Ask a clinician about tremor and eating aids.

# tremor-spoon-prototype-js

[![ci](https://github.com/andrew-myers-collab/tremor-spoon-prototype-js/actions/workflows/ci.yml/badge.svg)](https://github.com/andrew-myers-collab/tremor-spoon-prototype-js/actions/workflows/ci.yml)

JavaScript (Node 22) port of `tremor-spoon-prototype`. No npm dependency.

## Problem

Hand tremor makes it hard to keep food on a spoon. Active stabilizing spoons exist, but they cost a lot
and their control code is closed. `tremorsim` is an open prototype of the control loop: attitude
estimate, tremor band filter, adaptive tremor model, and a latency-compensated servo command. The loop
is proven in simulation only. It makes no health claim of any kind. This port runs the same simulation
in JavaScript and gives the same numbers as the original on the same synthetic scenarios, so that a
reader can compare the two implementations.

## Quick start

Node 22 or later, no install step.

```
node bin/cli.js demo                              # every scenario against its limit
node bin/cli.js simulate tremor_6hz               # one scenario
node bin/cli.js simulate --all --format json
node bin/cli.js simulate tremor_6hz --csv out.csv # t_s,handle_deg,spoon_deg,servo_cmd_deg,f_hat_hz at 200 Hz
node bin/cli.js sweep --amp 5                     # TR at 3, 4, ..., 12 Hz
node bin/cli.js scenarios                         # names, content, limits
node --test                                       # tests
```

`npm run demo` and `npm test` do the same as the demo and test lines.

Exit codes: `simulate` and `sweep` give 0 when they ran and 2 for an unknown scenario or a usage error.
`demo` gives 0 when all scenarios meet their limits and 1 when any scenario fails.

## Sample output

Real output of `node bin/cli.js demo` (exit code 0):

```
tremor_4hz  mode=cancel  TR=-21.5 dB  vol_err=0.04 deg  f_hat=4.00 Hz  sat=0  PASS (limit -6.0 dB, vol_err 1.0 deg)
tremor_6hz  mode=cancel  TR=-18.9 dB  vol_err=0.05 deg  f_hat=6.00 Hz  sat=0  PASS (limit -6.0 dB, vol_err 1.0 deg)
tremor_9hz  mode=cancel  TR=-15.2 dB  vol_err=0.04 deg  f_hat=9.00 Hz  sat=0  PASS (limit -6.0 dB)
tremor_12hz  mode=cancel  TR=-4.1 dB  vol_err=0.04 deg  f_hat=12.00 Hz  sat=0  PASS (limit -3.0 dB)
freq_drift  mode=cancel  TR=-21.3 dB  vol_err=0.05 deg  f_hat=7.98 Hz  sat=0  PASS (limit -4.0 dB)
amp_mod  mode=cancel  TR=-11.6 dB  vol_err=0.04 deg  f_hat=5.99 Hz  sat=54  PASS (limit -6.0 dB)
gyro_bias  mode=cancel  TR=-18.9 dB  vol_err=0.05 deg  f_hat=6.00 Hz  sat=0  PASS (limit -6.0 dB)
voluntary_only  mode=cancel  TR=0.0 dB  vol_err=0.00 deg  f_hat=3.00 Hz  sat=0  PASS (limit vol_err 1.0 deg, servo RMS 1.0 deg)
large_tremor  mode=cancel  TR=-5.2 dB  vol_err=0.26 deg  f_hat=6.00 Hz  sat=15441  PASS (limit 0.0 dB, sat > 0)
off_mode  mode=off  TR=0.0 dB  vol_err=0.00 deg  f_hat=6.00 Hz  sat=0  PASS (limit |TR| <= 0.2 dB)
10 scenario(s): 10 PASS, 0 FAIL
Simulation only. A real spoon, servo, and hand will differ.
```

JSON report (`simulate off_mode --format json`):

```
{"scenarios": [{"name": "off_mode", "mode": "off", "tr_db": 0.0, "vol_err_deg": 0.0, "f_hat_hz": 6.0, "sat_count": 0, "limit": null, "pass": true}]}
```

## Control loop

Degrees, deg/s, seconds; FS = 200 Hz. The plant and the servo run at 1000 Hz.

1. IMU: gyro = rate + bias + noise (sd 0.05); accelerometer angle = handle angle + noise (sd 0.5).
2. Complementary filter with ALPHA = 0.98.
3. Band-pass 3 to 12 Hz: 2nd-order high-pass, then 2nd-order low-pass, Q = 0.7071, RBJ cookbook formulas.
4. WFLC, one harmonic, with a frequency step that is divided by a running power estimate of the band-passed
   signal (see "Change to rule 4" in the original README). MU0 = 2e-5, MU1 = 0.01, P_REF = 12.5, P_ALPHA = 0.005,
   P_FLOOR = 0.05.
5. Compensation at the estimated frequency: advance and gain from the band-pass and the servo model;
   the gain is capped at 2.0.
6. Command: negative predicted tremor, clipped to +/- 30 deg. Mode `off` gives 0.
7. Servo model: 50 Hz hold, 5 ms dead time, 20 ms lag, 400 deg/s rate limit, +/- 30 deg range, 0.5 deg steps.
8. Metrics over [5, 20] s: tremor ratio TR in dB from zero-phase band-passed RMS of spoon and handle, and
   `vol_err` from a 1 Hz zero-phase low-pass of the spoon minus handle angle.

## Design notes

- `src/` has one module per stage of the loop. Each stage is a small class or a pure function.
- Python `random.Random` drives the IMU noise in the original. `src/mt.js` ports its Mersenne Twister
  seeding and its `gauss` method, so a seed gives the same noise in both languages.
- `src/pyfmt.js` formats numbers as Python does: ties round to even, `-0.0` stays, whole floats keep `.0`
  in JSON, and `%g` works. This makes the text and JSON output equal to the golden files character by character.
- The JSON text is written by hand to keep the key order and number style of the original.
- The golden files hold the output of the original. All 10 scenarios give the same text, and the tests
  compare the output of the port with them.

## Differences from the original

- Not ported: `firmware/` (CircuitPython code for a board with two servos), the wiring and the
  "Human verification status" list that belong to it. The port is simulation only. Nothing in this
  repository has run on hardware.
- Not ported: the Python unit tests of the original. The port has its own tests (`tests/`).
- Not ported: Python `argparse` details. Long-option abbreviations (for example `--al` for `--all`) and the
  `usage:` text of argparse are not reproduced. A usage error prints `error: <text>` and gives exit code 2.
  `--help` prints a short usage text. The error texts of the original checks (unknown scenario, `--csv` with
  `--all`, no name) are the same.
- `--amp` accepts plain decimal numbers; `nan` and `inf` give exit code 2.
- No input files exist in the original, so there are no missing-file or empty-file cases.
- The new command line is `node bin/cli.js <command>`; command names, option names, rounding, report
  fields, and exit codes are the same as the original.
- All rule numbers and formulas of the original are kept. No rule is left out.

## Limits

- The power scaling makes the frequency step large when s is small. P_FLOOR limits the step to
  250 MU0. With no tremor (voluntary_only), f_hat moves to the 3 Hz clamp, but the command stays under
  the servo step.
- One axis is simulated at a time. The plant is synthetic; no real IMU data is used.
- The servo model is open loop with no load, no gear backlash, and no supply sag.
- The port gives equal output to the original on the tested cases. A different JavaScript engine or CPU
  can differ in the last bit of `sin`, `cos`, `exp`, and `log`. This could change a rounded value in rare cases.
- No mechanical design, CAD, or material choice is included. No food-contact claim is made.
- This is a planning and learning aid, not a medical device and not a tested safety system.

## References

1. Riviere, Rader, Thakor, "Adaptive canceling of physiological tremor for improved precision in
   microsurgery", IEEE Trans. Biomed. Eng. 45(7), 1998, pp. 839-846: the WFLC equations.
   (The equations were not compared with the paper.)
2. W3C Audio EQ Cookbook (Working Group Note, 8 June 2021): biquad formulas.
3. Bhatia et al., "Consensus Statement on the classification of tremors", Movement Disorders 33(1), 2018:
   pp. 75-87: the 3 to 12 Hz tremor band.
   (The band was not compared with the paper.)

All data is synthetic. No real person, patient, or motion recording is used.

## License

MIT. See `LICENSE`.
