// 增益、特质、装备、指挥席。都是同一种东西：在固定的时机改一下数。
//
// stat(o, u, b, n)  改这个人的面板。o 是面板，u 是人，b 是战场，n 是叠了几层
// 其他时机：wave 每波开始 / kill 打倒影子 / down 有人断线 / hurt 受伤 / cast 放技能 / now 选中时立刻生效
// fit(night) 给自动模式用：这个增益现在有多值得选，1 是普通
import { dist } from './hex.js';

const near = (u, b, r) => b.units.filter(x => x !== u && !x.down && dist(x.at, u.at) <= r).length;
const count = (night, role) => night.fielded().filter(p => p.cls.role === role).length;

export const BOOSTS = [
  { id: 'heavy', name: '重弹头', max: 3, say: '实弹伤害提高 18%', stat: (o, u, b, n) => { if (u.cls.dmg === 'solid') o.atk *= 1 + 0.18 * n; }, fit: g => 0.6 + 0.25 * g.fielded().filter(p => p.cls.dmg === 'solid').length },
  { id: 'pulse', name: '高频脉冲', max: 3, say: '脉冲伤害提高 25%', stat: (o, u, b, n) => { if (u.cls.dmg === 'pulse') o.atk *= 1 + 0.25 * n; }, fit: g => 0.4 + 0.22 * g.fielded().filter(p => p.cls.dmg === 'pulse').length },
  { id: 'reach', name: '长线', max: 1, say: '火力位射程加一', stat: (o, u) => { if (u.cls.role === 'fire') o.range += 1; }, fit: g => 0.7 + 0.35 * count(g, 'fire') },
  { id: 'wide', name: '广域', max: 1, say: '牵制、恢复、充能位射程加一', stat: (o, u) => { if (['field', 'mend', 'power'].includes(u.cls.role)) o.range += 1; }, fit: g => 0.5 + 0.3 * (count(g, 'field') + count(g, 'mend') + count(g, 'power')) },
  { id: 'plate', name: '加厚装甲', max: 2, say: '拦截位装甲加 14，生命提高 18%', stat: (o, u, b, n) => { if (u.cls.role === 'guard') { o.def += 14 * n; o.hp *= 1 + 0.18 * n; } }, fit: g => 0.6 + 0.45 * count(g, 'guard') },
  { id: 'grip', name: '多一只手', max: 1, say: '拦截位多挡一个', stat: (o, u) => { if (u.cls.role === 'guard') o.block += 1; }, fit: g => 0.6 + 0.4 * count(g, 'guard') },
  { id: 'warm', name: '预热', max: 2, say: '每波开始，全员技能先充三成', wave: (b, n) => b.units.forEach(u => { if (!u.down) u.charge += u.cls.skill.need * 0.3 * n; }), fit: () => 1.3 },
  { id: 'flow', name: '通畅', max: 3, say: '充能速度提高 20%', stat: (o, u, b, n) => { o.feed += 0.2 * n; }, fit: () => 1.35 },
  { id: 'echo', name: '回声', max: 1, say: '放完技能，返还两成五充能', cast: (u) => { u.charge += u.cls.skill.need * 0.25; }, fit: () => 1.3 },
  { id: 'reap', name: '收割', max: 2, say: '每打倒一个影子，回 1.2 秒充能', kill: (u, f, b, n) => { if (u) u.charge += 1.2 * n; }, fit: g => 0.6 + 0.2 * count(g, 'fire') },
  { id: 'burst', name: '反冲', max: 1, say: '有人断线时，两格内的影子受到重创并定住两秒', down: (u, b) => b.foes.forEach(f => { if (!f.gone && dist(b.tileOf(f), u.at) <= 2) { b.strike(null, f, 700 * b.power, 'pulse'); f.stun = Math.max(f.stun, 2); } }), fit: () => 0.6 },
  { id: 'thorn', name: '回弹', max: 2, say: '拦截位挨打时，把三成五伤害弹回去', hurt: (u, f, dmg, b, n) => { if (f && u.cls.role === 'guard') b.strike(u, f, dmg * 0.35 * n + 20, 'pulse'); }, fit: g => 0.4 + 0.35 * count(g, 'guard') },
  { id: 'gauze', name: '双份纱布', max: 2, say: '修补量和护盾提高 30%', stat: (o, u, b, n) => { o.heal *= 1 + 0.3 * n; o.shield *= 1 + 0.3 * n; }, fit: g => 0.2 + 0.7 * count(g, 'mend') },
  { id: 'breath', name: '深呼吸', max: 1, say: '波次之间多恢复三成五生命', rest: 0.35, fit: () => 0.9 },
  { id: 'tar', name: '黏地板', max: 2, say: '影子走得慢 12%', foe: (f, b, n) => { f.haste *= 1 - 0.12 * n; }, fit: () => 1.4 },
  { id: 'rush', name: '开门红', max: 2, say: '每波前十秒，全员攻击提高 35%', stat: (o, u, b, n) => { if (b.waveTime < 10) o.atk *= 1 + 0.35 * n; }, fit: () => 0.9 },
  { id: 'door', name: '守门', max: 2, say: '离核心四格以内的影子，受到的伤害提高 28%', foe: (f, b, n) => { if (f.left <= 4) f.vuln *= 1 + 0.28 * n; }, fit: () => 1 },
  { id: 'cold', name: '低温', max: 1, say: '被减速或定住的影子，受到的伤害提高 25%', foe: (f) => { if (f.slowed || f.stun > 0) f.vuln *= 1.25; }, fit: g => 0.3 + 0.8 * count(g, 'field') },
  { id: 'solo', name: '单兵', max: 1, say: '身边一格没有队友的人，攻击提高 30%', stat: (o, u, b) => { if (!near(u, b, 1)) o.atk *= 1.3; }, fit: () => 1 },
  { id: 'tight', name: '抱团', max: 1, say: '每有一个紧挨着的队友，攻击提高 9%', stat: (o, u, b) => { o.atk *= 1 + 0.09 * near(u, b, 1); }, fit: () => 0.9 },
  { id: 'bright', name: '亮堂', max: 1, say: '灯一盏没灭时，全员攻速提高 18%', stat: (o, u, b) => { if (b.lights >= b.lightsMax) o.gap /= 1.18; }, fit: g => (g.lights >= g.lightsMax ? 1.5 : 0.1) },
  { id: 'crack', name: '破壳', max: 2, say: '攻击有两成几率无视装甲和抗扰', pierce: 0.2, fit: () => 1.1 },
  { id: 'patch', name: '应急修补', max: 1, say: '每人每晚第一次血量低于三成时，立刻回四成', hurt: (u, f, dmg, b) => { if (!u.patched && !u.down && u.hp < u.now.hp * 0.3) { u.patched = true; b.mend(null, u, u.now.hp * 0.4); } }, fit: () => 1.1 },
  { id: 'lamp', name: '备用灯', max: 3, say: '马上亮回两盏灯', now: g => { g.lights = Math.min(g.lightsMax, g.lights + 2); }, when: g => g.lights < g.lightsMax, fit: g => 0.4 + 0.45 * (g.lightsMax - g.lights) },
  { id: 'spare', name: '备用机体', max: 2, say: '让一个断线的人重新上线，半血', now: g => { const p = g.people.find(x => x.body.down); if (p) { p.body.down = false; p.body.hpRate = 0.5; } }, when: g => g.people.some(x => x.body.down), fit: () => 2.4 },
];

export const TRAITS = [
  { id: 'owl', name: '夜猫子', say: '第三波以后攻速提高 15%', stat: (o, u, b) => { if (b.wave >= 2) o.gap /= 1.15; } },
  { id: 'lampkeeper', name: '看灯的', say: '灯全亮时攻击提高 15%', stat: (o, u, b) => { if (b.lights >= b.lightsMax) o.atk *= 1.15; } },
  { id: 'loner', name: '独来独往', say: '身边一格没人时攻击提高 20%', stat: (o, u, b) => { if (!near(u, b, 1)) o.atk *= 1.2; } },
  { id: 'chatty', name: '话痨', say: '身边每有一个人，充能快 7%', stat: (o, u, b) => { o.feed += 0.07 * near(u, b, 1); } },
  { id: 'slowburn', name: '慢热', say: '每波过了十五秒，攻击提高 25%', stat: (o, u, b) => { if (b.waveTime > 15) o.atk *= 1.25; } },
  { id: 'eager', name: '抢跑', say: '每波前十秒攻速提高 30%', stat: (o, u, b) => { if (b.waveTime < 10) o.gap /= 1.3; } },
  { id: 'homebody', name: '恋家', say: '离核心四格以内，受到的伤害减少 20%', stat: (o, u, b) => { if (dist(u.at, b.map.core) <= 4) o.take *= 0.8; } },
  { id: 'cornered', name: '越急越准', say: '血量低于一半时攻击提高 30%', stat: (o, u) => { if (u.hp < u.now.hp * 0.5) o.atk *= 1.3; } },
  { id: 'sturdy', name: '皮实', say: '生命提高 15%', stat: o => { o.hp *= 1.15; } },
  { id: 'nimble', name: '手快', say: '攻速提高 9%', stat: o => { o.gap /= 1.09; } },
  { id: 'greedy', name: '抢人头', say: '自己打倒影子，回 1.5 秒充能', kill: (u) => { u.charge += 1.5; } },
  { id: 'guardian', name: '护短', say: '有人断线时，自己的技能立刻充满', down: (u, b, n, me) => { if (me && me !== u) me.charge = Math.max(me.charge, me.cls.skill.need); } },
  { id: 'saver', name: '攒着用', say: '技能充得慢一成，持续多三秒', stat: o => { o.feed -= 0.1; o.last += 3; } },
  { id: 'sharp', name: '眼尖', say: '射程里的隐影会现形', reveal: true },
];

export const GEAR = [
  { id: 'core1', slot: 'core', tier: 1, name: '旧电芯', say: '充能快 8%', stat: o => { o.feed += 0.08; } },
  { id: 'core2', slot: 'core', tier: 2, name: '双路电芯', say: '充能快 15%', stat: o => { o.feed += 0.15; } },
  { id: 'core3', slot: 'core', tier: 3, name: '日冕电芯', say: '充能快 22%，攻击提高 8%', stat: o => { o.feed += 0.22; o.atk *= 1.08; } },
  { id: 'lens1', slot: 'core', tier: 1, name: '磨花的镜片', say: '攻击提高 7%', stat: o => { o.atk *= 1.07; } },
  { id: 'lens2', slot: 'core', tier: 2, name: '校准镜片', say: '攻击提高 13%', stat: o => { o.atk *= 1.13; } },
  { id: 'lens3', slot: 'core', tier: 3, name: '极昼镜片', say: '攻击提高 18%，攻速提高 6%', stat: o => { o.atk *= 1.18; o.gap /= 1.06; } },
  { id: 'coil2', slot: 'core', tier: 2, name: '快门线圈', say: '攻速提高 11%', stat: o => { o.gap /= 1.11; } },
  { id: 'gauze2', slot: 'core', tier: 2, name: '备用纱布', say: '修补量和护盾提高 18%', stat: o => { o.heal *= 1.18; o.shield *= 1.18; } },
  { id: 'coat1', slot: 'coat', tier: 1, name: '工装外套', say: '生命提高 8%', stat: o => { o.hp *= 1.08; } },
  { id: 'coat2', slot: 'coat', tier: 2, name: '夹层外套', say: '生命提高 14%，装甲加 5', stat: o => { o.hp *= 1.14; o.def += 5; } },
  { id: 'coat3', slot: 'coat', tier: 3, name: '长明外套', say: '生命提高 20%，装甲加 9', stat: o => { o.hp *= 1.2; o.def += 9; } },
  { id: 'mesh2', slot: 'coat', tier: 2, name: '屏蔽网', say: '抗扰加 18', stat: o => { o.res += 18; } },
  { id: 'boots2', slot: 'coat', tier: 2, name: '钉底靴', say: '受到的伤害减少 9%', stat: o => { o.take *= 0.91; } },
];

// 坐指挥席的人不上场。谁坐都行，会这几样的人效果特别。
export const SEATS = {
  command: { name: '点名', say: '每波开始，全员技能先充一成五', wave: b => b.units.forEach(u => { if (!u.down) u.charge += u.cls.skill.need * 0.15; }) },
  archive: { name: '翻旧账', say: '三选一变成四选一', choices: 1 },
  support: { name: '送宵夜', say: '波次之间多恢复一成五生命', rest: 0.15 },
  field: { name: '盯着', say: '全员受到的伤害减少 5%', stat: o => { o.take *= 0.95; } },
};

const index = list => Object.fromEntries(list.map(x => [x.id, x]));
export const BOOST = index(BOOSTS), TRAIT = index(TRAITS), ITEM = index(GEAR);
