"""Verify the four inert input controls. No inferred compliance or biological claims."""

import json
import re
import sys
from pathlib import Path

from negative_controls import CONTROLS, sha
from reconcile import SITE, table


def main(run):
    plan = run / "private/negative-plan.json"
    source = run / "evidence/negative-38458358"
    controls = {t["name"]: t for t in json.loads(plan.read_bytes())}
    scoped = json.loads((run / "analysis/control-scope.json").read_bytes())
    assert len(scoped) == 70
    assert set(controls) == {x.name for x in source.iterdir() if x.is_dir()}
    observations = []
    for name, scope in scoped.items():
        folder = source / name
        by_case = {}
        if name in controls:
            spec = controls[name]
            job = json.loads((folder / "record.json").read_bytes())
            assert job["project"] == name and job["artifact"] == spec["artifact"]
            assert sha(SITE.parents[1] / f"manifests/packages/{name}.yaml") == spec["manifest"]
            assert job["plan"] == sha(plan) and job["script"] == sha(
                Path(__file__).with_name("negative_controls.py")
            )
            by_case = {x["case"]: x for x in job["observations"]}
            assert (
                len(by_case) == len(job["observations"])
                and by_case.keys() == spec["controls"].keys()
            )
        paired = (
            len(by_case) == 4 and len({tuple(x) for x in controls[name]["controls"].values()}) == 1
        )
        package = []
        for kind, content in CONTROLS.items():
            obs = dict(
                package=name,
                scenario=kind,
                status="NOT_RUN",
                reason=scope[kind],
                started=None,
                job=None,
                exit=None,
                nonzero=None,
                stderrText=None,
                traceback=None,
                stdoutHash=None,
                stderrHash=None,
                matched=False,
            )
            assert (scope[kind] == "selected") == (kind in by_case)
            if kind in by_case:
                data = by_case[kind]
                target = folder / (kind + ".input")
                if content is None:
                    assert not target.exists()
                else:
                    assert target.read_bytes() == content
                streams = [folder / (kind + "." + s) for s in ("stdout", "stderr")]
                assert [s.stat().st_size for s in streams] == data["sizes"]
                assert [sha(s) for s in streams] == [data["stdout"], data["stderr"]]
                text = b"\n".join(s.read_bytes() for s in streams)
                code = data["exit"]
                if code is None:
                    status, reason = "UNTESTABLE", "30 second time limit"
                elif re.search(
                    rb"bwrap:|Read-only file system|error while loading shared libraries"
                    rb"|No module named",
                    text,
                ) and not (
                    b"Command line ITSxpress will still work normally" in text
                    and not re.search(rb"bwrap:|Read-only file system|error while loading", text)
                    and text.count(b"No module named") == 1
                ):
                    status, reason = "ERROR", "environment diagnostic"
                elif code < 0 or max(data["sizes"]) >= 2**20:
                    status, reason = "UNTESTABLE", "signal or output limit"
                else:
                    status, reason = "OBSERVED", "exit and stream screen only"
                    obs.update(
                        nonzero=code != 0,
                        stderrText=bool(streams[1].read_bytes().strip()),
                        traceback=b"Traceback (most recent call last)" in text,
                    )
                obs.update(
                    status=status,
                    reason=reason,
                    exit=code,
                    job=job["run"],
                    started=data["started"],
                    stdoutHash=data["stdout"],
                    stderrHash=data["stderr"],
                )
            elif scope[kind] in ("not_applicable", "unknown"):
                obs["status"] = scope[kind].upper()
            package.append(obs)
        if paired and all(x["status"] == "OBSERVED" for x in package):
            for x in package:
                x["matched"] = True
        observations.extend(package)
    table(run / "analysis/controls.csv", observations)
    summary = []
    for case in CONTROLS:
        group = [x for x in observations if x["scenario"] == case]
        for subset in ("observed", "matched"):
            data = [
                x
                for x in group
                if x["status"] == "OBSERVED" and (subset == "observed" or x["matched"])
            ]
            summary.append(
                dict(
                    case=case,
                    subset=subset,
                    assessed=len(data),
                    nonzero=sum(x["nonzero"] for x in data),
                    stderrText=sum(x["stderrText"] for x in data),
                    traceback=sum(x["traceback"] for x in data),
                )
            )
    table(run / "analysis/control-summary.csv", summary)
    print(
        len(observations), "planned cells;", sum(bool(x["job"]) for x in observations), "attempted"
    )
    print([x for x in summary if x["subset"] == "matched"])


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    main(Path(sys.argv[1]))
