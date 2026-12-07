/* SVG path helpers for the section drawings */
export function band(x0: number, x1: number, top: (x: number) => number, bottom: (x: number) => number, step = 6) {
  const xs: number[] = [];
  for (let x = x0; x < x1; x += step) xs.push(x);
  xs.push(x1);
  const up = xs.map((x) => `${x.toFixed(1)} ${top(x).toFixed(1)}`);
  const down = [...xs].reverse().map((x) => `${x.toFixed(1)} ${bottom(x).toFixed(1)}`);
  return `M${up.join(' L')} L${down.join(' L')} Z`;
}
export function line(x0: number, x1: number, f: (x: number) => number, step = 6) {
  const pts: string[] = [];
  for (let x = x0; x <= x1; x += step) pts.push(`${x.toFixed(1)} ${f(x).toFixed(1)}`);
  pts.push(`${x1} ${f(x1).toFixed(1)}`);
  return 'M' + pts.join(' L');
}

function lengths(path: [number, number][]) {
  const cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  return cum;
}
export function pointAlong(path: [number, number][], t: number): [number, number] {
  const cum = lengths(path);
  const total = cum[cum.length - 1];
  if (total === 0) return path[0];
  const d = t * total;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < d) i++;
  const seg = cum[i] - cum[i - 1] || 1;
  const u = (d - cum[i - 1]) / seg;
  return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * u, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * u];
}
