"""Collect bounded repository metadata at specific Git objects; no source execution."""

import argparse
import csv
import datetime as dt
import gzip
import hashlib
import json
import re
import subprocess
import urllib.parse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests


def digest(data):
    return hashlib.sha256(data).hexdigest()


def rows(path):
    with path.open() as f:
        return list(csv.DictReader(f))


def write(path, value):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, sort_keys=True) + "\n")
    tmp.replace(path)


def timestamp():
    return dt.datetime.now(dt.UTC).isoformat()


def roster(census, site):
    records = rows(census / "activity/packages.csv")
    frame = {p["package"]: p for p in rows(census / "census.csv")}
    candidates = {p["package"]: p for p in records if p["cohort"] in ("original", "additional")}
    pilot = json.loads((site / "trends.json").read_bytes())["projects"]
    result = {}
    for k, p in candidates.items():
        sha = p["commit_link"].split("/")[-1]
        result[k] = {
            "repository": p["repository"],
            "id": p["repo_id"],
            "sha": sha,
            "scope": "census",
        }
    # Pin the pilot separately: the extension and census can have different snapshots.
    for k, p in pilot.items():
        result["pilot-" + k] = {
            "repository": p["repository"],
            "id": p["repoId"],
            "sha": p["revision"],
            "scope": "pilot",
        }
    return result, candidates, frame, pilot


def selection(census, site):
    items, candidates, frame, pilot = roster(census, site)
    with gzip.open(census / "raw/channel.json") as stream:
        channel = json.load(stream)["packages"]
    buckets = defaultdict(list)
    for name, p in candidates.items():
        if name in pilot or p["repo_id"] in {r["repoId"] for r in pilot.values()}:
            continue
        r = frame[name]
        kind = "portable" if "noarch" in channel[name]["subdirs"] else "platform"
        lang = next(
            (
                label
                for label in ["python", "perl", "java", "rust", "c++"]
                if label in (r["summary"] + " " + r["executable"]).lower()
            ),
            "unspecified",
        )
        category = (
            "unmapped"
            if not p["repo_id"]
            else "archived"
            if p["archived"] == "True"
            else "recent"
            if p["age_band"] in ("Within 6 months", "6–12 months")
            else "older"
        )
        buckets[
            (kind, lang, category, int(p["downloads"] or 0) >= 1000, r["cli_method"] or "review")
        ].append(name)

    def key(k):
        return digest(("20261223:validation:" + str(k)).encode())

    for group in buckets.values():
        group.sort(key=key)
    sample = []
    while len(sample) < 100:
        for tag in sorted(buckets, key=key):
            if buckets[tag]:
                sample.append({"package": buckets[tag].pop(), "stratum": tag})
                if len(sample) == 100:
                    break
    assert len({s["package"] for s in sample}) == 100
    return sample


def key(p):
    return digest((p["id"] + ":" + p["sha"]).encode())


def graph(batch, cache):
    fields = []
    for i, p in enumerate(batch):
        fields.append(f'''a{i}:node(id:{json.dumps(p["id"])}){{...on Repository{{
        id url isPrivate primaryLanguage{{name}}
        languages(first:8,orderBy:{{field:SIZE,direction:DESC}}){{edges{{size node{{name}}}}}}
        object(oid:"{p["sha"]}"){{...on Commit{{oid committedDate tree{{entries{{name type}}}}}}}}
        }}}}''')
    query = "query{rateLimit{remaining} " + " ".join(fields) + "}"
    result = subprocess.run(
        ["gh", "api", "graphql", "-f", "query=" + query],
        capture_output=True,
        text=True,
        timeout=100,
    )
    response = json.loads(result.stdout)
    if response.get("errors") and not response.get("data"):
        raise RuntimeError(response["errors"][0]["message"][:200])
    data = response.get("data") or {}
    if data.get("rateLimit", {}).get("remaining", 0) < 500:
        raise RuntimeError("GraphQL unavailable or reserved quota reached")
    for i, p in enumerate(batch):
        node = data.get(f"a{i}") or {}
        if (
            node.get("id") != p["id"]
            or node.get("isPrivate") is not False
            or (node.get("object") or {}).get("oid") != p["sha"]
        ):
            continue
        write(cache / (key(p) + ".json"), dict(retrieved=timestamp(), **node))


stopped_hosts = set()


def read_file(url, dest):
    if dest.exists():
        return json.loads(dest.read_bytes())["status"]
    host = urllib.parse.urlsplit(url).hostname
    if host in stopped_hosts:
        return "NOT_RUN"
    data = dict(retrieved=timestamp(), url=url)
    try:
        with requests.get(url, stream=True, timeout=(6, 18), allow_redirects=False) as resp:
            if resp.status_code in (429, 403):
                stopped_hosts.add(host)
                return f"HTTP_{resp.status_code}"
            if resp.status_code == 200:
                content = bytearray()
                for chunk in resp.iter_content(65536):
                    content.extend(chunk)
                    if len(content) > 2097152:
                        return "OVERSIZE"
                try:
                    text = content.decode("utf-8-sig")
                except UnicodeError:
                    return "DECODE_ERROR"
                data.update(status="OBSERVED", sha256=digest(content), text=text)
            elif resp.status_code == 404:
                data.update(status="HTTP_404")
            else:
                return f"HTTP_{resp.status_code}"
        write(dest, data)
        return data["status"]
    except requests.RequestException as e:
        return type(e).__name__


def get_docs(p, cache):
    tree = cache / (key(p) + ".json")
    host = urllib.parse.urlsplit(p["repository"]).hostname
    orgrepo = p["repository"].split("://", 1)[1].split("/", 1)[1]
    if not re.fullmatch(r"[\w.-]+(?:/[\w.-]+)+", orgrepo):
        return {"source": "UNRESOLVED"}
    prefix = {
        "github.com": "https://raw.githubusercontent.com/" + orgrepo + "/",
        "bitbucket.org": p["repository"] + "/raw/",
    }.get(host, p["repository"] + "/-/raw/")
    if host not in (
        "github.com",
        "gitlab.com",
        "bitbucket.org",
        "gitlab.svi.edu.au",
        "gitlab.ilvo.be",
        "gitlab.inria.fr",
    ):
        return {"source": "UNSUPPORTED_HOST"}
    files = {}
    if tree.exists():
        names = [
            e["name"]
            for e in json.loads(tree.read_bytes())["object"]["tree"]["entries"]
            if e["type"] == "blob"
        ]

        def match(pattern):
            return sorted(
                [s for s in names if re.fullmatch(pattern, s, re.I)],
                key=lambda n: (n.lower() != "readme.md", n),
            )

        for name, pattern in [
            ("readme", r"readme(?:\.(?:md|rst|txt|markdown|adoc|mdown|org|rmd))?"),
            ("contrib", r"contributing(?:\.(?:md|rst|txt))?"),
            ("python", r"pyproject\.toml"),
            ("maintenance", r"maintenance\.(?:yml|yaml|md)"),
        ]:
            matches = match(pattern)
            if matches:
                files[name] = matches[:1]
    else:
        files["readme"] = ["README.md", "README.rst", "README"]
    statuses = {}
    for kind, names in files.items():
        for filename in names:
            url = prefix + p["sha"] + "/" + filename
            dest = cache / (key(p) + "-" + filename + ".json")
            status = read_file(url, dest)
            statuses[kind] = [status, filename]
            if status != "HTTP_404":
                break
    return statuses


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("census", type=Path)
    ap.add_argument("run", type=Path)
    ap.add_argument("stage", choices=["pilot", "validation", "population"])
    ap.add_argument("--hold-host", action="append", default=[])
    args = ap.parse_args()
    stopped_hosts.update(args.hold_host)
    site = Path(__file__).resolve().parents[1] / "web/src"
    records, candidates, _, pilot = roster(args.census, site)
    sample = selection(args.census, site)
    frame = args.run / "analysis/validation100.json"
    if not frame.exists():
        write(frame, sample)
    assert json.loads(frame.read_bytes()) == json.loads(json.dumps(sample))
    names = {
        "pilot": ["pilot-" + k for k in pilot],
        "validation": [p["package"] for p in sample],
        "population": list(candidates),
    }[args.stage]
    cache = args.run / "evidence/metadata"
    cache.mkdir(exist_ok=True)
    valid = {
        key(records[k]): records[k]
        for k in names
        if records[k]["id"] and re.fullmatch("[0-9a-f]{40}", records[k]["sha"])
    }
    todo = [
        r
        for k, r in valid.items()
        if r["repository"].startswith("https://github.com/")
        and not (cache / (k + ".json")).exists()
    ]
    for i in range(0, len(todo), 15):
        graph(todo[i : i + 15], cache)

    def fetch(p):
        return key(p), get_docs(p, cache)

    with ThreadPoolExecutor(3) as pool:
        status = dict(pool.map(fetch, valid.values()))
    write(args.run / f"validation/{args.stage}-metadata.json", status)
    print(
        args.stage,
        len(names),
        "names;",
        len(valid),
        "unique pinned revisions;",
        sum((cache / (k + ".json")).exists() for k in valid),
        "GitHub trees;",
        Counter(x.get("readme", ["NO_ROOT_MATCH"])[0] for x in status.values()),
    )


if __name__ == "__main__":
    main()
