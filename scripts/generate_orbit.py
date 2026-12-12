"""Draw a restrained three-part signal orbit for the shared site background."""

from math import cos, pi, sin
from pathlib import Path


SAMPLES = 1100
ELEMENTS = 14
CENTER = 400
STEPS = ((-38, "pine"), (-4, "iris"), (29, "rose"))


def orbit(steering: float, scale: float = 1.0) -> str:
    angle = steering * pi / 180
    points = []
    for index in range(SAMPLES + 1):
        theta = -pi + 2 * pi * index / SAMPLES
        phase = pi * (sin(theta) - sin(angle))
        denominator = ELEMENTS * sin(phase / 2)
        amplitude = (
            1.0
            if abs(denominator) < 1e-10
            else abs(sin(ELEMENTS * phase / 2) / denominator)
        )
        radius = 70 + 285 * min(amplitude, 1.0) ** 0.55 * scale
        # A small rotation gives the composition an oblique, less diagrammatic axis.
        direction = theta - 0.24
        points.append(
            f"{CENTER + radius * cos(direction):.1f},"
            f"{CENTER + radius * sin(direction):.1f}"
        )
    return "M" + " L".join(points) + " Z"


def main() -> None:
    paths = []
    for steering, color in STEPS:
        for n, scale in enumerate((1.0, 0.92, 0.83)):
            paths.append(f'<path id="{color}{n}" pathLength="1" d="{orbit(steering, scale)}"/>')
    svg = '<svg xmlns="http://www.w3.org/2000/svg"><defs>\n' + "\n".join(paths) + "\n</defs></svg>\n"
    output = Path(__file__).resolve().parents[1] / "assets/orbit.svg"
    output.write_text(svg)


if __name__ == "__main__":
    main()
