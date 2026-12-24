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
days = (7, 30, 90, 180, 365)
outcomes = collections.defaultdict(lambda: [collections.Counter() for _ in days])
for row in rows('issue-sample'):
    for day, counts in zip(days, outcomes[row['repoId']]):
        counts[row[f'day{day}']] += 1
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
    series = [[counts[k] for k in ('neither', 'replyOnly', 'both', 'closureOnly')]
              for counts in outcomes[key]]
    assert all(sum(values) == int(sample['sampled'] or 0) for values in series)
    issues = series[-1]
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
            followUp=series if sum(issues) else None,
            handover=markers[key], statement=policy['forwardPolicy']
            if policy['screen']=='candidate' else 'unknown (no search hit)',
        )

assert len(records) == 1316 and len(coverage) == 1314 and len(annual) == 134
assert len(outcomes) == 1314
for i, row in enumerate(json.loads((web / 'src/maintenance.json').read_text())['panels'][2]['rows']):
    assert [sum(repo[i][k] for repo in outcomes.values()) for k in
            ('neither', 'replyOnly', 'both', 'closureOnly')] == list(map(int, row[1:5]))
(web / 'src/maintenanceRecords.json').write_text(json.dumps(records, sort_keys=True, separators=(',', ':')) + '\n')
