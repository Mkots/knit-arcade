#!/usr/bin/env bash
# Copies the program of Specknit, which needs nothing else, from the pinned installation to the path in the first argument.
set -euo pipefail
shim=$(sed -n 's/^# cmd-shim-target=//p' node_modules/.bin/specknit)
program=$(node -p 'require("node:module").createRequire(process.argv[1]).resolve("@mkots/specknit-linux-x64/bin/specknit")' "$(realpath "$shim")")
mkdir -p "$(dirname "$1")"
cp "$program" "$1"
