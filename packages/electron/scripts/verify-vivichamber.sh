#!/usr/bin/env bash
set -euo pipefail

version="${1:?ViviChamber version required}"
dist="${2:?Installer directory required}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-vos\.(0[1-9]|[1-9][0-9]))?$ ]]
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
for file in "${assets[@]}"; do
  test -s "$dist/$file"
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
