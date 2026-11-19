"""Bounded PTY output transcript; never records hidden keyboard input."""
import re
from dataclasses import dataclass

LIMIT = 48_000
ANSI = re.compile(r'\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-?]*[ -/]*[@-~]|\x1b[=>]')
CONTROLS = re.compile(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]')


@dataclass
class Transcript:
    raw: str = ''
    truncated: bool = False

    def append(self, text: str) -> None:
        self.raw += text
        if len(self.raw) > LIMIT:
            self.truncated = True
            self.raw = self.raw[-LIMIT:]

    def snapshot(self) -> dict:
        text = ANSI.sub('', self.raw).replace('\r\n', '\n').replace('\r', '\n')
        text = CONTROLS.sub('', text)
        return {'text': text, 'truncated': self.truncated,
                'capture': 'PTY output including echoed commands; not an authoritative command log',
                'limitCharacters': LIMIT}
