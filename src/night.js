// 一晚。流程：站位 → 一波 → 三选一（可以重新站位）→ 下一波 … 五波打完结束。
// 画面、机器人、卡里的“跳过”，走的都是这一份。
import { key } from './hex.js';
import { buildMap } from './maps.js';
import { Battle } from './battle.js';
import { planNight, WAVES } from './waves.js';
import { BOOSTS, BOOST, SEATS } from './effects.js';
import { rng } from './rng.js';
import { canFight } from './people.js';

export const LIGHTS = 10;
export const slotsFor = energy => 6 + Math.max(0, Math.min(3, energy | 0));     // 屏障读数越高，能同时上场的人越多

export class Night {
  constructor({ seed, night, energy = 1, people, seat = null }) {
    Object.assign(this, planNight(seed, night));
    this.seed = seed; this.night = night; this.energy = energy; this.people = people;
    this.field = buildMap(this.map);
    this.slots = slotsFor(energy);
    this.lights = this.lightsMax = LIGHTS;
    this.boosts = {}; this.offer = []; this.wave = 0;
    this.phase = 'place';                          // place 站位 / fight 打 / pick 三选一 / done 完
    this.spots = new Map();                        // 名字 → 格子
    this.battle = null; this.time = 0; this.won = false; this.notes = [];
    this.dice = rng(`${seed}/${night}/offer`);
    this.setSeat(seat);
  }

  who(name) { return this.people.find(p => p.name === name); }
  fielded() { return [...this.spots.keys()].map(n => this.who(n)); }
  setSeat(name) { const p = name && this.who(name); this.seat = p && p.seat && !p.away && !p.resting ? p : null; }
  get seatFx() { return this.seat ? SEATS[this.seat.seat] ?? SEATS.support : null; }

  // ── 站位 ──
  canPlace(name, cell) {
    const p = this.who(name), tile = this.field.tiles.get(key(cell));
    if (!p || !tile || !canFight(p) || p.body.down || this.phase === 'fight' || this.phase === 'done') return false;
    if (tile.kind !== p.cls.place || tile.door) return false;
    return this.spots.has(name) || this.spots.size < this.slots || [...this.spots.values()].some(c => key(c) === key(cell));
  }
  place(name, cell) {
    if (!this.canPlace(name, cell)) return false;
    const there = [...this.spots].find(([n, c]) => key(c) === key(cell) && n !== name);
    if (there) {
      const mine = this.spots.get(name);
      // 同一种格子就互换，不然原来那位先下来
      if (mine && this.who(there[0]).cls.place === this.field.tiles.get(key(mine)).kind) this.spots.set(there[0], mine); else this.spots.delete(there[0]);
    }
    this.spots.set(name, cell);
    return true;
  }
  remove(name) { if (this.phase === 'fight') return false; return this.spots.delete(name); }

  // ── 打 ──
  effects() {
    const list = Object.entries(this.boosts).map(([id, n]) => ({ def: BOOST[id], n }));
    if (this.seatFx) list.push({ def: this.seatFx, n: 1 });
    return list;
  }
  startWave() {
    if (!['place', 'pick'].includes(this.phase) || this.offer.length || !this.spots.size) return false;
    const b = new Battle({ map: this.field, seed: this.seed + this.wave * 7919 + this.night * 104729, night: this.night, lights: this.lights, lightsMax: this.lightsMax, effects: this.effects() });
    for (const [name, at] of this.spots) b.enter(this.who(name), at);
    b.startWave(this.wave, this.waves[this.wave]);
    this.battle = b; this.phase = 'fight'; this.lightsBefore = this.lights;
    return true;
  }
  step() {
    if (this.phase !== 'fight') return;
    this.battle.step();
    this.lights = this.battle.lights;
    if (this.battle.over || this.battle.waveTime > 150) this.endWave();
  }
  endWave() {
    const b = this.battle;
    b.units.forEach(u => b.leave(u));
    this.time += b.waveTime;
    const lost = this.lightsBefore - b.lights;
    for (const n of b.notes) this.notes.push({ wave: this.wave + 1, ...n });
    if (lost > 0) this.notes.push({ wave: this.wave + 1, what: 'leak', lost });
    const rest = 0.3 + this.effects().reduce((n, { def, n: k }) => n + (def.rest ?? 0) * k, 0);
    for (const p of this.people) if (!p.body.down) p.body.hpRate = Math.min(1, p.body.hpRate + rest);
    for (const p of this.people) if (p.body.down) this.spots.delete(p.name);
    this.wave++;
    if (this.lights <= 0 || this.wave >= WAVES) { this.won = this.lights > 0; this.phase = 'done'; return; }
    this.phase = 'pick'; this.offer = this.deal();
  }
  deal() {
    const open = this.dice.shuffle(BOOSTS.filter(b => (this.boosts[b.id] ?? 0) < b.max && (!b.when || b.when(this))));
    return open.slice(0, 3 + (this.seatFx?.choices ?? 0)).map(b => b.id);
  }
  pick(id) {
    if (this.phase !== 'pick' || !this.offer.includes(id)) return false;
    this.boosts[id] = (this.boosts[id] ?? 0) + 1;
    BOOST[id].now?.(this);
    this.offer = [];
    return true;
  }
}
