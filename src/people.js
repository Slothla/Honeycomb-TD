// 人。卡把名单递过来，这里补齐兵种、特质、等级和装备。
import { hash, rng } from './rng.js';
import { ROLES, classOf, classesIn, CLASSES } from './classes.js';
import { TRAITS, TRAIT, ITEM } from './effects.js';

const ROLE_BY_NAME = Object.fromEntries(Object.entries(ROLES).map(([id, r]) => [r.name, id]));
export const MAX_LEVEL = 40;
export const need = lv => Math.round(40 + 16 * lv ** 1.3);      // 升下一级要多少经验

// 还在休养也能硬上，但是只有七成血，充能也慢
const HURT = { id: 'hurt', name: '带伤', say: '生命只有七成，充能慢两成', stat: o => { o.hp *= 0.7; o.feed -= 0.2; } };

export const blank = () => ({ lv: 1, exp: 0, core: null, coat: null, restUntil: 0, nights: 0, downs: 0, merit: 0 });

// info: { 名, 战位, 兵种, 特质, 座, 脸 }，除了名字都可以不写
export function makePerson(info, save, day) {
  const name = String(info.名 ?? info.name ?? '无名').slice(0, 24), r = rng(hash(name));
  const role = ROLE_BY_NAME[info.战位] ?? null;
  const seat = info.座 ?? (info.战位 && !role ? 'support' : null);          // 不上场的人只能坐指挥席
  const cls = CLASSES.find(c => c.id === info.兵种 || c.name === info.兵种) ?? (role ? r.pick(classesIn(role)) : r.pick(CLASSES));
  const trait = TRAITS.find(t => t.id === info.特质 || t.name === info.特质) ?? r.pick(TRAITS);
  const s = { ...blank(), ...(save ?? {}) };
  s.lv = Math.max(1, Math.min(MAX_LEVEL, s.lv | 0)); if (info.级 && !save) s.lv = Math.max(1, Math.min(MAX_LEVEL, info.级 | 0));
  const gear = [ITEM[s.core], ITEM[s.coat]].filter(Boolean);
  const resting = Math.max(0, (s.restUntil ?? 0) - day);
  return {
    name, seat, cls, trait, level: s.lv, save: s, gear, fx: [trait, ...gear, ...(resting ? [HURT] : [])], face: info.脸 ?? null,
    resting, away: info.状态 === '不在',
    body: { hpRate: 1, charge: 0, down: false, patched: false, fought: false, stats: { dealt: 0, healed: 0, soaked: 0, support: 0, kills: 0, casts: 0, downs: 0 } },
  };
}

export const canFight = p => !p.seat && !p.away;

// 单独打开网页时用的名单
export const DEMO = [
  { 名: 'Soba', 战位: '火力', 兵种: '连射', 特质: '话痨' }, { 名: 'Privett', 座: 'command' }, { 名: 'Veronica', 座: 'archive' }, { 名: 'Thorne', 战位: '拦截', 兵种: '盾卫', 特质: '护短' },
  { 名: 'Latch', 战位: '拦截', 兵种: '横扫' }, { 名: 'Tamsin', 战位: '恢复', 兵种: '修补' }, { 名: '朝仓', 战位: '火力', 兵种: '长狙' }, { 名: 'Ohm', 战位: '充能', 兵种: '电容' },
  { 名: 'Bettina', 战位: '拦截', 兵种: '收线' }, { 名: '鹭沼', 战位: '牵制', 兵种: '力场' }, { 名: 'Greta', 战位: '火力', 兵种: '爆破' }, { 名: 'Rivet', 战位: '火力', 兵种: '折光' },
  { 名: '真琴', 战位: '牵制', 兵种: '干扰' }, { 名: 'Hedda', 战位: '恢复', 兵种: '护持' }, { 名: 'Dimmer', 战位: '充能', 兵种: '信标' }, { 名: '椎名', 战位: '牵制', 兵种: '布网' },
  { 名: 'Copper', 战位: '拦截', 兵种: '盾卫' }, { 名: 'Odile', 战位: '火力', 兵种: '连射' },
];
export { TRAIT, classOf };
