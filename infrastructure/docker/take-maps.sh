#!/bin/sh
# Connects the files of a browser build with their source maps, and moves the maps out of the build. The error tracking
# gets them, and visitors do not. Runs in the package of the application, with the directories as arguments.
set -eu

assets="${1:?}"
target="${2:?}"

# Writes the same identifier into both files. The error tracking finds the map by it.
SENTRY_CLI_NO_TELEMETRY=1 pnpm run maps:inject "$assets"

mkdir -p "$target"
for map in "$assets"/*.js.map; do
  # An upload needs both files.
  cp "${map%.map}" "$target/"
  mv "$map" "$target/"
done
