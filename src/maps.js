import { key, line, around, center, dist } from './hex.js';

// 地图只写折点，路和高台自己长出来：
//   路    影子走过的格子，拦截位站这里。紧挨着核心的那一圈是门口，不能站人
//   高台  挨着两格以上的路，其他人站这里
// gates 是裂口。一个裂口出来几排影子，就写几排，每排是一串 [列, 行] 折点：第一个是裂口，最后一个是核心。
// 几排并着走，路就宽；几排挤进同一格，那里就是窄口。cut 是不要的高台。
export const MAPS = [
  { id: 'gate1', name: '一号口', w: 9, h: 11, note: '一条大路拐两个弯。中间那个弯是窄口，进出都得过。', cut: [],
    gates: [[
      [[0, 1], [6, 1], [7, 2], [7, 3], [7, 4], [6, 5], [1, 5], [1, 6], [1, 7], [2, 8], [7, 8]],
      [[0, 1], [1, 2], [6, 2], [6, 3], [6, 4], [2, 4], [1, 5], [1, 6], [1, 7], [6, 7], [7, 8]]]] },
  { id: 'twin', name: '双子廊', w: 9, h: 11, note: '两条走廊在大厅会合，再挤过核心门前的窄口。', cut: [],
    gates: [[
      [[1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [2, 6], [3, 6], [3, 7], [4, 8], [4, 9], [4, 10]],
      [[1, 0], [1, 1], [2, 2], [2, 3], [2, 4], [2, 5], [3, 5], [4, 6], [4, 7], [4, 8], [4, 9], [4, 10]]], [
      [[7, 0], [7, 1], [7, 2], [7, 3], [7, 4], [6, 5], [6, 6], [5, 6], [4, 7], [4, 8], [4, 9], [4, 10]],
      [[7, 0], [6, 1], [6, 2], [6, 3], [6, 4], [5, 5], [4, 5], [4, 6], [3, 7], [4, 8], [4, 9], [4, 10]]]] },
  { id: 'ring', name: '环形舱', w: 9, h: 11, note: '一个裂口，左右两边都能走。只堵一边，会绕路的全去另一边。', cut: [],
    gates: [[
      [[4, 0], [3, 1], [2, 1], [2, 2], [1, 2], [1, 3], [1, 4], [1, 5], [1, 6], [1, 7], [2, 8], [3, 8], [3, 9], [4, 10]],
      [[4, 0], [3, 1], [2, 1], [2, 2], [2, 3], [2, 4], [2, 5], [2, 6], [2, 7], [3, 8], [3, 9], [4, 10]],
      [[4, 0], [4, 1], [5, 1], [6, 2], [5, 3], [6, 4], [5, 5], [6, 6], [5, 7], [5, 8], [4, 9], [4, 10]],
      [[4, 0], [4, 1], [5, 1], [6, 2], [7, 2], [6, 3], [7, 4], [6, 5], [7, 6], [6, 7], [6, 8], [5, 8], [4, 9], [4, 10]]]] },
  { id: 'spine', name: '脊柱', w: 9, h: 11, note: '路短，三排宽，来得又快又散。拦不全，得靠高台。', cut: [],
    gates: [[
      [[4, 0], [3, 1], [3, 2], [2, 3], [2, 4], [2, 5], [3, 6], [3, 7], [4, 8], [4, 9], [4, 10]],
      [[4, 0], [4, 1], [4, 2], [3, 3], [3, 4], [3, 5], [4, 6], [4, 7], [4, 8], [4, 9], [4, 10]],
      [[4, 0], [4, 1], [5, 2], [4, 3], [4, 4], [4, 5], [5, 6], [5, 7], [5, 8], [4, 9], [4, 10]]]] },
  { id: 'three', name: '三岔口', w: 9, h: 11, note: '三个裂口，三条窄路，到核心门前的大厅才凑到一起。', cut: [],
    gates: [
      [[[0, 1], [1, 2], [1, 3], [1, 4], [1, 5], [2, 6], [3, 6], [3, 7], [3, 8], [3, 9], [4, 10]]],
      [[[4, 0], [4, 1], [4, 2], [4, 3], [4, 4], [4, 5], [4, 6], [4, 7], [4, 8], [4, 9], [4, 10]]],
      [[[7, 1], [7, 2], [6, 3], [7, 4], [6, 5], [6, 6], [5, 6], [5, 7], [5, 8], [4, 9], [4, 10]]]] },
];

const cache = new Map();
export function buildMap(id) {
  if (cache.has(id)) return cache.get(id);
  const def = MAPS.find(m => m.id === id) ?? MAPS[0];
  const lanes = def.gates.flat().map(points => {
    const cells = [];
    for (let i = 1; i < points.length; i++) for (const cell of line(points[i - 1], points[i]))
      if (!cells.length || key(cells[cells.length - 1]) !== key(cell)) cells.push(cell);
    return cells;
  });
  const tiles = new Map();
  lanes.forEach(lane => lane.forEach((cell, i) => {
    const kind = i === 0 ? 'rift' : i === lane.length - 1 ? 'core' : 'road';
    if (!tiles.has(key(cell)) || kind !== 'road') tiles.set(key(cell), { cell, kind });
  }));
  const cut = new Set(def.cut.map(key)), road = [...tiles.values()];
  for (let r = 0; r < def.h; r++) for (let c = 0; c < def.w - (r & 1); c++) {
    const k = key([c, r]);
    if (tiles.has(k) || cut.has(k)) continue;
    const touch = around([c, r]).filter(n => { const t = tiles.get(key(n)); return t && t.kind === 'road' && road.includes(t); }).length;
    if (touch >= 2) tiles.set(k, { cell: [c, r], kind: 'deck' });
  }
  let n = 0; const gates = def.gates.map(rows => rows.map(() => n++));       // 每个裂口有哪几排，写的是 lanes 里的序号
  const map = { id: def.id, name: def.name, note: def.note, w: def.w, h: def.h, lanes, gates, tiles, core: lanes[0][lanes[0].length - 1] };
  for (const t of tiles.values()) if (t.kind === 'road' && dist(t.cell, map.core) === 1) t.door = true;
  map.links = links(map);
  cache.set(id, map);
  return map;
}

// 路和路怎么连。自己那排的每一步算 1（见 dodge），顺着别人那排走一步算 1.9，横着换一排算 3.2。
// 所以影子会照自己那排走到跟前才拐，绕过去了再拐回来
function links(map) {
  const out = new Map(), open = c => { const t = map.tiles.get(key(c)); return t && t.kind !== 'deck' && t.kind !== 'rift'; };
  for (const t of map.tiles.values()) if (t.kind !== 'deck') out.set(key(t.cell), around(t.cell).filter(open).map(cell => ({ cell, cost: 3.2 })));
  for (const lane of map.lanes) for (let i = 1; i < lane.length; i++) out.get(key(lane[i - 1])).find(x => key(x.cell) === key(lane[i])).cost = 1.9;
  return out;
}

// 会绕路的影子走到 lane 的第 k 格，前面有人堵着（walls 是被堵的格子）。
// 能少撞几个人就换一条走，返回换好的整条路；绕不开、或者要多走六格以上，就返回 null，照原路走。
export function dodge(map, lane, k, walls) {
  const now = lane.slice(k + 1).filter(c => walls.has(key(c))).length;
  if (!now) return null;
  const own = new Map(lane.slice(k, -1).map((c, i) => [key(c), key(lane[k + i + 1])]));
  const start = key(lane[k]), end = key(map.core), best = new Map([[start, 0]]), from = new Map(), cells = new Map([[start, lane[k]]]), done = new Set();
  for (;;) {
    let at = null; for (const [id, v] of best) if (!done.has(id) && (at === null || v < best.get(at))) at = id;
    if (at === null || at === end) break;
    done.add(at);
    for (const { cell, cost } of map.links.get(at)) {
      const id = key(cell), v = best.get(at) + (own.get(at) === id ? 1 : cost) + (walls.has(id) ? 100 : 0);
      if (v < (best.get(id) ?? Infinity) - 1e-9) { best.set(id, v); from.set(id, at); cells.set(id, cell); }
    }
  }
  if (!from.has(end)) return null;
  const way = []; for (let id = end; id !== start; id = from.get(id)) way.unshift(cells.get(id));
  if (way.filter(c => walls.has(key(c))).length >= now || way.length > lane.length - 1 - k + 6) return null;
  return [...lane.slice(0, k + 1), ...way];
}

// 站位的时候画箭头用：每条路在哪一格撞上人（stop，没有就是 -1），会绕路的改走哪几格（way，没得绕就是 null）
export function flowOf(map, walls) {
  return map.lanes.map(lane => {
    const stop = lane.findIndex(c => walls.has(key(c))), whole = stop < 0 ? null : dodge(map, lane, 0, walls);
    if (!whole) return { lane, stop, way: null };
    // 只画从拐出去到绕过最后一个人的那一截，后面跟着大家走，不用再画。换到另一边去的，画头几格就看得懂
    let a = 0; while (key(whole[a + 1]) === key(lane[a + 1])) a++;
    const kept = new Set(whole.map(key)), man = lane.findLast(c => walls.has(key(c)) && !kept.has(key(c))) ?? lane[stop];
    let near = a; for (let i = a; i < whole.length; i++) if (dist(whole[i], man) <= dist(whole[near], man)) near = i;
    return { lane, stop, way: whole.slice(a, (dist(whole[near], man) <= 1 ? near + 2 : a + 6) + 1), whole };
  });
}

// 路上走了 d 格时的位置，画面用
export function along(lane, d) {
  const i = Math.max(0, Math.min(lane.length - 1, Math.floor(d))), j = Math.min(lane.length - 1, i + 1), t = Math.max(0, d) - i;
  const a = center(lane[i]), b = center(lane[j]);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
