// 随机数。整套规则只准用这里的，不准用 Math.random，这样同一个种子永远打出同一场。
export function hash(text) {
  let h = 2166136261;
  for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function rng(seed) {
  let a = (typeof seed === 'number' ? seed : hash(seed)) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = n => Math.floor(next() * n);
  return {
    next, int,
    pick: list => list[int(list.length)],
    shuffle(list) {
      const out = [...list];
      for (let i = out.length; i > 1;) { const j = int(i--); [out[i], out[j]] = [out[j], out[i]]; }
      return out;
    },
    // 按权重抽一个：[[东西, 权重], …]
    weighted(pairs) {
      let roll = next() * pairs.reduce((sum, p) => sum + p[1], 0);
      for (const [item, w] of pairs) if ((roll -= w) < 0) return item;
      return pairs[pairs.length - 1][0];
    },
  };
}
