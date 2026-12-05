'use strict';
// Command line: simulate, scenarios, sweep, demo.
const fs = require('node:fs');
const sim = require('./sim');
const fmt = require('./pyfmt');
const { BY_NAME, SCENARIOS, limitText, sweepScenario } = require('./scenarios');

const CSV_COLS = ['t_s', 'handle_deg', 'spoon_deg', 'servo_cmd_deg', 'f_hat_hz'];
const NOTE = 'Simulation only. A real spoon, servo, and hand will differ.';
const STATUS = new Map([
  [true, 'PASS'],
  [false, 'FAIL'],
  [null, 'N/A'],
]);

class UsageError extends Error {}

function line(r) {
  return (
    `${r.name}  mode=${r.mode}  TR=${fmt.fixed(r.tr_db, 1)} dB  vol_err=${fmt.fixed(r.vol_err_deg, 2)} deg` +
    `  f_hat=${fmt.fixed(r.f_hat_hz, 2)} Hz  sat=${r.sat_count}  ${STATUS.get(r.pass)}` +
    ` (limit ${limitText(BY_NAME.get(r.name), fmt)})`
  );
}

// One result as JSON text, with the key order and number style of the original.
function resultJson(r) {
  const f = (x) => (x === null ? 'null' : fmt.floatJson(x));
  return (
    `{"name": ${JSON.stringify(r.name)}, "mode": ${JSON.stringify(r.mode)}, "tr_db": ${f(r.tr_db)}, ` +
    `"vol_err_deg": ${f(r.vol_err_deg)}, "f_hat_hz": ${f(r.f_hat_hz)}, "sat_count": ${r.sat_count}, ` +
    `"limit": ${f(r.limit)}, "pass": ${r.pass === null ? 'null' : r.pass}}`
  );
}

function csvText(trace) {
  const rows = [CSV_COLS.join(',')];
  for (let k = 0; k < trace.t_s.length; k++) {
    rows.push(CSV_COLS.map((c) => fmt.fixed(trace[c][k], 4)).join(','));
  }
  return rows.join('\r\n') + '\r\n'; // same line end as the original csv module
}

// Parse an integer or float option value as Python int() / float() would.
function parseNumber(text, name, isInt) {
  const ok = isInt ? /^\s*[+-]?\d+\s*$/ : /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/;
  if (!ok.test(text)) throw new UsageError(`argument ${name}: invalid ${isInt ? 'int' : 'float'} value: '${text}'`);
  return isInt ? BigInt(text.trim()) : Number(text);
}

function parseSimulate(args) {
  const o = { name: null, all: false, mode: null, seed: null, format: 'text', csv: null };
  const valueOf = (arg, i, opt) => {
    const eq = arg.indexOf('=');
    if (eq > 0) return [arg.slice(eq + 1), i];
    const v = args[i + 1];
    if (v === undefined || (v.startsWith('-') && !/^-\d/.test(v))) {
      throw new UsageError(`argument ${opt}: expected one argument`);
    }
    return [v, i + 1];
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const opt = arg.split('=')[0];
    if (arg === '--all') o.all = true;
    else if (opt === '--mode' || opt === '--format') {
      let v;
      [v, i] = valueOf(arg, i, opt);
      const choices = opt === '--mode' ? ['cancel', 'off'] : ['text', 'json'];
      if (!choices.includes(v)) throw new UsageError(`argument ${opt}: invalid choice: '${v}'`);
      o[opt.slice(2)] = v;
    } else if (opt === '--seed') {
      let v;
      [v, i] = valueOf(arg, i, opt);
      o.seed = parseNumber(v, opt, true);
    } else if (opt === '--csv') {
      [o.csv, i] = valueOf(arg, i, opt);
    } else if (arg.startsWith('-') && !/^-\d/.test(arg)) {
      throw new UsageError(`unrecognized arguments: ${arg}`);
    } else if (o.name === null) o.name = arg;
    else throw new UsageError(`unrecognized arguments: ${arg}`);
  }
  return o;
}

function cmdSimulate(args, io) {
  const a = parseSimulate(args);
  if (a.all === Boolean(a.name)) throw new UsageError('give one scenario NAME or --all');
  if (a.name && !BY_NAME.has(a.name)) throw new UsageError(`unknown scenario: ${a.name} (see 'scenarios')`);
  if (a.all && a.csv) throw new UsageError('--csv needs one scenario NAME');
  const names = a.all ? SCENARIOS.map((s) => s.name) : [a.name];
  const results = names.map((n) => sim.run(BY_NAME.get(n), a.mode, a.seed));
  if (a.csv) fs.writeFileSync(a.csv, csvText(results[0].trace));
  if (a.format === 'json') io.out(`{"scenarios": [${results.map(resultJson).join(', ')}]}\n`);
  else for (const r of results) io.out(line(r) + '\n');
  return 0;
}

function cmdScenarios(args, io) {
  if (args.length) throw new UsageError(`unrecognized arguments: ${args.join(' ')}`);
  for (const s of SCENARIOS) {
    const k = s.tremor;
    const span = (i) => {
      const vals = k.map((x) => fmt.round(x[i], 1));
      const lo = Math.min(...vals);
      const hi = Math.max(...vals);
      return lo === hi ? fmt.general(lo) : `${fmt.general(lo)} to ${fmt.general(hi)}`;
    };
    const trem = k.length === 0 ? 'none' : `${span(1)} Hz, ${span(2)} deg`;
    io.out(
      `${s.name.padEnd(15)} tremor=${trem}  voluntary=${fmt.general(s.voluntary[0])} Hz ` +
        `${fmt.general(s.voluntary[1])} deg  bias=${fmt.general(s.gyro_bias_dps)} dps  mode=${s.mode}  ` +
        `limit: ${limitText(s, fmt)}\n`,
    );
  }
  return 0;
}

function cmdSweep(args, io) {
  let amp = 5.0;
  for (let i = 0; i < args.length; i++) {
    const opt = args[i].split('=')[0];
    if (opt !== '--amp') throw new UsageError(`unrecognized arguments: ${args[i]}`);
    let v = args[i].includes('=') ? args[i].slice(opt.length + 1) : args[++i];
    if (v === undefined || (v.startsWith('-') && !/^-[\d.]/.test(v))) {
      throw new UsageError('argument --amp: expected one argument');
    }
    amp = parseNumber(v, '--amp', false);
  }
  io.out('freq_hz  amp_deg  TR_dB   f_hat_hz  sat\n');
  for (let f = 3; f <= 12; f++) {
    const r = sim.run(sweepScenario(f, amp));
    io.out(
      `${String(f).padStart(7)}  ${fmt.general(amp).padStart(7)}  ${fmt.fixed(r.tr_db, 1).padStart(6)}  ` +
        `${fmt.fixed(r.f_hat_hz, 2).padStart(8)}  ${r.sat_count}\n`,
    );
  }
  return 0;
}

function cmdDemo(args, io) {
  if (args.length) throw new UsageError(`unrecognized arguments: ${args.join(' ')}`);
  const results = SCENARIOS.map((s) => sim.run(s));
  for (const r of results) io.out(line(r) + '\n');
  const npass = results.filter((r) => r.pass).length;
  io.out(`${results.length} scenario(s): ${npass} PASS, ${results.length - npass} FAIL\n`);
  io.out(NOTE + '\n');
  return npass === results.length ? 0 : 1;
}

const COMMANDS = new Map([
  ['simulate', cmdSimulate],
  ['scenarios', cmdScenarios],
  ['sweep', cmdSweep],
  ['demo', cmdDemo],
]);

const HELP =
  'usage: cli.js {simulate,scenarios,sweep,demo} ...\n' +
  '  simulate [NAME] [--all] [--mode cancel|off] [--seed N] [--format text|json] [--csv FILE]\n' +
  '  scenarios\n  sweep [--amp DEG]\n  demo\n';

// Run the command line. io = { out(text), err(text) }. Return the exit code.
function main(argv, io) {
  try {
    if (argv[0] === '-h' || argv[0] === '--help') {
      io.out(HELP);
      return 0;
    }
    if (argv.length === 0) throw new UsageError('the following arguments are required: cmd');
    const fn = COMMANDS.get(argv[0]);
    if (!fn) throw new UsageError(`argument cmd: invalid choice: '${argv[0]}'`);
    return fn(argv.slice(1), io);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    io.err(`error: ${e.message}\n`);
    return 2;
  }
}

module.exports = { main, line, resultJson, csvText };
