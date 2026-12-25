import { key, line, around, center } from './hex.js';

// 地图只写折点，路和高台自己长出来：
//   路    裂口走到核心经过的格子，拦截位站这里
//   高台  挨着两格以上的路，其他人站这里
// lanes 每条写 [列, 行] 折点，第一个是裂口，最后一个是核心。cut 是不要的高台。
export const MAPS = [
  { id: 'gate1', name: '一号口', w: 9, h: 11, note: '一条路绕三个弯，最好认路的一张。',
    lanes: [[[6, 0], [7, 2], [1, 4], [1, 5], [6, 7], [6, 8], [3, 10]]], cut: [] },
  { id: 'twin', name: '双子廊', w: 9, h: 11, note: '两条走廊在中段会合，会合点就是命门。',
    lanes: [[[0, 0], [1, 3], [4, 5], [2, 8], [4, 10]], [[8, 0], [7, 3], [4, 5], [2, 8], [4, 10]]], cut: [] },
  { id: 'ring', name: '环形舱', w: 9, h: 11, note: '左右绕着同一个大舱走，中间的高台两边都够得着。',
    lanes: [[[4, 0], [1, 2], [1, 6], [4, 8], [4, 10]], [[4, 0], [7, 2], [7, 6], [4, 8], [4, 10]]], cut: [] },
  { id: 'spine', name: '脊柱', w: 9, h: 11, note: '路短，来得快，得在前面就拦住。',
    lanes: [[[4, 0], [4, 3], [2, 5], [5, 8], [4, 10]]], cut: [] },
  { id: 'three', name: '三岔口', w: 9, h: 11, note: '三个裂口，到了核心门前才并成一条。',
    lanes: [[[0, 1], [1, 5], [4, 8], [4, 10]], [[4, 0], [4, 4], [4, 8], [4, 10]], [[8, 1], [7, 5], [4, 8], [4, 10]]], cut: [] },
];

const cache = new Map();
export function buildMap(id) {
  if (cache.has(id)) return cache.get(id);
  const def = MAPS.find(m => m.id === id) ?? MAPS[0];
  const lanes = def.lanes.map(points => {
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
  const map = { id: def.id, name: def.name, note: def.note, w: def.w, h: def.h, lanes, tiles, core: lanes[0][lanes[0].length - 1] };
  cache.set(id, map);
  return map;
}

// 路上走了 d 格时的位置，画面用
export function along(lane, d) {
  const i = Math.max(0, Math.min(lane.length - 1, Math.floor(d))), j = Math.min(lane.length - 1, i + 1), t = Math.max(0, d) - i;
  const a = center(lane[i]), b = center(lane[j]);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
