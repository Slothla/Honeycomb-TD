// 从数据生成说明表，改了数字重新跑一次就行：node tools/docs.mjs
import { writeFileSync } from 'node:fs';
import { CLASSES, ROLES, classesIn } from '../src/classes.js';
import { FOES } from '../src/foes.js';
import { BOOSTS, TRAITS, GEAR, SEATS } from '../src/effects.js';
const place = { road: '路上', deck: '高台' }, dmg = { solid: '实弹', pulse: '脉冲', heal: '不打人' };
let t = `# 兵种表

给角色设计和立绘用。这份是从 \`src/\` 里的数据生成的，别直接改这里：改 \`src/classes.js\`，再跑 \`node tools/docs.mjs\`。

两种伤害：**实弹**会被装甲减掉一截，**脉冲**按抗扰的百分比打折。壳影装甲厚，要用脉冲；蚀影抗扰高，要用实弹。

`;
for (const [id, r] of Object.entries(ROLES)) {
  t += `## ${r.name}（${r.dept}）\n\n${r.job}。\n\n| 兵种 | 站哪 | 打法 | 技能 | 克 | 怕 | 立绘里该有的 |\n|---|---|---|---|---|---|---|\n`;
  for (const c of classesIn(id)) t += `| **${c.name}** | ${place[c.place]}，射程 ${c.range}${c.block ? `，挡 ${c.block} 个` : ''} | ${c.say}（${dmg[c.dmg]}） | **${c.skill.name}**：${c.skill.say} | ${c.good} | ${c.bad} | ${c.prop} |\n`;
  t += '\n';
}
t += `## 数值\n\n一级时的面板。每升一级，生命、攻击、修补加 6%。\n\n| 兵种 | 生命 | 攻击 | 修补 | 装甲 | 抗扰 | 几秒一下 | 技能几秒充满 |\n|---|---|---|---|---|---|---|---|\n`;
for (const c of CLASSES) t += `| ${c.name} | ${c.hp} | ${c.atk || ''} | ${c.heal ?? ''} | ${c.def} | ${c.res} | ${c.gap} | ${c.skill.need} |\n`;
t += `\n## 影子\n\n| 名字 | 第几晚开始来 | 特点 | 溜进来灭几盏灯 |\n|---|---|---|---|\n`;
for (const f of Object.values(FOES)) t += `| ${f.name} | ${f.boss ? '逢五' : f.from} | ${f.say} | ${f.out} |\n`;
t += `\n## 特质\n\n每个人一条，跟性格走。卡里可以指定，不指定就按名字固定抽一条。\n\n| 特质 | 效果 |\n|---|---|\n`;
for (const x of TRAITS) t += `| ${x.name} | ${x.say} |\n`;
t += `\n## 指挥席\n\n不上场的人坐这里。\n\n| 座 | 写法 | 效果 |\n|---|---|---|\n`;
for (const [id, s] of Object.entries(SEATS)) t += `| ${s.name} | \`${id}\` | ${s.say} |\n`;
t += `\n## 三选一\n\n每波之间选一个，打完这一晚清零。\n\n| 增益 | 效果 | 最多叠 |\n|---|---|---|\n`;
for (const b of BOOSTS) t += `| ${b.name} | ${b.say} | ${b.max} |\n`;
t += `\n## 装备\n\n打完掉落，一直留着。\n\n| 装备 | 位置 | 档次 | 效果 |\n|---|---|---|---|\n`;
for (const g of GEAR) t += `| ${g.name} | ${g.slot === 'core' ? '电芯' : '外套'} | ${g.tier} | ${g.say} |\n`;
writeFileSync(new URL('../docs/兵种表.md', import.meta.url), t);
console.log('docs/兵种表.md 写好了');
