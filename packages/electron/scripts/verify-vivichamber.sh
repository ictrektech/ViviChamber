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
  vivichamber-update.json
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

node --input-type=module - "$version" "$dist" <<'JS'
import { readUpdate } from './packages/electron/vivi-updater.mjs';
import { readFileSync, createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const [, , version, dir] = process.argv;
const envelope = JSON.parse(readFileSync(dir + '/vivichamber-update.json', 'utf8'));
for (const [platform, arch] of [['darwin', 'arm64'], ['darwin', 'x64'], ['win32', 'x64']]) {
  const [file] = readUpdate(envelope, platform, arch).files;
  assert.ok(file.url.includes('/download/v' + version + '/'));
  const digest = createHash('sha512');
  const stream = createReadStream(dir + '/' + file.url.split('/').pop());
  for await (const chunk of stream) digest.update(chunk);
  assert.equal(stream.bytesRead, file.size);
  assert.equal(digest.digest('base64'), file.sha512);
}
JS
