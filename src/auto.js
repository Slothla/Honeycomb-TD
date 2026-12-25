// 自动模式。“跳过”和卡里的自动结算都靠它，也是新手的“自动布置”按钮。
import { dist, key } from './hex.js';
import { dodge } from './maps.js';
import { BOOST } from './effects.js';
import { canFight } from './people.js';

// 先把架子搭齐：两个拦截、两个火力、一个恢复。剩下的位置谁合适谁上，缺哪一行优先补哪一行
const FRAME = ['guard', 'fire', 'fire', 'mend', 'guard'], MOST = { guard: 3, fire: 4, mend: 2, field: 2, power: 2 };

// turns：轮着来。跳过的时候用，上得少的人先上，免得永远是那几个；玩家自己点“自动站位”就挑最强的
export function autoPlace(g, turns = false) {
  if (!['place', 'pick'].includes(g.phase)) return;
  g.spots.clear();
  const ready = p => p.level * p.body.hpRate - (turns ? 1.2 * p.save.nights : 0);
  const free = g.people.filter(p => canFight(p) && !p.body.down).sort((a, b) => !!a.resting - !!b.resting || ready(b) - ready(a) || (a.name < b.name ? -1 : 1));
  const lanes = g.field.lanes, tiles = [...g.field.tiles.values()], list = [], count = role => list.filter(p => p.cls.role === role).length;
  const take = p => { free.splice(free.indexOf(p), 1); list.push(p); };
  for (const role of FRAME) if (list.length < g.slots) { const p = free.find(x => x.cls.role === role); if (p) take(p); }
  while (list.length < g.slots && free.length) {
    const fit = free.filter(p => !p.resting && count(p.cls.role) < MOST[p.cls.role]), want = p => ready(p) + (count(p.cls.role) ? 0 : 2);
    take(fit.length ? fit.reduce((a, b) => (want(b) > want(a) ? b : a)) : free[0]);
  }

  // 拦截位：先看能拦下几排，再看旁边高台多不多，别太靠裂口也别贴着核心，最好绕不开
  const decks = tiles.filter(t => t.kind === 'deck'), roads = tiles.filter(t => t.kind === 'road' && !t.door);
  const used = new Set(), walls = [], has = (lane, cell) => lane.findIndex(c => key(c) === key(cell));
  const wallScore = cell => {
    let v = 0;
    for (const lane of lanes) {
      const i = has(lane, cell);
      if (i < 0) continue;
      v += walls.some(w => has(lane, w) >= 0) ? 3 : 12;
      v -= Math.abs(i / lane.length - 0.6) * 5;
      if (dodge(g.field, lane, 0, new Set([...walls, cell].map(key)))) v -= 2;
    }
    v = v / lanes.length + decks.filter(d => dist(d.cell, cell) <= 2).length * 0.3;
    for (const w of walls) v -= dist(w, cell) < 2 ? 0.6 : 0;
    return v;
  };
  for (const p of list.filter(x => x.cls.place === 'road')) {
    const best = roads.filter(t => !used.has(key(t.cell))).sort((a, b) => wallScore(b.cell) - wallScore(a.cell) || a.cell[1] - b.cell[1] || a.cell[0] - b.cell[0])[0];
    if (best) { used.add(key(best.cell)); walls.push(best.cell); g.place(p.name, best.cell); }
  }
  // 其他人：射程里的路越多越好，最好够得着拦截位
  const placed = [];
  const deckScore = (p, cell) => {
    const range = p.cls.range;
    let v = roads.filter(t => dist(t.cell, cell) <= range).length * 0.35;
    for (const w of walls) { const d = dist(w, cell); if (d <= range) v += p.cls.role === 'mend' ? 6 : 2.5; if (d <= 1) v -= p.cls.role === 'fire' ? 0.5 : 0; }
    if (p.cls.role === 'mend' || p.cls.role === 'power') v += placed.filter(c => dist(c, cell) <= range).length * (p.cls.role === 'power' ? 2 : 0.6);
    return v;
  };
  const rest = list.filter(x => x.cls.place === 'deck').sort((a, b) => (a.cls.role === 'power') - (b.cls.role === 'power') || (a.cls.role === 'mend') - (b.cls.role === 'mend'));
  for (const p of rest) {
    const best = decks.filter(t => !used.has(key(t.cell))).sort((a, b) => deckScore(p, b.cell) - deckScore(p, a.cell) || a.cell[1] - b.cell[1] || a.cell[0] - b.cell[0])[0];
    if (best) { used.add(key(best.cell)); placed.push(best.cell); g.place(p.name, best.cell); }
  }
}

export function autoPick(g) {
  if (!g.offer.length) return null;
  const id = [...g.offer].sort((a, b) => BOOST[b].fit(g) - BOOST[a].fit(g) || (a < b ? -1 : 1))[0];
  g.pick(id);
  return id;
}

// 一口气打完。中途接手也行：玩家打到一半点跳过，就从那一刻接着算。
export function autoRun(g, { keepPlaces = false } = {}) {
  if (g.battle) g.battle.quiet = true;
  if (g.phase === 'place' && !(keepPlaces && g.spots.size)) autoPlace(g, true);
  for (let guard = 0; g.phase !== 'done' && guard < 400000; guard++) {
    if (g.phase === 'pick') { autoPick(g); if (g.spots.size < g.slots) autoPlace(g, true); }
    if (g.phase !== 'fight') { if (!g.spots.size) { g.won = false; g.phase = 'done'; break; } g.startWave(); g.battle.quiet = true; }
    g.step();
  }
  return g;
}
