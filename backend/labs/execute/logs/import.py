import csv
from pathlib import Path

settings = dict(line.strip().split('=', 1) for line in Path('/work/import.conf').read_text().splitlines() if line.strip() and not line.lstrip().startswith('#'))
delimiter = {'comma': ',', 'semicolon': ';'}[settings['delimiter']]
with open('/work/input.csv', newline='') as source:
    rows = list(csv.reader(source, delimiter=delimiter))
if any(len(row) != 3 for row in rows):
    message = 'ERROR expected 3 columns, got 1\nINFO input sample: id;name;value\n'
    with open('/work/logs/import.log', 'a') as log:
        log.write(message)
    print('Import failed: unexpected column count. See /work/logs/import.log')
    raise SystemExit(1)
print(f'Imported {len(rows)-1} rows. 0 errors.')
