"""Stage a dated release and atomically change a local latest pointer. Never deploy."""

import argparse
import hashlib
import json
import os
import re
import tempfile
from pathlib import Path
from zipfile import ZipFile


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def validate(folder):
    assert re.fullmatch(r"\d{8}T\d{6}Z-[a-f0-9]{10}", folder.name)
    archive = folder / "evidence.zip"
    checksum = sha(archive)
    assert (folder / "SHA256SUMS").read_text() == checksum + "  evidence.zip\n"
    with ZipFile(archive) as z, tempfile.TemporaryDirectory() as tmp:
        assert z.read("RELEASE").decode().strip() == folder.name
        assert z.testzip() is None and len(z.namelist()) == len(set(z.namelist()))
        assert sum(f.file_size for f in z.infolist()) < 160 * 1024 * 1024
        assert all(not Path(n).is_absolute() and ".." not in Path(n).parts for n in z.namelist())
        z.extractall(tmp)
        from reproduce import verify

        verify(Path(tmp))
    return checksum


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("release")
    parser.add_argument("--switch", action="store_true")
    parser.add_argument(
        "--root", type=Path, default=Path(__file__).resolve().parents[1] / "web/site/releases"
    )
    args = parser.parse_args()
    root = args.root.resolve()
    folder = root / args.release
    assert folder.resolve().parent == root
    sha256 = validate(folder)
    paper = root / "paper.json"
    pinned = json.loads(paper.read_text())
    frozen = root / pinned["release"] / "evidence.zip"
    assert sha(frozen) == pinned["sha256"]
    before = sha(paper)
    target = root / "latest.json"
    record = {"release": args.release, "sha256": sha256}
    if args.switch:
        with tempfile.NamedTemporaryFile("w", dir=root, delete=False) as stream:
            json.dump(record, stream, sort_keys=True)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(stream.name, target)
    assert sha(paper) == before and sha(frozen) == pinned["sha256"]
    print("Switch" if args.switch else "Dry run", record, "paper unchanged")


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    main()
