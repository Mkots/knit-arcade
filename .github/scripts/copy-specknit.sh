#!/usr/bin/env bash
# Copies what the check of the specification needs, from the pinned installation to the directory in the first argument: the
# program of Specknit, and Zod for tests/tooling/src/specification.ts.
set -euo pipefail
shim=$(sed -n 's/^# cmd-shim-target=//p' node_modules/.bin/specknit)
program=$(node -p 'require("node:module").createRequire(process.argv[1]).resolve("@mkots/specknit-linux-x64/bin/specknit")' "$(realpath "$shim")")
mkdir -p "$1/node_modules"
cp "$program" "$1/specknit"
cp --recursive --dereference tests/tooling/node_modules/zod "$1/node_modules/zod"
