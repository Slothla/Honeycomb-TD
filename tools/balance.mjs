// 数值体检：让自动模式从第一晚一路打下去，看看难度曲线像不像样。
// 用法：node tools/balance.mjs [打几晚] [几个存档]
import { Night, slotsFor } from '../src/night.js';
import { DEMO } from '../src/people.js';
import { autoRun } from '../src/auto.js';
import { fresh, roster, settle, autoEquip, meritOf } from '../src/save.js';

const NIGHTS = +(process.argv[2] ?? 30), RUNS = +(process.argv[3] ?? 40);
const rows = Array.from({ length: NIGHTS + 1 }, () => ({ n: 0, win: 0, light: 0, time: 0, down: 0, lv: 0, clean: 0 }));
const cls = {};
for (let s = 0; s < RUNS; s++) {
  const save = fresh(); let night = 1;
  for (let day = 1; day <= NIGHTS * 2 && night <= NIGHTS; day++) {
    autoEquip(save, DEMO.map(x => x.名));
    const people = roster(DEMO, save, day);
    const g = autoRun(new Night({ seed: s * 7331 + day * 13, night, energy: [1, 1, 2, 0][(s + day) % 4], people, seat: s % 2 ? 'Privett' : 'Veronica' }));
    const row = rows[night], used = people.filter(p => meritOf(p) > 0);
    row.n++; row.win += g.won; row.light += g.lights; row.time += g.time; row.down += people.filter(p => p.body.stats.downs).length; row.clean += g.lights === g.lightsMax;
    row.lv += used.reduce((t, p) => t + p.level, 0) / used.length;
    const total = used.reduce((t, p) => t + meritOf(p), 0);
    for (const p of used) { const c = (cls[p.cls.name] ??= { n: 0, merit: 0, down: 0 }); c.n++; c.merit += meritOf(p) / total * used.length; c.down += p.body.stats.downs > 0; }
    settle(save, g, day);
    if (g.won) night++;
  }
}
console.log('晚   次数  胜率  满灯  剩灯  时长   断线  平均等级');
rows.forEach((r, i) => { if (r.n && (i <= 6 || i % 3 === 0)) console.log(`${String(i).padStart(2)}  ${String(r.n).padStart(4)}  ${String(Math.round(100 * r.win / r.n)).padStart(3)}%  ${String(Math.round(100 * r.clean / r.n)).padStart(3)}%  ${(r.light / r.n).toFixed(1).padStart(4)}  ${(r.time / r.n / 60).toFixed(1)} 分  ${(r.down / r.n).toFixed(1).padStart(3)}  ${(r.lv / r.n).toFixed(1)}`); });
console.log('\n兵种    出场  贡献(1 是平均)  断线率');
Object.entries(cls).sort((a, b) => b[1].merit / b[1].n - a[1].merit / a[1].n).forEach(([k, c]) => console.log(`${k}\t${c.n}\t${(c.merit / c.n).toFixed(2)}\t${Math.round(100 * c.down / c.n)}%`));
