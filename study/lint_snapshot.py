"""Check Python text from selected public Git objects without installing or importing it."""

import argparse
import json
import re
import subprocess
import tempfile
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote

from collect_metadata import digest, key, read_file, timestamp, write

ROOTS = {
    "anarci": ["lib/python/anarci"],
    "cooler": ["src/cooler"],
    "crisprme": ["PostProcess", "crisprme.py", "seq_script"],
    "cutadapt": ["src/cutadapt"],
    "deeptools": ["pydeeptools/deeptools"],
    "dendropy": ["src/dendropy"],
    "dxpy": ["src/python/dxpy"],
    "harpy": ["harpy"],
    "htseq": ["HTSeq", "src/HTSeq"],
    "igv-reports": ["igv_reports"],
    "itsxpress": ["itsxpress"],
    "metaphlan": ["metaphlan"],
    "pasta": ["pasta", "run_pasta.py"],
    "prophyle": ["prophyle"],
    "pyfaidx": ["pyfaidx"],
    "rgi": ["app"],
    "samsift": ["samsift"],
    "scanpy-scripts": ["scanpy_scripts"],
    "sepp": ["sepp", "split_sequences.py"],
    "snakemake-minimal": ["src/snakemake"],
    "zdb": ["bin", "utils", "webapp", "zdb"],
}
EXCLUDED = re.compile(
    r"(^|/)(tests?|test_[^/]+|[^/]+_test\.py|fixtures?|docs?|examples?|vendor(ed)?|"
    r"third[_-]?party|generated|templates?|migrations|benchmarks?|azimuth|treeshrink|"
    r"_version\.py|conftest\.py)(/|$)",
    re.I,
)
RULES = ["E501", "F401", "F821", "I001", "N802", "D103"]


def inventory(name, repo, cache):
    file = cache / (name + "-tree.json")
    if not file.exists():
        spec = repo["repository"].split("github.com/")[1]
        api = f"repos/{spec}/git/trees/{repo['revision']}?recursive=1"
        data = json.loads(subprocess.check_output(["gh", "api", api], timeout=60))
        assert data["sha"] == repo["revision"] and not data["truncated"]
        files = [
            f
            for f in data["tree"]
            if f["type"] == "blob"
            and f["mode"] in ("100644", "100755")
            and f["path"].endswith(".py")
        ]
        write(file, dict(files=files, revision=data["sha"], retrieved=timestamp()))
    tree = json.loads(file.read_bytes())
    assert tree["revision"] == repo["revision"]
    return [
        f
        for f in tree["files"]
        if any(f["path"] == r or f["path"].startswith(r + "/") for r in ROOTS[name])
        and not EXCLUDED.search(f["path"])
    ]


def check(name, repo, cache, ruff):
    selected = inventory(name, repo, cache)

    def get(f):
        path = f["path"]
        assert not path.startswith("/") and ".." not in Path(path).parts
        sha = f["sha"]
        file = cache / (sha + ".json")
        url = (
            repo["repository"].replace("github.com", "raw.githubusercontent.com")
            + "/"
            + repo["revision"]
            + "/"
            + quote(path)
        )
        if not file.exists() and read_file(url, file) != "OBSERVED":
            return None
        data = json.loads(file.read_bytes())
        if data.get("status") != "OBSERVED":
            return None
        raw = data["text"].encode()
        if digest(raw) != data["sha256"]:
            raw = b"\xef\xbb\xbf" + raw
        assert len(raw) == f["size"] and digest(raw) == data["sha256"]
        return raw

    with ThreadPoolExecutor(3) as pool:
        content = {
            f["sha"]: raw
            for f, raw in zip(
                {x["sha"]: x for x in selected}.values(),
                pool.map(get, {x["sha"]: x for x in selected}.values()),
                strict=True,
            )
        }
    obs = dict(
        package=name,
        revision=repo["revision"],
        roots=ROOTS[name],
        files=len(selected),
        status="UNAVAILABLE",
        counts=None,
    )
    if not selected or not all(raw is not None for raw in content.values()):
        return obs
    with tempfile.TemporaryDirectory(dir=cache) as temp:
        for f in selected:
            dest = Path(temp) / f["path"]
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(content[f["sha"]])
        result = subprocess.run(
            [
                ruff,
                "check",
                "--isolated",
                "--no-cache",
                "--no-respect-gitignore",
                "--target-version",
                "py312",
                "--line-length",
                "100",
                "--select",
                ",".join(RULES),
                "--output-format",
                "json",
                ".",
            ],
            capture_output=True,
            cwd=temp,
            timeout=90,
        )
        if result.returncode not in (0, 1) or result.stderr:
            return dict(obs, status="ERROR", error="analyser")
        records = json.loads(result.stdout)
        raw = [
            (str(Path(x["filename"]).relative_to(temp)), x["code"], x["location"]["row"])
            for x in records
        ]
        write(cache / (name + "-findings.json"), raw)
        counts = Counter(r[1] for r in raw)
        if set(counts) - set(RULES):
            return dict(obs, status="UNTESTABLE", error="unsupported syntax or incomplete analysis")
        return dict(obs, status="OBSERVED", counts={k: counts[k] for k in RULES})


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("run", type=Path)
    parser.add_argument("--inventory", action="store_true")
    args = parser.parse_args()
    base = Path(__file__).resolve().parents[1]
    ruff = base / ".venv/bin/ruff"
    assert subprocess.check_output([ruff, "--version"], text=True).strip() == "ruff 0.15.21"
    projects = json.loads((base / "web/src/trends.json").read_bytes())["projects"]
    cache = (args.run / "evidence/python").resolve()
    cache.mkdir(exist_ok=True)
    audit = []
    for name in ROOTS:
        p = projects[name]
        k = key(dict(id=p["repoId"], sha=p["revision"]))
        node = json.loads((args.run / "evidence/metadata" / (k + ".json")).read_bytes())
        assert node["primaryLanguage"]["name"] == "Python"
        if args.inventory:
            files = inventory(name, p, cache)
            print(
                name,
                len(files),
                sum(x["size"] for x in files),
                sorted({x["path"].split("/")[0] for x in files}),
            )
        else:
            row = check(name, p, cache, ruff)
            audit.append(row)
            print(name, row["files"], row["status"])
    if audit:
        write(args.run / "analysis/lint.json", audit)
