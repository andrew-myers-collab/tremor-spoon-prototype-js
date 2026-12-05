#!/usr/bin/env node
'use strict';
const { main } = require('../src/cli');

const io = {
  out: (s) => process.stdout.write(s),
  err: (s) => process.stderr.write(s),
};
process.exitCode = main(process.argv.slice(2), io);
