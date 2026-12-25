#!/bin/bash
# ci/start_studio.sh [name or path] [--port 4600] [--dev] [--no-open]
#   a name is a folder in temp/, which git ignores. Anything with a / is used as a path
set -e

root="$(cd "$(dirname "$0")/.." && pwd)"
data="studio"

if [ $# -gt 0 ] && [[ "$1" != -* ]]; then
	data="$1"
	shift
fi

if [[ "$data" != */* ]]; then
	data="$root/temp/$data"
fi

mkdir -p "$data"
data="$(cd "$data" && pwd)"

cd "$root"
npx turbo run build --filter=@bmoor/studio --output-logs=errors-only

exec node apps/studio/dist/server/main.js --data "$data" --open "$@"
