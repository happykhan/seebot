"""Build the directory's maintenance records from the same evidence as Figures 1–5."""
import collections
import csv
import io
import json
import pathlib
import zipfile

web = pathlib.Path(__file__).resolve().parent
archive = zipfile.ZipFile(web / 'site/scale/maintenance.zip')


def rows(name):
    with archive.open(name + '.csv') as source:
        yield from csv.DictReader(io.TextIOWrapper(source))


def index(name):
    return {r['repoId']: r for r in rows(name)}


coverage = index('issue-coverage')
history = index('longitudinal-coverage')
policies = index('maintenance-final')
outcomes = collections.defaultdict(collections.Counter)
for row in rows('issue-sample'):
    outcomes[row['repoId']][row['day365']] += 1
markers = collections.defaultdict(dict)
for row in rows('handover'):
    markers[row['repoId']][row['indicator']] = row['marker']
annual = collections.defaultdict(lambda: [[0, 0] for _ in range(5)])
for row in rows('months'):
    if row['scope'] == 'paper':
        year = annual[row['repoId']][int(row['month']) // 12]
        year[0] += int(row['commits'])
        year[1] += int(row['replies'])

records = {}
for row in rows('repositories'):
    key = row['repoId']
    sample, hist, policy = coverage[key], history[key], policies[key]
    assert all(r['revision'] == row['revision'] for r in (sample, hist, policy))
    issues = [outcomes[key][k] for k in ('neither', 'replyOnly', 'both', 'closureOnly')]
    assert sum(issues) == int(sample['sampled'] or 0)
    assert len(markers[key]) == 5
    for name in json.loads(row['names']):
        assert name not in records
        records[name] = dict(
            repository=sample['repository'], revision=row['revision'],
            event=row['event'], date=row['latest'], source=row['eventURL'],
            publication=hist['publication'] if key in annual else '',
            pmid=hist['pmid'] if key in annual else '',
            years=[dict(commits=c, replies=r) for c,r in annual[key]] if key in annual else None,
            issues=issues if sum(issues) else None, status=sample['status'],
            handover=markers[key], statement=policy['forwardPolicy']
            if policy['screen']=='candidate' else 'unknown (no search hit)',
        )

assert len(records) == 1316 and len(coverage) == 1314 and len(annual) == 134
assert len(outcomes) == 1314 and sum(map(sum, (x.values() for x in outcomes.values()))) == 7902
(web / 'src/maintenanceRecords.json').write_text(json.dumps(records, sort_keys=True, separators=(',', ':')) + '\n')
