// 兵种体检：固定六个人，第七个位置轮流换成每个兵种，看能多保住几盏灯。
// 用法：node tools/classes.mjs [每组几场]
import { Night } from '../src/night.js';
import { CLASSES } from '../src/classes.js';
import { makePerson } from '../src/people.js';
import { autoRun } from '../src/auto.js';
const RUNS = +(process.argv[2] ?? 60), base = ['shield', 'sweep', 'rapid', 'long', 'burst', 'repair'];
const test = extra => {
  let lights = 0, wins = 0, downs = 0, merit = 0, n = 0;
  for (const night of [8, 13, 18, 23]) for (let s = 0; s < RUNS; s++) {
    const list = [...base, extra].filter(Boolean).map((c, i) => makePerson({ 名: `甲乙丙丁戊己庚`[i], 兵种: c, 特质: 'sturdy' }, { lv: Math.round(night * 0.78 + 1) }, 1));
    const g = autoRun(new Night({ seed: s * 97 + 5, night, energy: 1, people: list }));
    lights += g.lights; wins += g.won; downs += list.filter(p => p.body.stats.downs).length; n++;
  }
  return { lights: lights / n, wins: wins / n, downs: downs / n };
};
const none = test(null);
console.log(`六个人：剩灯 ${none.lights.toFixed(1)}  胜率 ${Math.round(none.wins * 100)}%  断线 ${none.downs.toFixed(1)}`);
CLASSES.map(c => ({ c, r: test(c.id) })).sort((a, b) => b.r.lights - a.r.lights).forEach(({ c, r }) => console.log(`加${c.name}\t剩灯 ${r.lights.toFixed(1)} (${r.lights >= none.lights ? '+' : ''}${(r.lights - none.lights).toFixed(1)})  胜率 ${Math.round(r.wins * 100)}%  断线 ${r.downs.toFixed(1)}`));
