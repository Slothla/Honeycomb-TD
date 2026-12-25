// 不带画面的入口。卡里的“跳过”用这一份：把同样的数据丢进来，直接拿战报。
import { Night } from './night.js';
import { autoRun } from './auto.js';
import { readSave, roster, settle, autoEquip } from './save.js';
import { makeReport } from './report.js';
import { DEMO } from './people.js';

// 卡递过来的东西可能缺胳膊少腿，先补齐
export function readOpen(raw) {
  const d = raw && typeof raw === 'object' ? raw : {}, int = (x, lo, hi, or) => { const n = Math.trunc(+x); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : or; };
  const save = readSave(d.存档);
  const list = Array.isArray(d.名单) && d.名单.length ? d.名单.filter(x => x && (x.名 || x.name)).slice(0, 200) : DEMO;
  const day = int(d.天, 0, 1e6, save.log.length + 1);
  return { id: String(d.局号 ?? `d${day}`), seed: int(d.种子, 0, 4294967295, 20261225) ^ Math.imul(day, 2654435761), day, night: int(d.夜, 1, 999, save.best + 1), energy: int(d.能量, 0, 3, 1), seat: d.指挥 ?? null, list, save, auto: d.模式 === '自动' };
}
export const openNight = o => {
  const people = roster(o.list, o.save, o.day);
  return new Night({ seed: o.seed >>> 0, night: o.night, energy: o.energy, people, seat: o.seat ?? people.find(p => p.seat)?.name });
};
export function closeNight(o, g, auto = false) {
  const change = settle(o.save, g, o.day);
  return { change, report: makeReport(g, { id: o.id, change, save: o.save, auto }) };
}
export function auto(raw) {
  const o = readOpen(raw);
  autoEquip(o.save, o.list.map(x => String(x.名 ?? x.name)));
  return closeNight(o, autoRun(openNight(o)), true).report;
}
export { Night, autoRun, autoEquip, readSave };
