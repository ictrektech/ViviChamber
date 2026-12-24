#!/usr/bin/env python3
"""Sign the exact ViviChamber macOS apps compiled by GitHub Actions."""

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
import tempfile
from threading import Lock
import time

DISK_IMAGE_LOCK = Lock()
MACHS = {bytes.fromhex(value) for value in (
    "feedface", "feedfacf", "cefaedfe", "cffaedfe", "cafebabe", "bebafeca", "cafebabf", "bfbafeca",
)}


def run(label, *command, data=None, env=None):
    result = subprocess.run(command, input=data, capture_output=True, env=env, check=False)
    if result.returncode:
        if command[0] == "codesign":
            print(result.stderr.decode(errors="replace")[-1200:], flush=True)
        raise RuntimeError(f"{label} failed (exit {result.returncode})")
    return result.stdout



def release_inputs():
    os.umask(0o077)
    version = Path("ictrek.app/VERSION").read_text().strip()
    if (os.environ["GITHUB_REPOSITORY"] != "ictrektech/ViviChamber"
            or os.environ["GITHUB_REF"] != "refs/tags/vos-openchamber-v" + version
            or os.environ["GITHUB_EVENT_NAME"] != "push"
            or not re.fullmatch(r"\d+\.\d+\.\d+-vos\.\d{2}", version)):
        raise RuntimeError("Unexpected release source")
    cert = {"identity": "Developer ID Application: Vivibit Inc. (Z8MNM7RZ3U)",
            "p12Base64": os.environ.pop("APPLE_P12_BASE64"),
            "password": os.environ.pop("APPLE_P12_PASSWORD")}
    asc = {"keyId": os.environ.pop("APPLE_KEY_ID"), "issuerId": os.environ.pop("APPLE_ISSUER_ID"),
           "privateKeyBase64": os.environ.pop("APPLE_P8_BASE64")}
    update = base64.b64decode(os.environ.pop("UPDATE_SIGNING_KEY_BASE64"), validate=True)
    data = subprocess.check_output(
        ["/usr/bin/openssl", "pkcs12", "-clcerts", "-nokeys", "-passin", "env:P12_PASSWORD"],
        input=base64.b64decode(cert["p12Base64"], validate=True), env={"P12_PASSWORD": cert["password"]})
    leaf = subprocess.check_output(["/usr/bin/openssl", "x509", "-outform", "DER"], input=data)
    if hashlib.sha256(leaf).hexdigest() != "016da30a88c824f46e4fffa9d6e26e186a4005aa5d1f717683ae07b62d3b0932":
        raise RuntimeError("Unexpected Developer ID certificate")
    return version, {"certificates": {"developerIdApplication": cert}, "appStoreConnect": asc}, update


@contextmanager
def signing_identity(export, temp):
    identity = export["identity"]
    rewrapped = temp / "signing.p12"
    rewrapped.write_bytes(base64.b64decode(export["p12Base64"], validate=True))
    export_password = export["password"]
    keychain = temp / "signing.keychain-db"
    keychain_password = secrets.token_urlsafe(32)
    previous = run("Read keychains", "security", "list-keychains", "-d", "user").decode().splitlines()
    run("Create temporary signing keychain", "security", "create-keychain", "-p", keychain_password, str(keychain))
    try:
        run("Select temporary signing keychain", "security", "list-keychains", "-d", "user", "-s",
            str(keychain), *(line.strip().strip('"') for line in previous))
        run("Unlock temporary signing keychain", "security", "unlock-keychain", "-p", keychain_password, str(keychain))
        run("Keep keychain available during notarization", "security", "set-keychain-settings", "-lut", "7200", str(keychain))
        run("Import Developer ID identity", "security", "import", str(rewrapped), "-k", str(keychain),
            "-P", export_password, "-T", "/usr/bin/codesign")
        run("Allow codesign to use the temporary identity", "security", "set-key-partition-list",
            "-S", "apple-tool:,apple:", "-s", "-k", keychain_password, str(keychain))
        identities = run("Find imported Developer ID identity", "security", "find-identity",
                         "-v", "-p", "codesigning", str(keychain)).decode()
        if identity not in identities:
            raise RuntimeError("The imported Developer ID signing identity is unavailable")
        leaf = next(line.split()[1] for line in identities.splitlines() if identity in line)
        run("Unlock imported identity", "security", "unlock-keychain", "-p", keychain_password, str(keychain))
        probe = temp / "probe"
        shutil.copyfile("/usr/bin/true", probe)
        probe.chmod(0o700)
        run("Check signing identity", "codesign", "--force", "--timestamp", "--options", "runtime",
            "--keychain", str(keychain), "--sign", leaf, str(probe))
        run("Verify signing identity", "codesign", "--verify", "--strict", str(probe))
        print("Vivibit signing identity verified", flush=True)
        yield leaf, keychain
    finally:
        run("Remove signing keychain", "security", "delete-keychain", str(keychain))
        run("Restore keychains", "security", "list-keychains", "-d", "user", "-s",
            *(line.strip().strip('"') for line in previous))


def sign_mac(source, version, arch, dest, keychain, identity, notary, entitlements):
    arch_label = "arm64" if arch == "arm64" else "x86_64"
    work = entitlements.parent / f"mac-{arch}"
    work.mkdir()
    run("Extract CI app", "ditto", "-x", "-k", str(source), str(work))
    app = work / "ViviChamber.app"
    if app.is_symlink() or any(p.is_symlink() and not p.resolve().is_relative_to(app.resolve())
                               for p in app.rglob("*")):
        raise RuntimeError("Invalid application symlink")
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
        profile = entitlements
        if path.name in ("MiniSkydive.app", "Freefall.app"):
            profile = Path("scripts/miniskydive") / (path.stem + ".entitlements")
        flags = ["--entitlements", str(profile)] if permissions else []
        for attempt in range(3):
            try:
                run("Sign " + path.name, "codesign", "--force", "--sign", identity, *keychain_flags,
                    "--options", "runtime", "--timestamp", *flags, str(path))
                return
            except RuntimeError:
                if attempt == 2:
                    raise
                time.sleep(5)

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
            "--wait", "--timeout", "75m", "--output-format", "json",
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


def sign_update(payload, update):
    # Use the same Ed25519 implementation as the desktop verifier. Pass the
    # private key only through stdin and verify against the shipped public key.
    verifier = Path("packages/electron/vivi-updater.mjs").read_text()
    public = re.search(r"-----BEGIN PUBLIC KEY-----.*?-----END PUBLIC KEY-----", verifier, re.S)
    if not public:
        raise RuntimeError("Missing desktop update verification key")
    script = """
        const { sign, verify } = require('node:crypto');
        const { payload, key, publicKey } = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
        const message = Buffer.from(payload);
        const signature = sign(null, message, key);
        if (!verify(null, message, publicKey, signature)) process.exit(1);
        process.stdout.write(signature);
    """
    data = json.dumps(dict(payload=payload, key=update.decode(), publicKey=public.group())).encode()
    return run("Sign and verify update manifest", shutil.which("node"), "-e", script, data=data, env={})


def release():
    version, config, update = release_inputs()
    sign_update("ViviChamber update signing preflight", update)
    if os.environ.get("VERIFY_ONLY") == "1":
        with tempfile.TemporaryDirectory(dir=os.environ["RUNNER_TEMP"]) as tmp:
            with signing_identity(config["certificates"]["developerIdApplication"], Path(tmp)):
                return
    dest = Path("signed").resolve()
    dest.mkdir(mode=0o700)
    developer_id = config["certificates"]["developerIdApplication"]
    apple = config["appStoreConnect"]
    with tempfile.TemporaryDirectory(dir=os.environ["RUNNER_TEMP"]) as tmp:
        tmp = Path(tmp)
        input_dir = Path("unsigned").resolve()
        entitlements = tmp / "entitlements.plist"
        shutil.copyfile("packages/electron/resources/entitlements.mac.plist", entitlements)
        key = tmp / "AuthKey.p8"
        key.touch(mode=0o600)
        key.write_bytes(base64.b64decode(apple["privateKeyBase64"], validate=True))
        notary = ["--key", str(key), "--key-id", apple["keyId"], "--issuer", apple["issuerId"]]
        with signing_identity(developer_id, tmp) as (identity, keychain), ThreadPoolExecutor(max_workers=2) as pool:
            jobs = [
                pool.submit(sign_mac, input_dir / f"desktop-mac-{arch}" /
                            f"ViviChamber-{version}-mac-{arch}-unsigned.zip",
                            version, arch, dest, keychain, identity, notary, entitlements)
                for arch in ("arm64", "x64")
            ]
            artifacts = [artifact for job in jobs for artifact in job.result()]
        for name in (f"ViviChamber-{version}-win-x64.exe", "signing-win-x64.txt"):
            artifacts.append(Path(shutil.copy2(input_dir / "desktop-win-x64" / name, dest)))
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
        payload = json.dumps({"version": version, "files": files}, sort_keys=True)
        signature = sign_update(payload, update)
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


if __name__ == "__main__":
    release()
