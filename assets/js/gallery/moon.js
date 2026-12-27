// Mean lunar cycle from the 2026-12-09 new moon (00:52 UTC).
// https://eclipse.gsfc.nasa.gov/phase/phases2001.html
// The projected terminator is a half ellipse, changing side at each quarter.
export function moonPath(x, y, radius) {
  const cycle = (Date.now() - Date.UTC(2026, 11, 9, 0, 52)) / (29.530588853 * 86400000);
  const angle = cycle * 2 * Math.PI;
  const cosine = Math.cos(angle);
  const half = Math.PI / 2;
  const waxing = Math.sin(angle) >= 0;
  const path = new Path2D();
  path.arc(x, y, radius, -half, half, !waxing);
  path.ellipse(x, y, Math.abs(cosine) * radius, radius, 0, half, -half, (cosine > 0) === waxing);
  path.closePath();
  return { path, light: (1 - cosine) / 2 };
}
