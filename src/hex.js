// 六边形格子。坐标是 [列, 行]，奇数行往右错半格。相邻两格的中心距离正好是 1。
const cube = ([c, r]) => { const q = c - (r - (r & 1)) / 2; return [q, r, -q - r]; };
const fromCube = ([q, r]) => [q + (r - (r & 1)) / 2, r];

export const key = ([c, r]) => `${c},${r}`;
export const center = ([c, r]) => [c + (r & 1 ? 0.5 : 0), r * 0.8660254037844386];

export function dist(a, b) {
  const p = cube(a), q = cube(b);
  return Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2]));
}

export function around([c, r]) {
  const s = r & 1;
  return [[c - 1, r], [c + 1, r], [c - 1 + s, r - 1], [c + s, r - 1], [c - 1 + s, r + 1], [c + s, r + 1]];
}

// 两格之间的直线经过哪些格
export function line(a, b) {
  const n = dist(a, b), p = cube(a), q = cube(b), out = [];
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    const f = [0, 1, 2].map(k => p[k] + (q[k] - p[k]) * t + [1e-6, 2e-6, -3e-6][k]);
    const g = f.map(Math.round), d = g.map((v, k) => Math.abs(v - f[k]));
    if (d[0] > d[1] && d[0] > d[2]) g[0] = -g[1] - g[2];
    else if (d[1] > d[2]) g[1] = -g[0] - g[2];
    out.push(fromCube(g));
  }
  return out;
}
