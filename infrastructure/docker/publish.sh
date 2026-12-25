#!/bin/sh
# Publishes the files of a static application into the volume that Caddy serves. It is the only program of its image.
#
#   /srv/<application>/<commit>/  the files of one release
#   /srv/<application>/current    link to the release that is served
#   /srv/<application>/assets/    hashed files of all kept releases, for sessions that are still open
set -eu

files=/files
base="/srv/${APPLICATION:?}"
release="$base/${COMMIT:?}"
keep=5

mkdir -p "$base/assets"
rm -rf "${base:?}"/*.partial

if [ ! -d "$release" ]; then
  # Caddy tells versions of a page apart by time and size, and the build can give both releases the same.
  cp -R "$files" "$release.partial"
  find "$release.partial" -exec touch {} +
  # [impl:production-infrastructure/fr-040#1]
  find "$release.partial" -name '*.map' -delete
  (cd "$files" && find . -type f ! -name '*.map' -exec sha256sum {} +) | (cd "$release.partial" && sha256sum -cs)
  # Before the release counts as one, so that a refused one takes no place of those that are kept.
  for file in "$release.partial"/assets/*; do
    pooled="$base/assets/${file##*/}"
    [ ! -f "$pooled" ] || cmp -s "$file" "$pooled" || { echo "${file##*/} has other content in an earlier release" >&2; exit 1; }
  done
  mv "$release.partial" "$release"
fi
# The page asks this file where to report errors. The key in the address is public.
if [ -n "${SENTRY_DSN:-}" ]; then
  printf '{"dsn":"%s","environment":"production","release":"%s"}' "$SENTRY_DSN" "$COMMIT" > "$release/error-reports.partial"
  mv "$release/error-reports.partial" "$release/error-reports.json"
fi
touch "$release"

# The pool comes first, so that no page can name a file that is missing.
# [impl:production-infrastructure/fr-021#1]
for file in "$release"/assets/*; do
  pooled="$base/assets/${file##*/}"
  if [ -f "$file" ] && [ ! -f "$pooled" ]; then
    cp "$file" "$pooled.partial"
    mv "$pooled.partial" "$pooled"
  fi
done

# A rename replaces the link in one step.
# [impl:production-infrastructure/fr-020#1]
ln -sfn "$COMMIT" "$base/current.partial"
mv -T "$base/current.partial" "$base/current"
echo "$APPLICATION serves $COMMIT"

# Only after the switch: remove old releases, and files that no kept release has.
ls -1dt "$base"/*/ | grep -vE '/(current|assets)/$' | tail -n +$((keep + 1)) | while read -r old; do rm -rf "${old:?}"; done
for pooled in "$base"/assets/*; do
  [ -f "$pooled" ] || continue
  ls "$base"/*/assets/"${pooled##*/}" >/dev/null 2>&1 || rm -f "${pooled:?}"
done
