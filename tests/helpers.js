'use strict';
const { main } = require('../src/cli');

// Run the command line in-process; return code, stdout, stderr.
function runCli(args) {
  let out = '';
  let err = '';
  const code = main(args, { out: (s) => (out += s), err: (s) => (err += s) });
  return { code, out, err };
}

module.exports = { runCli };
