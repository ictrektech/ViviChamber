#!/usr/bin/env python3
"""Sign the exact ViviChamber macOS apps compiled by GitHub Actions."""

import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
from threading import Lock
import time

REPO = "ictrektech/openchamber"
DISK_IMAGE_LOCK = Lock()
MACHS = {bytes.fromhex(value) for value in (
    "feedface", "feedfacf", "cefaedfe", "cffaedfe", "cafebabe", "bebafeca", "cafebabf", "bfbafeca",
)}


def run(label, *command, data=None, env=None):
    result = subprocess.run(command, input=data, capture_output=True, env=env, check=False)
    if result.returncode:
        raise RuntimeError(f"{label} failed (exit {result.returncode})")
    return result.stdout


def gh(*args):
    return run("GitHub", "gh", *args)


@contextmanager
def signing_identity(export, temp):
    p12 = base64.b64decode(export["p12Base64"], validate=True)
    env = {**os.environ, "VIVI_INPUT_P12_PASSWORD": export["password"]}
    options = ("-in", "/dev/stdin", "-passin", "env:VIVI_INPUT_P12_PASSWORD")
    try:
        certificate = run("Read Developer ID certificate", "openssl", "pkcs12", *options,
                          "-clcerts", "-nokeys", data=p12, env=env)
        legacy = ()
    except RuntimeError:
        legacy = ("-legacy",)
        certificate = run("Read Developer ID certificate", "openssl", "pkcs12", *legacy,
                          *options, "-clcerts", "-nokeys", data=p12, env=env)
    raw = run("Read certificate fingerprint", "openssl", "x509", "-noout", "-fingerprint",
              "-sha1", data=certificate).decode()
    fingerprint = raw.split("=", 1)[1].replace(":", "").strip().upper()
    identities = run("Check local signing identities", "security", "find-identity", "-v", "-p", "codesigning").decode()
    if fingerprint in identities:
        yield fingerprint, None
        return

    keychain = temp / "signing.keychain-db"
    keychain_password = secrets.token_urlsafe(32)
    export_password = secrets.token_urlsafe(32)
    env["VIVI_TEMP_P12_PASSWORD"] = export_password
    pem = run("Read Developer ID export", "openssl", "pkcs12", *legacy, *options, "-nodes", data=p12, env=env)
    rewrapped = temp / "signing.p12"
    rewrapped.touch(mode=0o600)
    rewrapped.write_bytes(run(
        "Rewrap signing identity", "openssl", "pkcs12", "-export", "-in", "/dev/stdin",
        "-passout", "env:VIVI_TEMP_P12_PASSWORD", data=pem, env=env,
    ))
    run("Create temporary signing keychain", "security", "create-keychain", "-p", keychain_password, str(keychain))
    try:
        run("Unlock temporary signing keychain", "security", "unlock-keychain", "-p", keychain_password, str(keychain))
        run("Keep keychain available during notarization", "security", "set-keychain-settings", "-lut", "7200", str(keychain))
        run("Import Developer ID identity", "security", "import", str(rewrapped), "-k", str(keychain),
            "-P", export_password, "-T", "/usr/bin/codesign")
        run("Allow codesign to use the temporary identity", "security", "set-key-partition-list",
            "-S", "apple-tool:,apple:", "-s", "-k", keychain_password, str(keychain))
        identities = run("Find imported Developer ID identity", "security", "find-identity",
                         "-v", "-p", "codesigning", str(keychain)).decode()
        if fingerprint not in identities:
            raise RuntimeError("The imported Developer ID signing identity is unavailable")
        yield fingerprint, keychain
    finally:
        subprocess.run(["security", "delete-keychain", str(keychain)], capture_output=True, check=False)


def sign_mac(source, version, arch, dest, keychain, identity, notary, entitlements):
    arch_label = "arm64" if arch == "arm64" else "x86_64"
    work = entitlements.parent / f"mac-{arch}"
    work.mkdir()
    run("Extract CI app", "ditto", "-x", "-k", str(source), str(work))
    app = work / "ViviChamber.app"
    metadata = plistlib.loads((app / "Contents/Info.plist").read_bytes())
    if metadata["CFBundleIdentifier"] != "com.ictrek.vivichamber":
        raise RuntimeError("Unexpected bundle identifier in the CI app")
    native_version = re.sub(r"-vos\.0([1-9])$", r"-vos.\1", version)
    if metadata.get("CFBundleShortVersionString") not in {native_version, version.split("-")[0]}:
        raise RuntimeError("Unexpected bundle version in the CI app")
    actual = run("Read app architecture", "lipo", "-archs", str(app / "Contents/MacOS/ViviChamber"))
    if actual.decode().strip() != arch_label:
        raise RuntimeError("The CI app has a different architecture")

    keychain_flags = ["--keychain", str(keychain)] if keychain else []

    def sign(path, permissions=False):
        flags = ["--entitlements", str(entitlements)] if permissions else []
        run("Sign " + path.name, "codesign", "--force", "--sign", identity, *keychain_flags,
            "--options", "runtime", "--timestamp", *flags, str(path))

    files = [p for p in app.rglob("*") if not p.is_symlink()]
    bundles = sorted(
        (p for p in files if p.is_dir() and p.suffix in {".app", ".framework", ".xpc", ".bundle"}),
        key=lambda p: len(p.parts), reverse=True,
    )
    bundles = [p for p in bundles if p.suffix != ".bundle" or (p / "Contents/MacOS").is_dir()]
    bundle_executables = set()
    for bundle in [app, *bundles]:
        if bundle.suffix == ".framework":
            bundle_executables.add((bundle / bundle.stem).resolve())
        else:
            bundle_info = bundle / "Contents/Info.plist"
            if bundle_info.is_file():
                name = plistlib.loads(bundle_info.read_bytes()).get("CFBundleExecutable")
                if name:
                    bundle_executables.add((bundle / "Contents/MacOS" / name).resolve())
    for child in files:
        # codesign treats the main executable of a bundle as the bundle itself.
        if not child.is_file() or child.resolve() in bundle_executables:
            continue
        with child.open("rb") as stream:
            magic = stream.read(4)
        if magic not in MACHS:
            continue
        description = run("Identify nested code", "file", "-b", str(child))
        if b"Mach-O" in description:
            sign(child, b"executable" in description)
    for bundle in bundles:
        sign(bundle, bundle.suffix in {".app", ".xpc"})
    sign(app, permissions=True)
    run("Verify nested code signatures", "codesign", "--verify", "--deep", "--strict", str(app))

    def notarize(path):
        result = json.loads(run(
            "Submit " + path.name + " for Apple notarization",
            "xcrun", "notarytool", "submit", str(path), *notary,
            "--wait", "--timeout", "30m", "--output-format", "json",
        ))
        if result.get("status") != "Accepted":
            raise RuntimeError(f"Apple notarization status for {path.name}: {result.get('status', 'unknown')}")

    base = dest / f"ViviChamber-{version}-mac-{arch}"
    archive = Path(str(base) + ".zip")
    disk = Path(str(base) + ".dmg")
    run("Archive signed Mac app", "ditto", "-c", "-k", "--sequesterRsrc", "--keepParent", str(app), str(archive))
    notarize(archive)
    run("Staple app notarization ticket", "xcrun", "stapler", "staple", str(app))
    run("Validate the app ticket", "xcrun", "stapler", "validate", str(app))
    archive.unlink()
    run("Archive notarized Mac app", "ditto", "-c", "-k", "--sequesterRsrc", "--keepParent", str(app), str(archive))
    os.symlink("/Applications", work / "Applications")
    # Keep app notarization parallel, but let hdiutil use the disk subsystem alone.
    with DISK_IMAGE_LOCK:
        for attempt in range(3):
            try:
                run(f"Build {arch} Mac disk image", "hdiutil", "create", "-volname", "ViviChamber",
                    "-srcfolder", str(work), "-format", "UDZO", str(disk))
                break
            except RuntimeError:
                if attempt == 2:
                    raise
                disk.unlink(missing_ok=True)
                time.sleep(5)
    run("Sign Mac disk image", "codesign", "--force", "--sign", identity, *keychain_flags,
        "--timestamp", str(disk))
    notarize(disk)
    run("Staple disk image ticket", "xcrun", "stapler", "staple", str(disk))
    run("Validate disk image ticket", "xcrun", "stapler", "validate", str(disk))
    report = dest / f"signing-mac-{arch}.txt"
    report.write_text("macOS: Developer ID signed. Application and disk image notarization tickets verified.\n")
    print(f"{arch}: app and disk image notarization verified", flush=True)
    return [archive, disk, report]


def local_release(options):
    if sys.platform != "darwin":
        raise RuntimeError("macOS is required for local signing")
    sha_match = re.fullmatch(r"[0-9a-f]{40}", options.commit)
    if not sha_match or not re.fullmatch(r"\d+\.\d+\.\d+-vos\.(?:0[1-9]|[1-9]\d)", options.version):
        raise RuntimeError("An exact source SHA and VOS release version are required")
    info = json.loads(gh("api", f"repos/{REPO}/actions/runs/{options.run}"))
    required_pipeline = ".github/workflows/prepare-paired-release.yml" if options.paired else ".github/workflows/vivichamber-desktop.yml"
    retry = info["head_sha"] != options.commit
    if retry:
        if not (options.paired and info["event"] == "workflow_dispatch" and info["head_branch"] == "main"):
            raise RuntimeError("Unexpected desktop source")
        repo = str(Path(__file__).resolve().parents[3])
        def git(*args):
            return run("Validate manual preparation source", "git", "-C", repo, *args).decode().strip()
        if git("rev-parse", "HEAD") != info["head_sha"] or git("rev-parse", "refs/tags/vos-openchamber-v" + options.version + "^{commit}") != options.commit:
            raise RuntimeError("Manual preparation does not match the local workflow and release tag")
        git("merge-base", "--is-ancestor", options.commit, "HEAD")
        git("diff", "--quiet", options.commit, "HEAD", "--", ".", ":!.github/workflows/prepare-paired-release.yml",
            ":!.github/workflows/vivichamber-desktop.yml", ":!.github/workflows/vos-release.yml",
            ":!packages/electron/scripts/sign-vivichamber-macos.py", ":!packages/electron/README.md")
    if info["path"] != required_pipeline or info["conclusion"] != "success":
        raise RuntimeError("GitHub Actions did not provide a successful build from the expected source")
    dest = options.output.resolve()
    dest.mkdir(parents=True, mode=0o700, exist_ok=False)
    config = json.loads((Path.home() / ".apple.json").read_text())["common"]
    developer_id = config["certificates"]["developerIdApplication"]
    apple = config["appStoreConnect"]
    checkout = Path(__file__).resolve().parents[3]
    with tempfile.TemporaryDirectory(prefix=".vivi-signing-", dir=dest) as tmp:
        tmp = Path(tmp)
        input_dir = tmp / "unsigned"
        gh("run", "download", str(options.run), "-R", REPO, "--pattern", "desktop-*", "--dir", str(input_dir))
        entitlements = tmp / "entitlements.plist"
        entitlements.write_bytes(run(
            "Read entitlements at the CI source commit", "git", "-C", str(checkout), "show",
            options.commit + ":packages/electron/resources/entitlements.mac.plist",
        ))
        key = tmp / "AuthKey.p8"
        key.touch(mode=0o600)
        key.write_bytes(base64.b64decode(apple["privateKeyBase64"], validate=True))
        notary = ["--key", str(key), "--key-id", apple["keyId"], "--issuer", apple["issuerId"]]
        with signing_identity(developer_id, tmp) as (identity, keychain), ThreadPoolExecutor(max_workers=2) as pool:
            jobs = [
                pool.submit(sign_mac, input_dir / f"desktop-mac-{arch}" /
                            f"ViviChamber-{options.version}-mac-{arch}-unsigned.zip",
                            options.version, arch, dest, keychain, identity, notary, entitlements)
                for arch in ("arm64", "x64")
            ]
            artifacts = [artifact for job in jobs for artifact in job.result()]
        for name in (f"ViviChamber-{options.version}-win-x64.exe", "signing-win-x64.txt"):
            artifacts.append(Path(shutil.copy2(input_dir / "desktop-win-x64" / name, dest)))
        if options.paired:
            files = {}
            for artifact in artifacts:
                if artifact.suffix not in (".zip", ".exe"):
                    continue
                digest = hashlib.sha512()
                with artifact.open("rb") as stream:
                    for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                        digest.update(chunk)
                files[artifact.name] = {"size": artifact.stat().st_size,
                                        "sha512": base64.b64encode(digest.digest()).decode()}
            payload = json.dumps({"version": options.version, "files": files}, sort_keys=True)
            source = tmp / "update.json"
            source.write_text(payload)
            signing_key = Path.home() / ".config/vivichamber/update.pem"
            signature = run("Sign update manifest", "openssl", "pkeyutl", "-sign", "-rawin",
                            "-inkey", str(signing_key), "-in", str(source))
            manifest = dest / "vivichamber-update.json"
            manifest.write_text(json.dumps({"payload": payload, "signature": base64.b64encode(signature).decode()}))
            artifacts.append(manifest)
    checksums = dest / "SHA256SUMS.txt"
    with checksums.open("w", encoding="utf-8") as stream:
        for file in artifacts:
            digest = hashlib.sha256()
            with file.open("rb") as handle:
                for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                    digest.update(chunk)
            stream.write(f"{digest.hexdigest()}  {file.name}\n")
    if options.paired:
        tag = "v" + options.version
        gh("release", "create", tag, "-R", REPO, "--draft", "--target", options.commit,
           "--title", tag,
           "--notes", "macOS apps and disk images signed and notarized locally. Windows x64 built in GitHub Actions.",
           *(str(file) for file in [*artifacts, checksums]))
        gh("workflow", "run", "vos-release.yml", "-R", REPO, "--ref",
           "main" if retry else "vos-openchamber-v" + options.version, "-f", f"desktop_run={options.run}")
        print("Triggered paired VOS and ViviChamber promotion.")
    print(dest)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("run", type=int, help="GitHub Actions run ID")
    cli.add_argument("version")
    cli.add_argument("commit", help="Expected full source commit SHA")
    cli.add_argument("output", type=Path, help="New output directory under ~/dev/build/openchamber")
    cli.add_argument("--paired", action="store_true", help="Stage the signed release and trigger paired VOS publication")
    local_release(cli.parse_args())


if __name__ == "__main__":
    try:
        main()
    except (KeyError, OSError, RuntimeError, ValueError) as error:
        sys.exit(str(error))
