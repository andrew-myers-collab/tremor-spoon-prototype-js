'use strict';
// Number formatting that matches Python: round half to even on the exact
// binary value, "-0.0" kept, floats with a ".0" in JSON.

// Python round(x) to an integer: ties go to the even integer.
function roundHalfEven(x) {
  const r = Math.round(x);
  return Math.abs(x - Math.trunc(x)) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

// Python "%.<d>f" % x
function fixed(x, d) {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'nan' : x > 0 ? 'inf' : '-inf';
  const neg = x < 0 || Object.is(x, -0);
  const a = Math.abs(x);
  let s = a.toFixed(d);
  // toFixed rounds an exact tie up; Python rounds it to even.
  const long = a.toFixed(d + 40);
  const dot = long.indexOf('.');
  const tail = long.slice(dot + 1 + d);
  if (/^50*$/.test(tail)) {
    const cut = long.slice(0, dot + 1 + d).replace(/\.$/, '');
    const lastDigit = Number(cut[cut.length - 1]);
    if (lastDigit % 2 === 0) s = cut;
  }
  return (neg ? '-' : '') + s;
}

// Python round(x, d) for a float.
function round(x, d) {
  return Number(fixed(x, d));
}

// Python "%g" % x (six significant digits).
function general(x) {
  if (x === 0) return Object.is(x, -0) ? '-0' : '0';
  const [mant, ex] = x.toExponential(5).split('e');
  const exp = Number(ex);
  if (exp < -4 || exp >= 6) {
    const m = mant.includes('.') ? mant.replace(/0+$/, '').replace(/\.$/, '') : mant;
    const sign = exp < 0 ? '-' : '+';
    return m + 'e' + sign + String(Math.abs(exp)).padStart(2, '0');
  }
  const f = x.toFixed(Math.max(0, 5 - exp));
  return f.includes('.') ? f.replace(/0+$/, '').replace(/\.$/, '') : f;
}

// Python json.dumps float: repr of the float, with ".0" for whole values.
function floatJson(x) {
  if (Object.is(x, -0)) return '-0.0';
  if (Number.isInteger(x) && Math.abs(x) < 1e16) return x.toFixed(1);
  return String(x);
}

module.exports = { roundHalfEven, fixed, round, general, floatJson };
