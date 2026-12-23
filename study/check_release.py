"""Verify every staged or deployed report against its frozen, local public source."""

import argparse
import gzip
import json
import re
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests
from collect_metadata import digest, timestamp, write
from reconcile import SITE


def main(run, live):
    target = SITE.parent / "dist"
    path = "releases/" + run.name + "/"
    url = "https://happykhan.github.io/seebot/"
    reports = json.loads(
        gzip.decompress((SITE.parent / "study-data" / (run.name + ".json.gz")).read_bytes())
    )
    names = {r["id"] for r in json.loads((SITE / "censusIndex.json").read_bytes())}
    assert names == reports.keys()
    private = json.loads((run / "private/manuscript.json").read_bytes())["id"].encode()
    forbidden = re.compile(
        rb"docs.google.com/document|/Users/|/well/|"
        rb"gh[pousr]_[a-zA-Z0-9]{30}|ya29\.|PRIVATE KEY-----"
        rb"|matching_july|july_url|authorized_user|refresh_token",
        re.I,
    )
    for file in target.rglob("*"):
        if file.is_file():
            assert file.suffix.lower() not in {
                ".pdf",
                ".docx",
                ".stderr",
                ".stdout",
                ".log",
                ".py",
                ".env",
            }
            data = file.read_bytes()
            assert private not in data and not forbidden.search(data), file.name
    sessions = threading.local()
    stop = threading.Event()

    def fetch(name):
        if not live:
            return (target / name).read_bytes()
        if stop.is_set():
            raise RuntimeError("Host collection suspended")
        if not hasattr(sessions, "client"):
            sessions.client = requests.Session()
        response = sessions.client.get(
            url + name, timeout=30, headers={"Cache-Control": "no-cache"}
        )
        if response.status_code in (429, 403):
            stop.set()
        response.raise_for_status()
        return response.content

    def validate(name):
        content = fetch(path + name + ".json")
        actual = json.loads(content)
        assert (
            actual == reports[name] and actual["package"] == name and actual["release"] == run.name
        ), name
        return name, digest(content)

    assert fetch(path + "evidence.zip") == (run / "public/evidence.zip").read_bytes()
    assert fetch("index.html") == (target / "index.html").read_bytes()
    with ThreadPoolExecutor(3) as pool:
        results = dict(pool.map(validate, sorted(names)))
    tag = "live" if live else "staged"
    record = dict(
        checked=timestamp(),
        reports=results,
        archive=digest((run / "public/evidence.zip").read_bytes()),
    )
    write(run / f"validation/{tag}-reports.json", record)
    print(
        tag,
        len(results),
        "complete report matches; index and archive identical;",
        record["archive"],
    )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    ap = argparse.ArgumentParser()
    ap.add_argument("run", type=Path)
    ap.add_argument("--live", action="store_true")
    args = ap.parse_args()
    main(args.run, args.live)
