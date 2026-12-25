// 养成和存档。存档是一个普通对象，卡负责保管，这里只负责读和改。
import { rng } from './rng.js';
import { GEAR, ITEM } from './effects.js';
import { blank, need, makePerson, MAX_LEVEL } from './people.js';

export const SAVE_VERSION = 1;
export const fresh = () => ({ v: SAVE_VERSION, best: 0, people: {}, bag: {}, log: [] });

const num = (x, d = 0) => (Number.isFinite(+x) ? +x : d);
// 坏掉的、旧的、别人乱改过的存档，都先过一遍这里
export function readSave(raw) {
  const s = fresh();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
  s.best = Math.max(0, num(raw.best) | 0);
  for (const [name, p] of Object.entries(raw.people ?? {})) {
    if (!p || typeof p !== 'object') continue;
    s.people[name] = { ...blank(), lv: Math.max(1, Math.min(MAX_LEVEL, num(p.lv, 1) | 0)), exp: Math.max(0, num(p.exp)), core: ITEM[p.core]?.slot === 'core' ? p.core : null, coat: ITEM[p.coat]?.slot === 'coat' ? p.coat : null, restUntil: num(p.restUntil), nights: num(p.nights), downs: num(p.downs), merit: num(p.merit) };
  }
  for (const [id, n] of Object.entries(raw.bag ?? {})) if (ITEM[id] && num(n) > 0) s.bag[id] = num(n) | 0;
  if (Array.isArray(raw.log)) s.log = raw.log.slice(-30);
  return s;
}

export const roster = (list, save, day) => list.map(info => makePerson(info, save.people[info.名 ?? info.name], day));

// 换装备：从包里拿出来，旧的放回去
export function equip(save, name, id, slot = ITEM[id]?.slot) {
  if (!slot) return false;
  if (id && (!ITEM[id] || !save.bag[id])) return false;
  const p = (save.people[name] ??= blank()), old = p[slot];
  if (id) { if (--save.bag[id] <= 0) delete save.bag[id]; }
  if (old) save.bag[old] = (save.bag[old] ?? 0) + 1;
  p[slot] = id || null;
  return true;
}
// 好东西先给等级高的
export function autoEquip(save, names) {
  const order = [...names].sort((a, b) => (save.people[b]?.lv ?? 1) - (save.people[a]?.lv ?? 1) || (a < b ? -1 : 1));
  for (const slot of ['core', 'coat']) for (const name of order) {
    const now = ITEM[save.people[name]?.[slot]]?.tier ?? 0;
    const best = Object.keys(save.bag).map(id => ITEM[id]).filter(x => x.slot === slot && x.tier > now).sort((a, b) => b.tier - a.tier || (a.id < b.id ? -1 : 1))[0];
    if (best) equip(save, name, best.id);
  }
}

export const meritOf = p => { const s = p.body.stats; return s.dealt + s.healed * 1.5 + s.soaked * 1.1 + s.support * 58; };

// 打完一晚：记经验、掉东西、安排休养。返回这一晚的变化，给结算页看
export function settle(save, g, day) {
  const r = rng(`${g.seed}/${g.night}/loot`), first = g.won && g.night > save.best;
  const base = (g.won ? 62 + 15 * g.night : 26 + 7 * g.night) * (0.7 + 0.03 * g.lights) * (first ? 1.25 : 1);
  const out = { ups: [], loot: [], rest: [] };
  for (const p of g.people) {
    if (p.seat) continue;                       // 坐指挥席的不上场，不记养成
    const s = (save.people[p.name] ??= { ...blank(), lv: p.level });
    const fought = p.body.fought;
    s.exp += base * (fought ? 1 : p.resting || p.away ? 0.1 : 0.5);        // 没上场的也跟着长一半，换人用不吃亏
    const from = s.lv;
    while (s.lv < MAX_LEVEL && s.exp >= need(s.lv)) { s.exp -= need(s.lv); s.lv++; }
    s.exp = Math.round(s.exp);
    if (s.lv > from) out.ups.push({ name: p.name, from, to: s.lv });
    if (fought) { s.nights++; s.merit = Math.round(s.merit + meritOf(p)); }
    if (p.body.stats.downs) {
      const days = 1 + (p.body.stats.downs > 1 ? 1 : 0);
      s.downs += p.body.stats.downs; s.restUntil = day + 1 + days;
      out.rest.push({ name: p.name, days });
    }
  }
  const drops = g.won ? 1 + (r.next() < 0.3 ? 1 : 0) + (g.night % 5 === 0 ? 1 : 0) : r.next() < 0.35 ? 1 : 0;
  for (let i = 0; i < drops; i++) {
    const tier = r.weighted([[1, Math.max(1, 12 - g.night)], [2, 7], [3, Math.min(7, g.night * 0.35)]]);
    const item = r.pick(GEAR.filter(x => x.tier === tier));
    save.bag[item.id] = (save.bag[item.id] ?? 0) + 1; out.loot.push(item.id);
  }
  if (g.won) save.best = Math.max(save.best, g.night);
  save.log = [...save.log, { night: g.night, won: g.won, out: g.lightsMax - g.lights }].slice(-30);
  return out;
}
