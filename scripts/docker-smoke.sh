#!/usr/bin/env bash
#
# Checks that an image built from the root `Dockerfile` runs this checkout's markuplint:
#
#   docker build -t markuplint . && bash scripts/docker-smoke.sh markuplint
#
# It is the one definition of that check, for `test.yml` (a pull request or a queue entry whose
# change asks for it: `scripts/ci-gate/changes.ts`) and `nightly.yml` (every night). Three things are
# checked, so that an image that builds but does not work fails:
#
# - `--version` is the version of the checkout, so the command that starts is this build of
#   markuplint and not another one that the image happens to have.
# - Markup that breaks `permitted-contents` is reported, with exit code 1. A violation is written
#   to stderr, so stderr is read with stdout. The severity is set in the configuration so that the
#   exit code does not depend on the default of the rule. The configuration is mounted, so the
#   `ENTRYPOINT` and the link in `/usr/bin` are the ones that run.
# - The same in JSX, whose parser is the native code that the image is built with.
#
# The configuration and the JSX are written under `RUNNER_TEMP` (`TMPDIR` or `/tmp` when it is not set),
# which the Docker host must be able to mount: a VM-based host such as Colima mounts the home
# directory only, so run this with `RUNNER_TEMP` set to a directory under it.

set -euo pipefail

image=${1:?usage: docker-smoke.sh <image>}

cd "$(dirname "$0")/.."

expected=$(node -p "require('./packages/markuplint/package.json').version")
status=0
actual=$(docker run --rm "$image" --version) || status=$?
echo "$actual"
if [ "$status" != 0 ] || [ "$actual" != "$expected" ]; then
	echo "::error::The image reports '$actual' (exit code $status), not the $expected of the checkout."
	exit 1
fi

dir=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/markuplint-smoke.XXXXXX")
trap 'rm -rf "$dir"' EXIT
cat >"$dir/markuplint.json" <<'EOF'
{
	"parser": { "\\.jsx$": "@markuplint/jsx-parser" },
	"rules": { "permitted-contents": { "severity": "error" } }
}
EOF
echo 'export default () => <ul><div></div></ul>;' >"$dir/index.jsx"
# The user of the image is not the one that `mktemp` makes the directory for
chmod 755 "$dir"

# Lints the target, which is `-` for the standard input, and fails unless the violation is reported
expect_violation() {
	status=0
	output=$(docker run --rm -i -v "$dir":/tmp/smoke:ro "$image" --no-search-config --config /tmp/smoke/markuplint.json --no-color "$1" 2>&1) || status=$?
	echo "$output"
	if [ "$status" != 1 ] || ! grep -q '(permitted-contents)' <<<"$output"; then
		echo "::error::The image did not report the violation of permitted-contents in $1 (exit code $status)."
		exit 1
	fi
}

echo '<!doctype html><html lang="en"><head><title>t</title></head><body><ul><div></div></ul></body></html>' | expect_violation -
expect_violation /tmp/smoke/index.jsx </dev/null
