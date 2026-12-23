"""Preselect only previously reviewed negative-test argument slots. No valid inputs."""

import json
import re
import sys
from pathlib import Path

import yaml
from negative_controls import CONTROLS, sha

base = Path(__file__).resolve().parents[1]
run = Path(sys.argv[1])
builds = json.loads((run / "evidence/installed-builds.json").read_bytes())
records = json.loads((base / "web/src/december.json").read_bytes())
plan = []
decisions = {}
for r in records:
    name = r["project"]
    source = base / f"manifests/packages/{name}.yaml"
    manifest = yaml.safe_load(source.read_bytes())
    b = builds[name]
    assert b["commandOwned"] and b["primary"] == r["command"]
    assert all(manifest["installation"][f] == b[f] for f in ["version", "build", "subdir"])
    assert manifest["interfaces"]["primary"] == b["primary"]
    commands = {}
    decisions[name] = {}
    for case in CONTROLS:
        spec = manifest["robustness"][case]
        args = spec.get("command") or []
        reason = spec["applicability"]
        if reason == "applicable":
            if sum(a.startswith("/fixtures/") for a in args) != 1:
                reason = "requires additional inputs or a different interface"
            else:
                clean = ["{input}" if a.startswith("/fixtures/") else a for a in args]
                if (
                    clean[0] != b["primary"]
                    or not all(re.fullmatch(r"[-\w.+:=]+", a) or a == "{input}" for a in clean)
                    or any(re.search("[ACGT]{5}", a, re.I) for a in clean)
                ):
                    reason = "outside simple argument policy"
                else:
                    commands[case] = clean
                    reason = "selected"
        decisions[name][case] = reason
    if commands:
        plan.append(
            dict(
                name=name,
                primary=b["primary"],
                version=b["version"],
                build=b["build"],
                binary=r["binary"],
                artifact=b["sha256"],
                lock=r["lock"],
                manifest=sha(source),
                controls=commands,
            )
        )
for filename, obj in [
    ("private/negative-plan.json", plan),
    ("analysis/control-scope.json", decisions),
]:
    path = run / filename
    if path.exists():
        assert json.loads(path.read_bytes()) == obj
    else:
        path.write_text(json.dumps(obj, indent=2) + "\n")
print(
    len(plan),
    "packages",
    sum(len(t["controls"]) for t in plan),
    "negative controls",
    sum(len(t["controls"]) == 4 for t in plan),
    "matched",
)
