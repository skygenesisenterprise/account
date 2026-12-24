#!/usr/bin/env bash
set -euo pipefail
product=$1 ref=$2 platform=$3
[[ $(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$ref") == "$platform" ]]
run=(docker run --rm --network none)
case "$product" in
  aether-meet)
    "${run[@]}" --entrypoint sh "$ref" -ec '
      test -s .next/BUILD_ID
      test -x node_modules/.bin/next
      test -s dist/server.mjs
      test -s dist/migration.mjs
      node -e "require(\"bcrypt\"); require(\"node-pty\")"
      docker --version
      pack --version
      rclone version
    '
    "${run[@]}" -e AETHER_MEET_SKIP_IDENTITY=1 -e AETHER_MEET_SKIP_DB_WAIT=1 \
      -e AETHER_MEET_SKIP_MIGRATIONS=1 "$ref" migrate
    ;;
  aether-meet-mcp) "${run[@]}" "$ref" node --check build/index.js ;;
  aether-meet-github) "${run[@]}" "$ref" node --check dist/index.js ;;
  aether-meet-templates) "${run[@]}" --entrypoint sh "$ref" -ec 'test -s /usr/share/nginx/html/index.html && nginx -t' ;;
  *) echo "Missing smoke check for $product" >&2; exit 1 ;;
esac
