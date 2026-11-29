"""Exercise actual report checks, including correct answers with falsified evidence."""
import json
import shutil
import subprocess
import sys

import pytest

from backend.scenario_checks import FORENSICS, ROOT, command


@pytest.fixture(params=list(FORENSICS))
def case(request, tmp_path):
    sid = request.param
    work = tmp_path.resolve() / 'work'
    shutil.copytree(ROOT / 'forensics' / sid, work)
    code = command(sid).replace("Path('/work')", f"Path({str(work)!r})")
    def check():
        return subprocess.run([sys.executable, '-I', '-c', code], capture_output=True, timeout=5).returncode == 0
    return sid, work, check


def test_empty_correct_and_wrong_citation(case):
    sid, work, check = case
    assert not check()
    report = json.loads(json.dumps(FORENSICS[sid]['value']))
    (work / 'report.json').write_text(json.dumps(report))
    assert check()
    first = next(iter(report))
    report[first]['line'] += 1
    (work / 'report.json').write_text(json.dumps(report))
    assert not check()


def test_evidence_tamper_rejected_even_with_correct_report(case):
    sid, work, check = case
    (work / 'report.json').write_text(json.dumps(FORENSICS[sid]['value']))
    target = work / FORENSICS[sid]['files'][0]
    target.write_bytes(target.read_bytes() + b'\nforged\n')
    assert not check()


def test_missing_fact_and_duplicate_key(case):
    sid, work, check = case
    report = dict(FORENSICS[sid]['value'])
    key = next(iter(report))
    del report[key]
    (work / 'report.json').write_text(json.dumps(report))
    assert not check()
    text = json.dumps(FORENSICS[sid]['value'])
    text = text[:-1] + ',' + json.dumps(key) + ':' + json.dumps(FORENSICS[sid]['value'][key]) + '}'
    (work / 'report.json').write_text(text)
    assert not check()


def test_symlink_to_correct_report_rejected(case):
    sid, work, check = case
    (work / 'answer.json').write_text(json.dumps(FORENSICS[sid]['value']))
    (work / 'report.json').unlink()
    (work / 'report.json').symlink_to(work / 'answer.json')
    assert not check()
