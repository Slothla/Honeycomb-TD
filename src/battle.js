// 战场。一步 0.05 秒，不碰画面，不碰真实时间。同样的开局一定打出同样的结果。
import { dist, key } from './hex.js';
import { FOES } from './foes.js';
import { dodge } from './maps.js';
import { rng } from './rng.js';

export const TICK = 0.05;
const levelUp = lv => 1 + 0.06 * (lv - 1);
// 影子一晚比一晚硬多少
const slope = (n, early, late) => early * Math.min(n - 1, 19) + late * Math.max(0, n - 20);
export const TOUGH = { hp: n => 1.14 + slope(n, 0.088, 0.056), atk: n => 1.06 + slope(n, 0.052, 0.036) };

export class Battle {
  constructor({ map, seed, night, lights, lightsMax, effects }) {
    this.map = map; this.night = night; this.lights = lights; this.lightsMax = lightsMax;
    this.effects = effects;             // [{ def, n }]，增益和指挥席
    this.rand = rng(seed ^ 0x51ed270b);
    this.units = []; this.foes = []; this.traps = [];
    this.wave = 0; this.waveTime = 0; this.time = 0; this.queue = [];
    this.events = []; this.quiet = false; this.nextId = 1;
    this.power = 1 + 0.075 * (night - 1);
    this.leaks = 0; this.kills = 0;
    this.notes = [];                    // 这一波值得一提的事，写战报用
    this.gaps = 0;                      // 堵路的人倒了几个。每倒一个，会绕路的影子重新想一次怎么走
  }

  say(type, data) { if (!this.quiet) this.events.push({ type, at: this.time, ...data }); }
  each(hook, ...args) {
    for (const { def, n } of this.effects) if (def[hook]) def[hook](...args, n);
  }

  // ── 上场、下场 ──
  enter(person, at) {
    const body = person.body, cls = person.cls;
    body.fought = true;
    const u = { id: person.name, person, cls, at, fx: person.fx, lv: person.level, down: false, charge: body.charge, shield: 0, active: 0, cd: 0.3 + 0.1 * (this.units.length % 5), hp: 1, stats: body.stats, patched: body.patched, now: null, holding: [] };
    this.units.push(u);
    this.panel(u); u.hp = u.now.hp * body.hpRate;
    return u;
  }
  leave(u) {
    this.release(u);
    const b = u.person.body;
    b.charge = u.charge; b.down = u.down; b.hpRate = u.down ? 0 : u.hp / u.now.hp; b.patched = u.patched;
  }

  startWave(index, list) {
    this.wave = index; this.waveTime = 0;
    this.queue = [...list].sort((a, b) => a.t - b.t);
    this.each('wave', this);
    this.units.forEach(u => { u.active = 0; u.cd = Math.min(u.cd, 0.5); });
    this.say('wave', { index });
  }
  get over() { return this.lights <= 0 || (!this.queue.length && this.foes.every(f => f.gone)); }

  // ── 面板 ──
  panel(u) {
    const c = u.cls, k = levelUp(u.lv), prev = u.now;
    const o = { hp: c.hp * k, atk: c.atk * k, heal: (c.heal ?? 0) * k, shield: (c.shield ?? 0) * k, def: c.def + 0.7 * (u.lv - 1), res: c.res, gap: c.gap, range: c.range, block: c.block, take: 1, feed: 1, last: c.skill.last };
    if (!u.now) u.now = o;
    for (const fx of u.fx) fx.stat?.(o, u, this);
    this.each('stat', o, u, this);
    if (u.active > 0) {
      if (c.skill.id === 'close') { o.take *= 0.4; o.block += 1; }
      if (c.skill.id === 'arc') o.atk *= 1.4;
      if (c.skill.id === 'burst') o.gap *= 0.45;
      if (c.skill.id === 'rush') o.gap *= 0.6;
    }
    u.now = o;
    // 生命上限变了，按比例跟着变
    if (prev && prev !== o && Math.abs(prev.hp - o.hp) > 0.5 && u.hp > 0) u.hp = u.hp / prev.hp * o.hp;
  }
  auras() {
    for (const s of this.units) {
      if (s.down || !(s.cls.feed || s.cls.cheer)) continue;
      const tuned = s.cls.skill.id === 'tune' && s.active > 0;
      for (const u of this.units) {
        if (u === s || u.down || dist(u.at, s.at) > s.now.range) continue;
        if (s.cls.feed) u.now.feed += s.cls.feed;
        if (s.cls.cheer) { u.now.atk *= 1 + s.cls.cheer + (tuned ? 0.3 : 0); u.now.heal *= 1 + s.cls.cheer; if (tuned) u.now.range += 1; }
        s.stats.support += 0.02;
      }
    }
  }

  // ── 影子 ──
  get walls() { return new Set(this.units.filter(u => !u.down && u.cls.place === 'road').map(u => key(u.at))); }
  spawn({ kind, lane }) {
    const d = FOES[kind], hp = d.hp * TOUGH.hp(this.night), road = this.map.lanes[lane];
    const f = { id: this.nextId++, kind, def: d, lane: (d.dodge && dodge(this.map, road, 0, this.walls)) || road, thought: this.gaps, d: 0, hp, hpMax: hp, atk: d.atk * TOUGH.atk(this.night), armor: d.def + 0.6 * (this.night - 1), res: d.res, cd: d.gap * 0.5, stun: 0, slowTime: 0, slowBy: 0, mute: 0, weak: 0, shred: 0, shredTime: 0, seen: 0, by: null, gone: false, haste: 1, vuln: 1, left: 99, slowed: false };
    this.foes.push(f); this.say('spawn', { foe: f.id, kind });
  }
  tileOf(f) { return f.lane[Math.max(0, Math.min(f.lane.length - 1, Math.round(f.d)))]; }
  visible(f) { return !f.def.veiled || f.by || f.seen > 0; }
  release(u) { for (const f of this.foes) if (f.by === u) f.by = null; }

  // ── 打人、挨打、修 ──
  strike(u, f, amount, kind, { pierce = false } = {}) {
    if (f.gone) return 0;
    const lucky = this.effects.reduce((p, { def, n }) => p + (def.pierce ?? 0) * n, 0);
    const through = pierce || (lucky > 0 && this.rand.next() < lucky);
    const shred = f.shredTime > 0 ? 1 - f.shred : 1;
    let dmg = kind === 'solid' ? Math.max(amount * 0.12, amount - (through ? 0 : f.armor * shred)) : amount * Math.max(0.1, 1 - (through ? 0 : f.res * shred) / 100);
    dmg *= f.vuln * (f.weak > 0 ? 1.3 : 1);
    const real = Math.min(dmg, f.hp);
    f.hp -= dmg;
    if (u) u.stats.dealt += real;
    if (f.hp <= 0) {
      f.gone = true; f.by = null; this.kills++;
      if (u) { u.stats.kills++; for (const fx of u.fx) fx.kill?.(u, f, this); }
      this.each('kill', u, f, this);
      if (f.def.boss) this.notes.push({ what: 'boss', who: u?.id ?? null, foe: f.kind });
      this.say('kill', { foe: f.id, by: u?.id });
    }
    return real;
  }
  wound(u, amount, kind, f) {
    let dmg = (kind === 'solid' ? Math.max(amount * 0.15, amount - u.now.def) : amount * Math.max(0.1, 1 - u.now.res / 100)) * u.now.take;
    u.stats.soaked += amount;
    const held = Math.min(u.shield, dmg); u.shield -= held; dmg -= held;
    u.hp -= dmg;
    this.each('hurt', u, f, dmg + held, this);
    if (u.hp <= 0 && !u.down) {
      u.down = true; u.hp = 0; u.active = 0; u.shield = 0; u.stats.downs++;
      if (u.cls.place === 'road') this.gaps++;
      this.release(u);
      this.each('down', u, this);
      for (const me of this.units) for (const fx of me.fx) fx.down?.(u, this, 1, me);
      this.notes.push({ what: 'down', who: u.id, foe: f?.kind ?? null });
      this.say('down', { unit: u.id });
    }
  }
  mend(by, u, amount) {
    if (u.down) return;
    const real = Math.min(amount, u.now.hp - u.hp);
    u.hp += real; if (by) by.stats.healed += real;
    if (real > 1) this.say('heal', { unit: u.id, by: by?.id });
  }

  // ── 挑目标 ──
  reachable(u) {
    const melee = u.cls.place === 'road' && u.now.range < 2;
    return this.foes.filter(f => !f.gone && this.visible(f) && !(f.def.floats && melee) && dist(this.tileOf(f), u.at) <= u.now.range);
  }
  crowd(f) { const t = this.tileOf(f); return this.foes.filter(x => !x.gone && dist(this.tileOf(x), t) <= 1); }
  choose(u, list) {
    const mine = list.filter(f => f.by === u);
    if (mine.length) list = mine;
    let best = null, top = -Infinity;
    for (const f of list) {
      let v = -f.left;
      if (u.cls.aim === 'big') v = f.hpMax * 0.01 + v * 0.01;
      if (u.cls.aim === 'crowd') v = this.crowd(f).length * 10 + v * 0.01;
      if (v > top) { top = v; best = f; }
    }
    return best;
  }

  // ── 一次出手 ──
  act(u) {
    const c = u.cls;
    if (c.role === 'mend') {
      const hurt = this.units.filter(x => !x.down && x.hp < x.now.hp - 1 && dist(x.at, u.at) <= u.now.range).sort((a, b) => a.hp / a.now.hp - b.hp / b.now.hp);
      if (!hurt.length) return false;
      (c.skill.id === 'rush' && u.active > 0 ? hurt : hurt.slice(0, 1)).forEach(x => this.mend(u, x, u.now.heal));
      return true;
    }
    const list = this.reachable(u);
    if (!list.length) return false;
    const main = this.choose(u, list);
    let hits = [main];
    if (c.id === 'sweep') { const wide = u.active > 0 ? list : list.filter(f => f.by === u); if (wide.length) hits = wide; }
    if (c.all) hits = list;
    if (c.splash) hits = this.crowd(main);
    this.say('shot', { unit: u.id, foe: main.id, look: c.id });
    for (const f of hits) this.touch(u, f, f === main || c.all || c.id === 'sweep' ? 1 : 0.5);
    if (c.chain) {
      const split = u.active > 0; let from = main, left = c.chain + (split ? 2 : 0), k = 1; const done = new Set([main]);
      while (left-- > 0) {
        const next = this.foes.filter(f => !f.gone && !done.has(f) && this.visible(f) && dist(this.tileOf(f), this.tileOf(from)) <= 2)[0];
        if (!next) break;
        if (!split) k *= 0.62;
        this.say('chain', { from: from.id, foe: next.id }); this.touch(u, next, k); done.add(next); from = next;
      }
    }
    return true;
  }
  touch(u, f, k, how) {
    const c = u.cls;
    this.strike(u, f, u.now.atk * k, c.dmg, how);
    if (f.gone) return;
    const heavy = f.def.boss ? 0.4 : 1;
    if (c.slow) { f.slowBy = Math.max(f.slowBy, c.slow * (f.def.boss ? 0.5 : 1)); f.slowTime = 1.7; u.stats.support += 0.12; }
    if (c.shred) { f.shred = Math.max(f.shred, c.shred); f.shredTime = 4; u.stats.support += 0.15; }
    if (c.root) { f.stun = Math.max(f.stun, c.root * heavy); u.stats.support += 0.2; }
  }

  // ── 技能 ──
  tryCast(u) {
    const s = u.cls.skill;
    if (u.active > 0 || u.charge < s.need) return;
    const list = u.cls.role === 'mend' ? [] : this.reachable(u);
    const mates = this.units.filter(x => !x.down && dist(x.at, u.at) <= u.now.range);
    let ok = list.length > 0;
    if (s.id === 'close') ok = this.foes.some(f => f.by === u);
    if (s.id === 'rush') ok = mates.some(x => x.hp < x.now.hp * 0.75);
    if (s.id === 'cover') ok = mates.some(x => x.hp < x.now.hp * 0.9);
    if (s.id === 'dump') ok = mates.some(x => x !== u && x.active <= 0 && x.charge < x.cls.skill.need);
    if (s.id === 'tune') ok = this.foes.some(f => !f.gone) && mates.length > 1;
    if (s.id === 'reel') ok = list.some(f => !f.by && !f.def.floats);
    if (!ok) return;
    u.charge = 0; u.active = s.last > 0 ? u.now.last : 0; u.stats.casts++;
    this.say('cast', { unit: u.id, skill: s.id, name: s.name });
    if (s.id === 'mark') this.touch(u, this.choose(u, list), 4, { pierce: true });
    if (s.id === 'salvo') for (let i = 0; i < 3; i++) {
      const again = this.reachable(u); if (!again.length) break;
      const main = this.choose(u, again); this.say('shot', { unit: u.id, foe: main.id, look: 'burst' });
      for (const f of this.crowd(main)) this.touch(u, f, f === main ? 1.1 : 0.8);
    }
    if (s.id === 'reel') {
      const f = list.filter(x => !x.by && !x.def.floats).sort((a, b) => a.left - b.left)[0];
      const here = f.lane.findIndex(t => key(t) === key(u.at));
      if (f.def.boss) f.stun = Math.max(f.stun, 1);
      else { f.d = here >= 0 ? Math.min(f.d, here - 0.55) : Math.max(0, f.d - 2.5); f.stun = Math.max(f.stun, 2); u.stats.support += 2; }
      this.say('reel', { unit: u.id, foe: f.id });
    }
    if (s.id === 'freeze') for (const f of list) { f.stun = Math.max(f.stun, u.now.last * (f.def.boss ? 0.4 : 1)); u.stats.support += 0.6; }
    if (s.id === 'deaf') for (const f of list) { f.mute = Math.max(f.mute, u.now.last); f.weak = Math.max(f.weak, u.now.last); u.stats.support += 0.8; }
    if (s.id === 'trap') {
      const busy = new Set(this.traps.map(t => key(t.at)));
      const walked = new Set([...this.map.lanes, ...this.foes.filter(f => !f.gone).map(f => f.lane)].flat().map(key));      // 没人走的那排不铺
      const spots = [...this.map.tiles.values()].filter(t => t.kind === 'road' && walked.has(key(t.cell)) && dist(t.cell, u.at) <= u.now.range && !busy.has(key(t.cell)));
      this.rand.shuffle(spots).slice(0, 3).forEach(t => this.traps.push({ at: t.cell, by: u, id: this.nextId++ }));
      this.traps = this.traps.slice(-9);
    }
    if (s.id === 'cover') for (const x of mates) x.shield = Math.max(x.shield, u.now.shield * 2);
    if (s.id === 'dump') for (const x of mates) if (x !== u) { x.charge += 8; u.stats.support += 2; }
    this.each('cast', u, this);
  }

  // ── 走一步 ──
  step() {
    const dt = TICK;
    this.time += dt; this.waveTime += dt;
    while (this.queue.length && this.queue[0].t <= this.waveTime) this.spawn(this.queue.shift());

    for (const u of this.units) if (!u.down) this.panel(u);
    this.auras();
    // 会让人现形的
    for (const u of this.units) if (!u.down && (u.cls.reveal || u.fx.some(x => x.reveal))) for (const f of this.foes) if (!f.gone && f.def.veiled && dist(this.tileOf(f), u.at) <= u.now.range) f.seen = 1.2;

    for (const u of this.units) {
      if (u.down) continue;
      if (u.active > 0) u.active -= dt; else u.charge = Math.min(u.cls.skill.need, u.charge + dt * Math.max(0.2, u.now.feed));
      this.tryCast(u);
      u.cd -= dt;
      if (u.cd <= 0) u.cd = this.act(u) ? u.now.gap : 0.1;
    }

    for (const f of this.foes) {
      if (f.gone) continue;
      f.left = f.lane.length - 1 - f.d;
      f.slowed = f.slowTime > 0;
      f.haste = f.slowed ? 1 - f.slowBy : 1; f.vuln = 1;
      this.each('foe', f, this);
      f.stun -= dt; f.slowTime -= dt; f.mute -= dt; f.weak -= dt; f.shredTime -= dt; f.seen -= dt;
      if (f.slowTime <= 0) f.slowBy = 0;
      if (f.stun > 0) continue;

      if (f.by && f.by.down) f.by = null;
      // 走到一格正中间才拐弯，不然画面上会跳一下
      if (f.def.dodge && !f.by && f.thought !== this.gaps && f.d % 1 < 0.12) { f.thought = this.gaps; f.lane = dodge(this.map, f.lane, Math.floor(f.d), this.walls) ?? f.lane; }
      if (!f.by) {
        const next = f.d + f.def.speed * f.haste * dt;
        const ahead = Math.floor(f.d + 0.55) + 1, stop = ahead - 0.55;
        const wall = !f.def.floats && next >= stop && ahead < f.lane.length ? this.units.find(u => !u.down && u.cls.place === 'road' && key(u.at) === key(f.lane[ahead])) : null;
        if (wall && this.foes.reduce((n, x) => n + (x.by === wall && !x.gone ? x.def.load : 0), 0) + f.def.load <= Math.max(wall.now.block, f.def.load)) { f.by = wall; f.d = stop; f.cd = Math.min(f.cd, 0.5); }
        else f.d = next;
        const t = this.traps.findIndex(x => key(x.at) === key(this.tileOf(f)));
        if (t >= 0 && !f.def.floats) { const trap = this.traps.splice(t, 1)[0]; f.stun = 3 * (f.def.boss ? 0.4 : 1); trap.by.stats.support += 1.5; this.say('trap', { foe: f.id }); }
        if (f.d >= f.lane.length - 1) {
          f.gone = true; this.leaks++; this.lights = Math.max(0, this.lights - f.def.out);
          this.say('leak', { foe: f.id, lost: f.def.out });
          continue;
        }
      }
      f.cd -= dt;
      if (f.cd <= 0 && f.mute <= 0) {
        const reach = f.def.range ?? (f.def.boss ? 1 : 0), here = this.tileOf(f);
        const prey = f.by ?? (reach ? this.units.filter(u => !u.down && dist(u.at, here) <= reach).sort((a, b) => dist(a.at, here) - dist(b.at, here) || a.hp - b.hp)[0] : null);
        if (prey) { f.cd = f.def.gap; this.say('bite', { foe: f.id, unit: prey.id }); this.wound(prey, f.atk, f.kind === 'spit' ? 'pulse' : 'solid', f); }
        else f.cd = 0.1;
      }
    }
    if (this.foes.length > 60) this.foes = this.foes.filter(f => !f.gone);
  }
}
