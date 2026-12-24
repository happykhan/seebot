"""Offline wording screen. Only read the original, hash-verified help streams."""
import csv
import hashlib
import io
import json
import re
import sys
import zipfile
from pathlib import Path

web = Path(__file__).resolve().parent
scale = web / "site/scale"
patterns = {
    "usage_heading": r"^\s*(?:usage|synopsis)\b",
    "options_heading": r"^\s*(?:options|optional arguments|parameters)\s*:?\s*$",
    "example_heading": r"^\s*(?:usage\s+)?examples?\s*(?::|$)",
    "default_marker": r"\bdefaults?\b",
    "url": r"https?://[a-z0-9]",
    "citation_marker": r"\b(?:cite|citation|citing)\b",
    "input_marker": r"\binput\b",
    "output_marker": r"\boutput\b",
    "quiet_switch": r"(?<!\w)--quiet\b",
    "verbose_switch": r"(?<!\w)--verbose\b",
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def screen(run):
    originals = run.parents[1] / "refresh-20261223/run-38451803"
    folders = {digest(p.read_bytes()): p.parent for p in (run / "extension").glob("*/*/record.json")}
    prior = {r["project"]: r for r in json.loads((web / "src/verifiedCommands.json").read_text())}
    results = []
    with zipfile.ZipFile(scale / "usability.zip") as z:
        for a in csv.DictReader(io.TextIOWrapper(z.open("attempts.csv"))):
            if a["scenario"] != "help" or a["phase"] not in ("original", "runtime14"):
                continue
            name = a["package"]
            folder = originals / name if a["phase"] == "original" else folders[a["recordSHA"]]
            assert digest((folder / "record.json").read_bytes()) == a["recordSHA"]
            streams = []
            for side in ("stdout", "stderr"):
                raw = (folder / f"help.{side}").read_bytes()
                assert digest(raw) == a[side + "SHA"] and len(raw) == int(a[side + "Bytes"])
                streams.append(raw)
            data = b"\n".join(streams)
            text = re.sub(r"\x1b\[[0-9;]*m", "", data.decode(errors="replace"))
            status = a["status"]
            if status == "OBSERVED" and (a["helpMarker"] != "True" or "\ufffd" in text):
                status = "UNTESTABLE"
            flags = {k: bool(re.search(v, text, re.I | re.M)) if status == "OBSERVED" else None
                     for k, v in patterns.items()}
            warning = bool(re.search(rb"(?:Pending)?DeprecationWarning\b", data)) if a["status"] == "OBSERVED" else None
            if a["phase"] == "original" and status == "OBSERVED":
                assert flags == prior[name]["markers"]
            results.append(dict(package=name, artifact=a["artifact"], recordSHA=a["recordSHA"],
                                status=status, deprecation=warning, **flags))
    print(len(results), "original help attempts;", sum(r["status"] == "OBSERVED" for r in results), "screened")
    with (scale / "help-markers.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=results[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(results)


if __name__ == "__main__":
    screen(Path(sys.argv[1]).resolve())
