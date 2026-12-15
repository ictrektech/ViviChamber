"""Run the packaged startup guard against isolated storage on a native Docker host."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import uuid


def main(arch, image):
    compose = Path(__file__).resolve().parents[1] / "src/docker-compose.yml"
    build = Path.home() / "dev/build/openchamber"
    build.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=build) as tmp:
        data = Path(tmp) / "data"
        check = Path(tmp) / "check"
        data.mkdir()
        check.mkdir()
        env = dict(os.environ, VOS_APP_STORAGE_PATH=tmp, OPENCHAMBER_AMD_IMAGE=image,
                   OPENCHAMBER_ARM_IMAGE=image)
        spec = json.loads(subprocess.check_output(
            ["docker", "compose", "-f", compose, "--profile", arch + "-cpu",
             "config", "--format", "json"], env=env))
        entry = spec["services"]["openchamber-" + arch]["entrypoint"]
        marker = data / ".vos-volume-id"
        witness = check / "id"

        def start(success, data_mode="rw", check_mode="rw"):
            result = subprocess.run([
                "docker", "run", "--rm", "--network=none", "--pull=never",
                "--user", f"{os.getuid()}:{os.getgid()}",
                "-v", f"{data}:/data:{data_mode}", "-v", f"{check}:/vos-check:{check_mode}",
                "--entrypoint", entry[0], image,
                *[arg.replace("$$", "$") for arg in entry[1:]], "echo", "started"
            ], capture_output=True, text=True, timeout=45)
            assert result.returncode == (0 if success else 1), result.stderr
            assert ("started" in result.stdout if success else
                    "VOS storage not ready" in result.stderr), result.stderr

        start(False, data_mode="ro")
        assert not marker.exists() and not witness.exists()
        marker.touch()
        existing = data / "existing"
        existing.touch()
        start(False)
        assert marker.stat().st_size == 0 and not witness.exists()
        existing.unlink()
        start(True)
        original = marker.read_text()
        assert str(uuid.UUID(original.strip())) + "\n" == original == witness.read_text()
        start(True)
        assert marker.read_text() == original
        marker.write_text("")
        start(False)
        marker.write_text(str(uuid.uuid4()) + "\n")
        start(False)
        marker.unlink()
        start(False)
        assert not marker.exists() and witness.read_text() == original
        witness.unlink()
        marker.symlink_to("missing")
        start(False)
        marker.unlink()
        start(False, check_mode="ro")
        pending = marker.read_text()
        assert not witness.exists()
        start(True)
        assert marker.read_text() == pending == witness.read_text()
        print(arch, "storage initialization, recovery, restart and rejection checks passed")


if __name__ == "__main__":
    main(*sys.argv[1:])
