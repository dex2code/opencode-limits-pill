#!/usr/bin/env bash
set -euo pipefail

specifier="${1:-${OPENCODE_PLUGIN_SPECIFIER:-}}"

if [[ -z "$specifier" ]]; then
  echo "usage: lifecycle-check.sh <package-or-git-specifier>" >&2
  echo "   or: OPENCODE_PLUGIN_SPECIFIER=<specifier> lifecycle-check.sh" >&2
  exit 2
fi

if ! command -v opencode2 >/dev/null 2>&1; then
  echo "opencode2 is not on PATH." >&2
  exit 2
fi

echo "+ opencode2 plugin add $specifier"
opencode2 plugin add "$specifier"
opencode2 plugin list

echo "+ opencode2 plugin update $specifier"
opencode2 plugin update "$specifier"
opencode2 plugin list

echo "+ opencode2 plugin remove $specifier"
opencode2 plugin remove "$specifier"
opencode2 plugin list
