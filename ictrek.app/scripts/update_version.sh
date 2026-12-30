#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

if [[ $# -gt 1 || ( $# == 1 && $1 != --dry-run && $1 != --image-version && $1 != --desktop-only ) ]]; then
  echo "Usage: $0 [--dry-run|--image-version|--desktop-only]" >&2
  exit 2
fi
current="$(cat ictrek.app/VERSION 2>/dev/null || true)"
upstream="$(python3 -c 'import json; print(json.load(open("package.json"))["version"])')"
[[ "$upstream" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
next=10
if [[ "$current" == "$upstream"-vos.* ]]; then
  counter="${current##*.}"
  [[ "$counter" =~ ^(0[1-9]|[1-9][0-9])$ ]]
  next=$((10#$counter + 1))
fi
if (( next < 10 )); then next=10; fi
if (( next > 99 )); then
  echo "VOS counter exhausted for upstream $upstream" >&2
  exit 1
fi
version="$(printf '%s-vos.%02d' "$upstream" "$next")"
if [[ "${1:-}" == --dry-run ]]; then
  printf '%s\n' "$version"
  exit
fi
# Compare with the last shipped tree. The Electron package manifest is a
# dependency input in Dockerfile, even though the desktop shell is not.
image_version="$version"
# A failed preparation tag may be newer than the last published version.
released="$(gh release view --json tagName --jq .tagName)"
[[ "$released" =~ ^v[0-9]+\.[0-9]+\.[0-9]+-vos\.[0-9]+$ ]]
previous="vos-openchamber-${released}"
# A reviewed desktop-only change may also touch desktop-gated UI and the
# managed local OpenCode plugin loader. Never reuse across service inputs.
exclude=(':!ictrek.app/VERSION' ':!packages/electron/**' ':!.github/**' ':!README.md' ':!ictrek.app/README.md' ':!ictrek.app/scripts/update_version.sh')
if [[ "${1:-}" == --desktop-only ]]; then
  exclude+=(':!scripts/vivibot/**' ':!scripts/miniskydive/**' ':!scripts/openmail/**' ':!README.zh-CN.md' ':!knip.json' ':!packages/ui/src/**' ':!packages/web/server/lib/opencode/managed-config-file.ts')
fi
same_electron_inputs() {
  git diff --quiet "$previous" HEAD -- packages/electron/package.json && return 0
  [[ "${1:-}" == --desktop-only ]] || return 1
  # Only electron-builder resources and macOS privacy strings are packaging inputs.
  python3 - "$previous" <<'PYTHON'
import json, subprocess, sys
def inputs(ref):
    data = json.loads(subprocess.check_output(["git", "show", ref + ":packages/electron/package.json"]))
    data["build"].pop("extraResources", None)
    data["build"]["mac"].pop("extendInfo", None)
    return data
sys.exit(inputs(sys.argv[1]) != inputs("HEAD"))
PYTHON
}
if [[ "$released" == "v$upstream"-vos.* ]] && git rev-parse --verify --quiet "$previous^{commit}" >/dev/null &&
   git diff --quiet "$previous" HEAD -- . "${exclude[@]}" &&
   same_electron_inputs "${1:-}"; then
  published="$(gh release view "$released" --json isDraft,isPrerelease --jq '(.isDraft or .isPrerelease) | not')"
  if [[ "$published" == true ]]; then
    image_version="${released#v}"
    if git cat-file -e "$previous:ictrek.app/IMAGE_VERSION" 2>/dev/null; then
      image_version="$(git show "$previous:ictrek.app/IMAGE_VERSION")"
    fi
  fi
fi
if [[ "${1:-}" == --desktop-only && "$image_version" == "$version" ]]; then
  echo "Could not verify a reusable released image" >&2
  exit 1
fi
if [[ "${1:-}" == --image-version ]]; then
  printf '%s\n' "$image_version"
  exit
fi
[[ -z "$(git status --porcelain)" ]] || { echo "Commit all release changes first" >&2; exit 1; }
trigger="vos-openchamber-v$version"
public="v$version"
[[ -z "$(git ls-remote --tags origin "refs/tags/$trigger" "refs/tags/$public")" ]] || {
  echo "Release tag already exists for $version" >&2; exit 1;
}
for tag in "$trigger" "$public"; do
  if git show-ref --verify --quiet "refs/tags/$tag"; then
    echo "Local tag already exists: $tag" >&2
    exit 1
  fi
done
printf '%s\n' "$version" > ictrek.app/VERSION
printf '%s\n' "$image_version" > ictrek.app/IMAGE_VERSION
git add ictrek.app/VERSION ictrek.app/IMAGE_VERSION
git commit -m "chore: release openchamber $version for VOS"
git tag "$trigger"
git push --atomic origin HEAD "refs/tags/$trigger"
