"""Read-only installed-file ownership and narrow textual screens. No package execution."""

import hashlib
import json
import re
from collections import defaultdict
from pathlib import Path


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def main(base):
    results = {}
    for folder in sorted((base / "run-38451803").iterdir()):
        if not folder.is_dir():
            continue
        name = folder.name
        obs = json.loads((folder / "record.json").read_bytes())
        folders = list(base.parent.glob("seebot-hpc-*/current/work/environments/" + name))
        assert len(folders) <= 1
        envdir = folders[0] if folders else base / "env" / name
        env = envdir / ".pixi/envs/default"
        assert digest(envdir / "pixi.lock") == obs["lock"]
        owners = defaultdict(set)
        inventory = []
        for path in sorted((env / "conda-meta").glob("*.json")):
            record = json.loads(path.read_bytes())
            inventory.append(
                {k: record.get(k) for k in ("name", "version", "build", "subdir", "sha256")}
            )
            for entry in record.get("files", []):
                if re.fullmatch(r"bin/[^/]+", entry):
                    owners[entry[4:]].add(record["name"])
            if record["name"] == name:
                assert record["sha256"] == obs["artifact"]
        command = obs["probes"][0]["command"][0]
        binary = env / "bin" / command
        assert name in owners[command] and digest(binary) == obs["binary"]
        assert binary.resolve().is_relative_to(env)
        with binary.open("rb") as stream:
            head = stream.read(256 * 1024)
        text = head.decode("utf-8", errors="replace")
        script = head.startswith(b"#!") and b"\0" not in head and "\ufffd" not in text
        complete = script and binary.stat().st_size == len(head)

        def first(pattern, complete=complete, text=text):
            if not complete:
                return None
            for i, line in enumerate(text.splitlines(), 1):
                if line.strip().startswith("#"):
                    continue
                if re.search(pattern, line):
                    return i
            return 0

        results[name] = dict(
            binary=obs["binary"],
            command=command,
            kind="script" if script else "other",
            completeScript=complete,
            owners=sorted(owners[command]),
            entries=sorted(k for k, v in owners.items() if name in v),
            pathMarker=first(
                r"__file__|dirname\s+|FindBin|importlib\.resources|pkg_resources|BASH_SOURCE"
            ),
            dependencyMarker=first(
                r"command\s+-v\s|shutil\.which\(|check_dependencies\(|requireNamespace\("
            ),
            javaMarker=first(r"\bjava\b.*(?:-jar|-cp|-classpath)"),
            inventory=inventory,
        )
    assert len(results) == 70
    print(json.dumps(results, sort_keys=True))


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    main(Path.cwd())
