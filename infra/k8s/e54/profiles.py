"""Tramos de tiempo de captura en segundos y multiplicador de velocidad."""
PROFILES = {
    "control": [(3600, 1)],
    "ramp": [(240, 1), (480, 2), (960, 4), (1920, 8)],
    "spike": [(900, 1), (480, 8), (2220, 1)],
    "steady": [(3600, 1)],
    "detector": [(3600, 1)],
    "node": [(3600, 1)],
    "bus": [(3600, 1)],
}
FAULTS = ("detector", "node", "bus")
APT = "SDWIN-200501225525"
BACKGROUND = "COMISET-20220706-06-R00"


def schedule(profile):
    stages = PROFILES[profile]

    def deadline(offset_us, speed):
        if speed != 1 or not 0 <= offset_us <= 3_600_000_000:
            raise ValueError("Fuera del calendario E5.4")
        elapsed = 0
        for seconds, factor in stages:
            span = seconds * 1_000_000
            if offset_us <= span:
                return elapsed + offset_us * 1000 // factor
            elapsed += span * 1000 // factor
            offset_us -= span
        raise ValueError("Calendario incompleto")

    return deadline


def duration(profile):
    return schedule(profile)(3_600_000_000, 1) // 10**9
