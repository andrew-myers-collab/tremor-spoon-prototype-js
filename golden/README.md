# Golden files

Made on 2026-12-04 by running the original `tremor-spoon-prototype` (Python) on its built-in synthetic
scenarios. `cases.json` lists each case: the arguments, the exit code, and the file with the expected output.

- `*.out`: standard output of the original.
- `tremor_9hz.csv`: the `--csv` file of `simulate tremor_9hz` (line ends normalized to LF).
- Error cases (`err_*`) hold the expected exit code 2 and the error text on standard error.

The tests read these files in text mode and compare the output of the port character by character.
