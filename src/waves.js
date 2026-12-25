// 每晚来什么。由种子和第几晚决定，所以同一晚谁打都是同一批。
import { rng } from './rng.js';
import { FOES } from './foes.js';
import { MAPS, buildMap } from './maps.js';

export const WAVES = 5;
const WEIGHT = [0.62, 0.8, 1, 1.14, 1.34];

export function planNight(seed, night) {
  const r = rng(`${seed}/${night}`);
  // 头三晚固定用好认路的，之后随便抽
  const map = night <= 3 ? MAPS[[0, 3, 1][night - 1]].id : r.pick(MAPS).id;
  const { gates, lanes } = buildMap(map);
  const pool = Object.entries(FOES).filter(([, f]) => !f.boss && f.from <= night).map(([id]) => id);
  const waves = [];
  for (let w = 0; w < WAVES; w++) {
    const list = [];
    let budget = (184 + 5.2 * Math.min(night, 60)) * WEIGHT[w] * (1 + 0.06 * (gates.length - 1));
    // 每波一到三种，第一波最简单
    const kinds = r.shuffle(pool).slice(0, Math.min(pool.length, w === 0 ? 1 : 1 + r.int(3)));
    if (w === 0) kinds[0] = night === 1 ? 'shade' : r.pick(['shade', 'swift', night > 1 ? 'swarm' : 'shade']);
    const boss = w === WAVES - 1 && night % 5 === 0;
    if (boss) { list.push({ t: 5, kind: 'maw', lane: r.int(lanes.length) }); budget *= 0.62; }
    // 一小队一小队地来。一队走同一个裂口，几排并着走
    let t = 1;
    while (budget > 0) {
      const kind = r.pick(kinds), cost = FOES[kind].cost, rows = r.pick(gates), turn = r.int(rows.length);
      const size = Math.max(1, Math.min(kind === 'swarm' ? 7 : kind === 'husk' || kind === 'spit' ? 2 : 4, Math.round(budget / cost)));
      const n = Math.max(1, r.int(size) + (kind === 'swarm' ? 3 : 1));
      for (let i = 0; i < n && budget > 0; i++) { list.push({ t: t + Math.floor(i / rows.length) * (kind === 'swarm' ? 0.6 : 1.1) + r.next() * 0.3, kind, lane: rows[(turn + i) % rows.length] }); budget -= cost; }
      t += 2.4 + r.next() * 2.4;
    }
    // 不管多少，都在三十秒左右出完，一波四十多秒
    const end = Math.max(...list.map(x => x.t)), k = 34 / end;
    waves.push(list.map(x => ({ ...x, t: +(x.t * k).toFixed(2) })).sort((a, b) => a.t - b.t));
  }
  return { map, waves };
}

export const census = list => Object.entries(list.reduce((n, x) => ({ ...n, [x.kind]: (n[x.kind] ?? 0) + 1 }), {})).map(([kind, n]) => ({ kind, n, name: FOES[kind].name }));
