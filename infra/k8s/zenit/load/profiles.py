"""Matriz E5.2d. Los intervalos se expresan en segundos de la hora original."""
from typing import NamedTuple


class Profile(NamedTuple):
    mode: str
    hour: int = 6
    hosts: int = 13
    start: int = 0
    seconds: int = 3600
    speed: int = 1

    def calendar(self, directory, manifest):
        from eval.load.timeline import plan
        stream, _, expected = plan(directory, manifest, self.mode, self.hour, self.hosts,
                                    5202, self.start, self.seconds)
        return stream, expected, self.seconds, self.speed


MATRIX = {
    "adjust": Profile("mixed", start=600, seconds=300),
    "apt": Profile("control"),
    "background": Profile("background"),
    "h6": Profile("mixed"),
    "h7": Profile("mixed", hour=7),
    "double": Profile("mixed", speed=2),
    "quad": Profile("mixed", speed=4),
    "copies": Profile("mixed", hosts=50),
}
BASE = ("adjust", "apt", "background", "h6", "h6", "h6", "h7")
EXTRA = ("double", "quad", "copies")
