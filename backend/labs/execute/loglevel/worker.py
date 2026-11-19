from pathlib import Path
import logging
settings=dict(line.split('=',1) for line in Path('/work/logging.conf').read_text().splitlines() if line.strip())
logging.basicConfig(filename='/work/logs/worker.log',filemode='w',level=settings['LOG_LEVEL'],format='%(levelname)s %(message)s')
logging.info('Worker started')
logging.error('Queue unavailable: queue.internal:6379')
logging.shutdown()
print(Path('/work/logs/worker.log').read_text() or 'Worker exited with code 1. No log entries.')
raise SystemExit(1)
