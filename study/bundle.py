"""Build a deterministic, allowlisted data archive; verify before staging for Pages."""

import argparse
import gzip
import json
import re
import shutil
import tempfile
from datetime import datetime
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from collect_metadata import digest, rows
from reconcile import SITE, table
from reproduce import verify

HERE = Path(__file__).resolve().parent
FILES = [
    "build-repositories.csv",
    "activity.csv",
    "capabilities.csv",
    "claims.csv",
    "command-observations.csv",
    "controls.csv",
    "control-summary.csv",
    "coverage.csv",
    "coverage-groups.csv",
    "dispositions.csv",
    "document-summary.csv",
    "frame-review.csv",
    "handover.csv",
    "issue-outcomes.csv",
    "lint.json",
    "other-activity.csv",
    "package-months.csv",
    "publication-years.csv",
    "repositories.json",
    "validation100.json",
]


def bundle(root, run):
    out = run / "analysis"
    folder = run / "public"
    archive = folder / "evidence.zip"
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        dest = Path(tmp)
        for name in FILES:
            shutil.copyfile(out / name, dest / name)
        shutil.copyfile(run / "review/paired.csv", dest / "masked-decisions.csv")
        shutil.copyfile(root / "sources.json", dest / "sources.json")
        shutil.copyfile(run / "validation/ten-repeat.json", dest / "ten-repeat.json")
        table(
            dest / "policy-scope.csv",
            [
                {
                    k: x[k]
                    for k in (
                        "package",
                        "repo_id",
                        "revision",
                        "readme",
                        "files",
                        "scope",
                        "result",
                    )
                }
                for x in rows(root / "pilot60/workshop/ai-policy.csv")
            ],
        )
        for name in ("audit-summary.csv", "supplement-screen.csv", "supplement-reports.csv"):
            if (out / name).exists():
                shutil.copyfile(out / name, dest / name)
        for name in ("DICTIONARY.md", "PROTOCOL.md", "reproduce.py", "figures.py"):
            shutil.copyfile(HERE / name, dest / name)
        shutil.copyfile(HERE.parent / "LICENSE", dest / "LICENSE")
        shutil.copyfile(SITE / "verifiedCommands.json", dest / "december.json")
        for name in ("study.json", "launchers.json"):
            shutil.copyfile(SITE / name, dest / name)
        shutil.copyfile(root / "pilot60/workshop/project-months.csv", dest / "project-months.csv")
        shutil.copyfile(root / "pilot60/handover-followup.csv", dest / "handover-observations.csv")
        (dest / "reports.json").write_bytes(
            gzip.decompress((SITE.parent / "study-data" / (run.name + ".json.gz")).read_bytes())
        )
        (dest / "RELEASE").write_text(run.name + "\n")
        manifest = json.loads((run / "manifest.json").read_bytes())
        assert manifest["release"] == run.name
        public = {
            k: manifest[k] for k in ("release", "cutoff", "window", "seed", "inputDigest", "base")
        }
        public["inputs"] = sorted(manifest["inputSha256"].values())
        public["analysis"] = {p.name: digest(p.read_bytes()) for p in sorted(HERE.glob("*.py"))}
        (dest / "manifest.json").write_text(json.dumps(public, sort_keys=True, indent=2) + "\n")
        issues = []
        for i, x in enumerate(rows(root / "pilot60/issue-sample.csv")):
            start = datetime.fromisoformat(x["opened"])
            obs = dict(issue=i + 1, repoId=x["repo_id"])
            for field in ("reply", "closure"):
                obs[field + "Seconds"] = (
                    (datetime.fromisoformat(x[field]) - start).total_seconds() if x[field] else None
                )
            issues.append(obs)
        table(dest / "issues.csv", issues)
        (dest / "figures").mkdir()
        for file in (run / "paper/figures").glob("*.svg"):
            shutil.copyfile(file, dest / "figures" / file.name)
        private_id = json.loads((run / "private/manuscript.json").read_bytes())["id"].encode()
        files = sorted(f for f in dest.rglob("*") if f.is_file())
        for f in files:
            raw = f.read_bytes()
            assert private_id not in raw and not re.search(
                rb"/Users/|/well/|authorized_user|refresh_token|docs\.google\.com/document|"
                rb"gh[pousr]_[a-zA-Z0-9]{30}|ya29\.|PRIVATE KEY-----|matching_july|july_url",
                raw,
                re.I,
            ), f
        checksums = dest / "SHA256SUMS"
        checksums.write_text(
            "".join(
                digest(f.read_bytes()) + "  " + f.relative_to(dest).as_posix() + "\n" for f in files
            )
        )
        verify(dest)
        with ZipFile(archive.with_suffix(".part"), "w") as z:
            for file in [*files, checksums]:
                entry = ZipInfo(
                    file.relative_to(dest).as_posix(), date_time=(2026, 12, 23, 0, 0, 0)
                )
                z.writestr(entry, file.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
        pointer = SITE.parent / "site/releases/paper.json"
        if pointer.exists():
            pinned = json.loads(pointer.read_bytes())
            if pinned["release"] == run.name:
                assert digest(archive.with_suffix(".part").read_bytes()) == pinned["sha256"], (
                    "Frozen paper release: use a fresh ID"
                )
        archive.with_suffix(".part").replace(archive)
    sha = digest(archive.read_bytes())
    target = SITE.parent / "site/releases" / run.name
    target.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(archive, target / archive.name)
    (target / "SHA256SUMS").write_text(sha + "  evidence.zip\n")
    print(archive.stat().st_size, sha)


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    p.add_argument("run", type=Path)
    args = p.parse_args()
    bundle(args.root, args.run)
