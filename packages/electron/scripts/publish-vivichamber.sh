#!/usr/bin/env bash
set -euo pipefail

version="${1:?ViviChamber version required}"
dist="${2:?Installer directory required}"
mode="${3:-publish}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-vos\.(0[1-9]|[1-9][0-9]))?$ ]]
[[ "$mode" == verify || "$mode" == publish ]]
assets=(
  "ViviChamber-$version-mac-arm64.dmg"
  "ViviChamber-$version-mac-arm64.zip"
  "ViviChamber-$version-mac-x64.dmg"
  "ViviChamber-$version-mac-x64.zip"
  "ViviChamber-$version-win-x64.exe"
  signing-mac-arm64.txt
  signing-mac-x64.txt
  signing-win-x64.txt
)
paths=()
for file in "${assets[@]}"; do
  test -s "$dist/$file"
  paths+=("$dist/$file")
done
(
  cd "$dist"
  test -s SHA256SUMS.txt
  expected="$(sha256sum "${assets[@]}" | LC_ALL=C sort)"
  recorded="$(LC_ALL=C sort SHA256SUMS.txt)"
  [[ "$recorded" == "$expected" ]] || {
    echo "ViviChamber installer checksums do not match the signer manifest." >&2
    exit 1
  }
)
[[ "$mode" == publish ]] || exit 0

tag="vivichamber-v$version"
repo="${GITHUB_REPOSITORY:?}"
commit="${GITHUB_SHA:?}"
if ! gh api "repos/$repo/git/ref/tags/$tag" > /dev/null 2>&1; then
  gh api "repos/$repo/git/refs" -f "ref=refs/tags/$tag" -f "sha=$commit" > /dev/null
fi
[[ "$(gh api "repos/$repo/commits/$tag" --jq .sha)" == "$commit" ]]
if gh release view "$tag" --repo "$repo" > /dev/null 2>&1; then
  gh release upload "$tag" --repo "$repo" "${paths[@]}" "$dist/SHA256SUMS.txt" --clobber
else
  gh release create "$tag" --repo "$repo" --verify-tag --latest=false \
    --title "ViviChamber $version" \
    --notes "Desktop builds for macOS (Apple Silicon and Intel) and Windows x64. SHA-256 checksums and signing status are included with the release." \
    "${paths[@]}" "$dist/SHA256SUMS.txt"
fi
