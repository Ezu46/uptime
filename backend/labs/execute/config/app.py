import csv
from pathlib import Path

settings = dict(line.strip().split('=', 1) for line in Path('/work/app.conf').read_text().splitlines() if line.strip() and not line.lstrip().startswith('#'))
with open(settings['DATA_FILE'], newline='') as source:
    rows = list(csv.DictReader(source))
print(f'Loaded {len(rows)} records. OK')
