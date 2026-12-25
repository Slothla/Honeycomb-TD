// 战报。交回给卡的东西都在这里拼。模型只该看到“一句话”和“经过”。
import { FOES } from './foes.js';
import { ITEM } from './effects.js';
import { meritOf } from './save.js';

const NUM = '零一二三四五六七八九十';
const some = n => (n === 2 ? '两' : cn(n));      // 两盏、两天，不说“二盏”
const cn = n => (n <= 10 ? NUM[n] : n < 20 ? '十' + (n % 10 ? NUM[n % 10] : '') : n < 100 ? NUM[Math.floor(n / 10)] + '十' + (n % 10 ? NUM[n % 10] : '') : String(n));

export function best(g) {
  return g.people.filter(p => meritOf(p) > 0).sort((a, b) => meritOf(b) - meritOf(a) || (a.name < b.name ? -1 : 1))[0] ?? null;
}

function story(g) {
  const out = [];
  for (let w = 1; w <= g.wave; w++) {
    const here = g.notes.filter(n => n.wave === w);
    const downs = here.filter(n => n.what === 'down'), leak = here.find(n => n.what === 'leak'), boss = here.find(n => n.what === 'boss');
    if (downs.length) out.push(`第${cn(w)}波，${downs.map(d => d.who).join('、')}被${[...new Set(downs.map(d => FOES[d.foe]?.name ?? '影子'))].join('、')}打断线`);
    if (leak) out.push(`第${cn(w)}波漏了进来，灭了${some(leak.lost)}盏灯`);
    if (boss) out.push(`第${cn(w)}波的${FOES[boss.foe].name}${boss.who ? `是${boss.who}打散的` : '散了'}`);
  }
  return out.slice(0, 6);
}

export function makeReport(g, { id, change, save, auto = false }) {
  const top = best(g), dark = g.lightsMax - g.lights, hurt = change.rest;
  const bits = [g.won ? `第${cn(g.night)}晚守住了` : `第${cn(g.night)}晚没守住，屏障退了一截`];
  bits.push(dark ? `灭了${some(dark)}盏灯` : '一盏灯都没灭');
  let line = bits.join('，') + '。';
  if (hurt.length) line += `${hurt.slice(0, 4).map(x => x.name).join('、')}${hurt.length > 4 ? '等人' : ''}断线，人没事，要躺${some(Math.max(...hurt.map(x => x.days)))}天。`;
  if (top) line += `功劳最大的是${top.name}${top.body.stats.kills > 2 ? `，打散了${top.body.stats.kills}个影子` : top.cls.role === 'mend' ? '，一直在后面给人修机体' : top.cls.role === 'guard' && g.won ? '，一直堵在路上' : ''}。`;
  return {
    版本: 1, 局号: id, 夜: g.night, 胜: g.won, 灭灯: dark, 时长: Math.round(g.time), 自动: auto,
    上场: g.people.filter(p => p.body.fought).map(p => p.name), 指挥: g.seat?.name ?? null,
    伤: hurt.map(x => x.name), 躺几天: Object.fromEntries(hurt.map(x => [x.name, x.days])), 功: top?.name ?? null,
    升级: change.ups.map(x => x.name), 得到: change.loot.map(x => ITEM[x].name),
    经过: story(g), 一句话: line, 存档: save,
  };
}
