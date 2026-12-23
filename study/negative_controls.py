"""Bounded software error-message screens, with no biological records or valid jobs.

Only on a compute allocation. The only files supplied to a program are empty,
punctuation, or a JSON object. No user-supplied execution arguments, pipelines,
valid examples, complementary data files, remote paths or network access.
"""

import datetime
import hashlib
import json
import os
import resource
import subprocess
from pathlib import Path

CONTROLS = {
    "missing_input": None,
    "empty_input": b"",
    "malformed_input": b"!!!\t[[[\n@@@\t:::",
    "wrong_format": b'{"software_check":true}\n',
}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def probe(task, out, env, case, command):
    assert case in CONTROLS
    assert command[0] == task["primary"]
    assert command.count("{input}") == 1
    assert all("/" not in a and "\\" not in a and "\n" not in a for a in command)
    executable = env / "bin" / task["primary"]
    assert executable.resolve().is_relative_to(env)
    assert sha(executable) == task["binary"]
    args = [
        "/usr/bin/bwrap",
        "--unshare-all",
        "--unshare-net",
        "--new-session",
        "--die-with-parent",
        "--ro-bind",
        "/usr",
        "/usr",
        "--symlink",
        "usr/bin",
        "/bin",
        "--symlink",
        "usr/lib64",
        "/lib64",
        "--symlink",
        "usr/lib",
        "/lib",
        "--dev",
        "/dev",
        "--proc",
        "/proc",
        "--tmpfs",
        "/tmp",
        "--dir",
        "/tmp/home",
        "--dir",
        "/tmp/run",
        "--chdir",
        "/tmp/run",
        "--ro-bind",
        str(env),
        str(env),
    ]
    for name in ["ld.so.cache", "localtime", "nsswitch.conf", "alternatives", "fonts"]:
        path = "/etc/" + name
        if os.path.exists(path):
            args.extend(["--ro-bind", path, path])
    clean = dict(
        HOME="/tmp/home",
        PATH=str(env / "bin") + ":/usr/bin:/bin",
        LC_ALL="C.UTF-8",
        CONDA_PREFIX=str(env),
        PYTHONDONTWRITEBYTECODE="1",
        TMPDIR="/tmp",
        OMP_NUM_THREADS="1",
        OPENBLAS_NUM_THREADS="1",
        MKL_NUM_THREADS="1",
    )
    target = "/tmp/input.json" if case == "wrong_format" else "/tmp/input.dat"
    if CONTROLS[case] is not None:
        path = out / (case + ".input")
        path.write_bytes(CONTROLS[case])
        args.extend(["--ro-bind", str(path), target])
    subprocess.run(
        args
        + [
            "/usr/bin/python3.11",
            "-c",
            'import socket; assert {n for _,n in socket.if_nameindex()} <= {"lo"}',
        ],
        timeout=15,
        env=clean,
        check=True,
    )
    stdout, stderr = [out / (case + "." + s) for s in ("stdout", "stderr")]
    started = datetime.datetime.now(datetime.UTC).isoformat()
    with stdout.open("xb") as a, stderr.open("xb") as b:
        try:
            result = subprocess.run(
                args + [str(executable), *[target if a == "{input}" else a for a in command[1:]]],
                stdin=subprocess.DEVNULL,
                stdout=a,
                stderr=b,
                env=clean,
                timeout=30,
            )
            code = result.returncode
        except subprocess.TimeoutExpired:
            code = None
    return dict(
        case=case,
        started=started,
        exit=code,
        stdout=sha(stdout),
        stderr=sha(stderr),
        sizes=[stdout.stat().st_size, stderr.stat().st_size],
    )


def main():
    if not __debug__:
        raise RuntimeError("Assertions required")
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_FSIZE, (2**20, 2**20))
    root = Path(__file__).resolve().parent
    plan = root / "negative-plan.json"
    task = json.loads(plan.read_bytes())[int(os.environ["SLURM_ARRAY_TASK_ID"])]
    key = task["name"]
    folders = list(root.parent.glob("seebot-hpc-*/current/work/environments/" + key))
    assert len(folders) <= 1
    folder = folders[0] if folders else root / "env" / key
    assert sha(folder / "pixi.lock") == task["lock"]
    env = folder / ".pixi/envs/default"
    meta = json.loads(
        (env / "conda-meta" / f"{key}-{task['version']}-{task['build']}.json").read_bytes()
    )
    assert meta["sha256"] == task["artifact"] and "bin/" + task["primary"] in meta["files"]
    out = root / ("negative-" + os.environ["SLURM_ARRAY_JOB_ID"]) / key
    out.mkdir(parents=True, exist_ok=False)
    observations = [probe(task, out, env, k, c) for k, c in task["controls"].items()]
    (out / "record.json").write_text(
        json.dumps(
            dict(
                project=key,
                run=os.environ["SLURM_JOB_ID"],
                script=sha(Path(__file__)),
                plan=sha(plan),
                artifact=task["artifact"],
                observations=observations,
            )
        )
    )


if __name__ == "__main__":
    main()
