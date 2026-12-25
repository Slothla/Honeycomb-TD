import test from 'node:test';
import assert from 'node:assert/strict';
import { Night } from '../src/night.js';
import { autoRun, autoPlace, autoPick } from '../src/auto.js';
import { DEMO, makePerson, canFight } from '../src/people.js';
import { CLASSES, ROLES } from '../src/classes.js';
import { FOES } from '../src/foes.js';
import { BOOSTS, BOOST, GEAR, TRAITS } from '../src/effects.js';
import { MAPS, buildMap, flowOf } from '../src/maps.js';
import { Battle } from '../src/battle.js';
import { rng } from '../src/rng.js';
import { planNight, WAVES } from '../src/waves.js';
import { around, key, dist } from '../src/hex.js';
import { fresh, readSave, equip, autoEquip, settle, roster } from '../src/save.js';
import { auto, readOpen, openNight, closeNight } from '../src/engine.js';

const crew = (lv = 6, day = 1) => DEMO.map(i => makePerson(i, { lv }, day));
const night = (o = {}) => new Night({ seed: 77, night: 6, energy: 1, people: crew(), seat: 'Privett', ...o });
const snap = g => JSON.stringify([g.won, g.lights, g.wave, +g.time.toFixed(3), g.boosts, g.notes, g.people.map(p => [p.name, p.body.down, Math.round(p.body.stats.dealt), p.body.stats.kills, p.body.stats.casts])]);

test('同一个种子，永远打出同一场', () => {
  assert.equal(snap(autoRun(night())), snap(autoRun(night())));
  assert.notEqual(snap(autoRun(night())), snap(autoRun(night({ seed: 78 }))));
});

test('慢慢看完和直接跳过，结果一模一样', () => {
  const fast = autoRun(night()), slow = night();
  autoPlace(slow);
  while (slow.phase !== 'done') {
    if (slow.phase === 'pick') { autoPick(slow); if (slow.spots.size < slow.slots) autoPlace(slow); }
    if (slow.phase !== 'fight') slow.startWave();
    for (let i = 0; i < 7 && slow.phase === 'fight'; i++) slow.step();
    slow.battle.events.splice(0);                       // 画面每帧会把事件取走
  }
  assert.equal(snap(slow), snap(fast));
});

test('打到一半点跳过，从那一刻接着算', () => {
  const a = night(), b = night();
  for (const g of [a, b]) { autoPlace(g); g.startWave(); for (let i = 0; i < 300; i++) g.step(); }
  autoRun(a); autoRun(b);
  assert.equal(snap(a), snap(b));
});

test('地图：路是连着的，从裂口走到核心，站位够用', () => {
  for (const def of MAPS) {
    const m = buildMap(def.id), kinds = [...m.tiles.values()].map(t => t.kind);
    assert.ok(kinds.filter(k => k === 'road').length >= 10, `${m.name} 路太短`);
    assert.ok(kinds.filter(k => k === 'deck').length >= 9, `${m.name} 高台太少`);
    for (const lane of m.lanes) {
      for (let i = 1; i < lane.length; i++) assert.equal(dist(lane[i - 1], lane[i]), 1, `${m.name} 路断了`);
      assert.equal(m.tiles.get(key(lane[0])).kind, 'rift'); assert.equal(key(lane.at(-1)), key(m.core));
      assert.equal(new Set(lane.map(key)).size, lane.length, `${m.name} 路自己踩到自己`);
    }
  }
  assert.equal(around([3, 3]).every(c => dist(c, [3, 3]) === 1), true);
});

// 只放堵路的人和一个打不死的影子，看它怎么走
function walk(mapId, walls, kind, lane) {
  const map = buildMap(mapId), b = new Battle({ map, seed: 1, night: 1, lights: 10, lightsMax: 10, effects: [] });
  walls.forEach((k, i) => { const u = b.enter(makePerson({ 名: `墙${i}`, 兵种: 'shield' }, { lv: 1 }, 1), k.split(',').map(Number)); u.cd = Infinity; u.hp = Infinity; });
  b.startWave(0, [{ t: 0, kind, lane }]);
  const path = []; let held = null;
  for (let i = 0; i < 4000 && !b.over && !held; i++) { b.step(); const f = b.foes[0]; if (!f) continue; f.hp = Infinity; held = f.by?.id ?? null; const k = key(b.tileOf(f)); if (path.at(-1) !== k) path.push(k); }
  return { path, held };
}
test('会绕路的能绕就绕，堵死了才停下来打；别的影子撞上谁打谁', () => {
  assert.equal(walk('gate1', ['4,1'], 'shade', 0).held, '墙0', '影该停下来打');
  const s = walk('gate1', ['4,1'], 'swift', 0); assert.equal(s.held, null, '疾影该绕过去'); assert.ok(!s.path.includes('4,1')); assert.equal(s.path.at(-1), key(buildMap('gate1').core));
  assert.ok(walk('gate1', ['4,1', '4,2'], 'swift', 0).held, '两个人并排堵死，疾影也得停'); assert.ok(walk('gate1', ['1,6'], 'swift', 1).held, '窄口一个人就堵得住');
  assert.ok(walk('ring', ['1,4', '2,4'], 'veil', 0).path.includes('5,3'), '左边堵死就换右边');
});
test('站位时画的绕路，和真走的一模一样', () => {
  const r = rng('绕路');
  for (const { id } of MAPS) {
    const m = buildMap(id), roads = [...m.tiles.values()].filter(t => t.kind === 'road').map(t => key(t.cell));
    for (let i = 0; i < 25; i++) {
      const walls = r.shuffle(roads).slice(0, 1 + r.int(3)), lane = r.int(m.lanes.length), f = flowOf(m, new Set(walls))[lane];
      const real = walk(id, walls, 'swift', lane), plan = (f.whole ?? f.lane).map(key), hit = plan.findIndex(k => walls.includes(k));
      assert.equal(!!real.held, hit >= 0, `${id} ${walls} 第 ${lane} 排`);
      const seen = hit >= 0 ? plan.slice(0, hit) : plan; assert.deepEqual(real.path.slice(0, seen.length), seen, `${id} ${walls} 第 ${lane} 排`);
      const k = way => way.every((c, n) => !n || dist(c, way[n - 1]) === 1); if (f.way) assert.ok(k(f.way), '画出来的那截是连着的');
    }
  }
});
test('路够宽：每张图都有两排以上并着走的地方，也有窄口', () => {
  for (const { id, name } of MAPS) {
    const m = buildMap(id), n = c => m.lanes.filter(l => l.some(x => key(x) === key(c))).length, cells = [...m.tiles.values()].filter(t => t.kind === 'road').map(t => t.cell);
    assert.ok(cells.some(c => n(c) >= 2), `${name} 没有窄口`); assert.ok(m.lanes.length >= 2, `${name} 只有一排`);
    assert.deepEqual(m.gates.flat().sort((a, b) => a - b), m.lanes.map((_, i) => i));
  }
});

test('每个兵种都能上场、放得出技能，数值没有坏掉', () => {
  for (const c of CLASSES) {
    let casts = 0;
    for (let s = 1; s <= 6 && !casts; s++) {
      const list = ['shield', 'sweep', 'rapid', c.id, 'burst', c.id].map((k, i) => makePerson({ 名: `人${i}`, 兵种: k }, { lv: 5 }, 1));
      const g = autoRun(new Night({ seed: s, night: 9, people: list }));
      casts += list.filter(p => p.cls.id === c.id).reduce((n, p) => n + p.body.stats.casts, 0);
      for (const p of list) for (const v of Object.values(p.body.stats)) assert.ok(Number.isFinite(v) && v >= 0, `${c.name} 的数坏了`);
      assert.ok(g.lights >= 0 && g.lights <= g.lightsMax);
    }
    assert.ok(casts > 0, `${c.name} 一次技能都没放出来`);
    assert.ok(ROLES[c.role] && c.prop && c.say, `${c.name} 的说明没写全`);
  }
});

test('每个增益、特质、装备单独拿出来都能跑', () => {
  for (const b of BOOSTS) {
    const g = night({ seed: 5 }); autoPlace(g); g.lights = 7; g.boosts[b.id] = 1; b.now?.(g);
    g.startWave(); while (g.phase === 'fight') g.step();
    assert.ok(Number.isFinite(b.fit(g)), b.name);
    for (const p of g.fielded()) assert.ok(Number.isFinite(p.body.hpRate) && p.body.hpRate <= 1 + 1e-9, `${b.name} 弄坏了 ${p.name} 的血`);
  }
  for (const fx of [...TRAITS, ...GEAR]) {
    const list = crew(); list.forEach(p => { p.fx = [fx]; });
    const g = autoRun(night({ people: list })); assert.ok(g.phase === 'done', fx.name);
  }
});

test('出兵：该有的都有，没到日子的不出现，逢五来大块头', () => {
  for (let n = 1; n <= 40; n++) for (const seed of [1, 99]) {
    const { map, waves } = planNight(seed, n);
    assert.equal(waves.length, WAVES);
    for (const w of waves) { assert.ok(w.length); for (const x of w) { assert.ok(FOES[x.kind].from <= n || FOES[x.kind].boss); assert.ok(x.lane < buildMap(map).lanes.length); assert.ok(x.t <= 40); } }
    assert.equal(waves[4].some(x => FOES[x.kind].boss), n % 5 === 0);
  }
});

test('站位：人数上限、站错地方、换位、休养和不在', () => {
  const people = crew(); people[4].away = true;
  const g = night({ people, energy: 0 }), roads = [...g.field.tiles.values()].filter(t => t.kind === 'road').map(t => t.cell), decks = [...g.field.tiles.values()].filter(t => t.kind === 'deck').map(t => t.cell);
  assert.equal(g.place('Thorne', decks[0]), false); assert.equal(g.place('Thorne', roads[2]), true);
  assert.equal(g.place('Soba', roads[3]), false); assert.equal(g.place('Soba', decks[0]), true);
  assert.equal(g.place('Latch', roads[4]), false, '不在的人不能上'); assert.equal(g.place('Privett', decks[1]), false, '指挥席的人不能上');
  assert.equal(g.place('Greta', decks[1]), true); assert.equal(g.place('Greta', decks[0]), true, '站到别人那格就互换');
  assert.equal(key(g.spots.get('Soba')), key(decks[1]));
  for (const [i, n] of ['朝仓', 'Tamsin', 'Ohm'].entries()) assert.ok(g.place(n, decks[2 + i]));
  assert.equal(g.spots.size, 6); assert.equal(g.place('Rivet', decks[6]), false, '满了就不能再上');
  const hurt = makePerson({ 名: 'A', 兵种: 'shield' }, { lv: 5, restUntil: 9 }, 7); assert.equal(hurt.resting, 2); assert.ok(canFight(hurt)); assert.ok(hurt.fx.some(f => f.id === 'hurt'));
});

test('没人会死：断线只是躺一两天', () => {
  const save = fresh(); let rests = 0;
  for (let day = 1; day <= 25; day++) {
    const o = { seed: 3, day, night: 20, energy: 0, list: DEMO, save }, g = autoRun(new Night({ seed: day, night: 20, energy: 0, people: roster(DEMO, save, day) }));
    const c = settle(save, g, o.day);
    for (const r of c.rest) { rests++; assert.ok(r.days >= 1 && r.days <= 2); }
  }
  assert.ok(rests > 0); assert.equal(Object.keys(save.people).length, DEMO.filter(x => !x.座).length);
});

test('存档：坏的能读，装备不会凭空多出来，不大', () => {
  for (const bad of [null, 1, 'x', [], { people: { A: null, B: { lv: 'zz', core: 'coat1', exp: NaN } }, bag: { nope: 3, core1: -2 }, best: 'a' }]) assert.doesNotThrow(() => readSave(bad));
  const s = readSave({ people: { A: { lv: 999, core: 'coat1' } }, bag: { core1: 2, coat2: 1 } });
  assert.equal(s.people.A.lv, 40); assert.equal(s.people.A.core, null);
  const count = () => Object.values(s.bag).reduce((a, b) => a + b, 0) + Object.values(s.people).reduce((n, p) => n + !!p.core + !!p.coat, 0);
  const before = count(); equip(s, 'A', 'core1'); equip(s, 'B', 'coat2'); equip(s, 'A', null, 'core'); autoEquip(s, ['A', 'B', 'C']); assert.equal(count(), before);
  assert.equal(equip(s, 'A', 'core3'), false, '包里没有的穿不上');
  const big = fresh(); for (let i = 0; i < 128; i++) big.people[`Person${i}`] = { lv: 38, exp: 1234, core: 'core3', coat: 'coat3', restUntil: 120, nights: 88, downs: 21, merit: 9876543 };
  GEAR.forEach(x => { big.bag[x.id] = 12; }); assert.ok(JSON.stringify(big).length < 24000);
});

test('接口：缺字段、脏数据也能开局，战报字段齐全', () => {
  for (const raw of [undefined, {}, { 名单: 'x', 能量: 'high', 天: -3, 种子: 'a' }, { 名单: [{}, null, { 名: 'Latch', 战位: '拦截', 级: 9 }, { 名: '<b>x</b>', 战位: '不存在' }] }]) { const o = readOpen(raw), g = openNight(o); assert.ok(g.people.length); }
  const r = auto({ 局号: 'd12-1', 种子: 918273, 天: 12, 能量: 2, 名单: DEMO, 存档: { best: 11, people: Object.fromEntries(DEMO.map(x => [x.名, { lv: 10 }])) }, 模式: '自动' });
  for (const k of ['版本', '局号', '夜', '胜', '灭灯', '时长', '上场', '伤', '功', '经过', '一句话', '存档']) assert.ok(k in r, k);
  assert.equal(r.局号, 'd12-1'); assert.equal(r.夜, 12); assert.ok(r.一句话.startsWith('第十二晚')); assert.doesNotThrow(() => structuredClone(r));
  assert.ok(r.上场.length === 8 && !r.上场.includes('Privett'));
});

test('跳过要快：一晚不到一秒', () => {
  const t = performance.now(); autoRun(night({ night: 30, people: crew(20), energy: 3 })); assert.ok(performance.now() - t < 1000);
});

test('结算只按这一局算，重复结算交给卡用局号挡', () => {
  const o = readOpen({ 局号: 'x', 种子: 1, 天: 1 }), g = autoRun(openNight(o)), a = closeNight(o, g);
  assert.equal(a.report.局号, 'x'); assert.ok(a.report.升级.length > 0);
});
