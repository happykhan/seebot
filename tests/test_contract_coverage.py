from pathlib import Path

import pytest

from seebot.reporting import CURRENT_DATE, _contract_summary


@pytest.mark.parametrize(
    ("statuses", "expected"),
    [
        (["NOT_RUN"], "NOT_RUN"),
        (["PASS", "NOT_RUN"], "NOT_RUN"),
        (["FAIL", "NOT_RUN"], "FAIL"),
        (["PASS", "UNTESTABLE"], "UNTESTABLE"),
        (["ERROR", "PASS"], "ERROR"),
        (["NOT_APPLICABLE", "NOT_APPLICABLE"], "NOT_APPLICABLE"),
        (["PASS", "NOT_APPLICABLE"], "PASS"),
        (["PASS", "PASS"], "PASS"),
    ],
)
def test_zero_record_coverage(statuses: list[str], expected: str, tmp_path: Path) -> None:
    rows = [
        dict(
            result_kind="CONTRACT",
            snapshot_date=CURRENT_DATE,
            check_id="CLI-SEMANTICALLY-EMPTY-INPUT-001",
            probe_id=f"genometools-{index}",
            status=status,
            domain="robustness",
        )
        for index, status in enumerate(statuses)
    ]
    [contract] = _contract_summary(rows, tmp_path)
    assert contract["status"] == expected
    assert [probe["status"] for probe in contract["probes"]] == statuses
