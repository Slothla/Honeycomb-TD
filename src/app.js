// 界面。规则都在 night.js 和 battle.js 里，这里只管点、拖、显示。
import { View, ROLE_COLOR } from './view.js';
import { TICK } from './battle.js';
import { WAVES, census } from './waves.js';
import { ROLES } from './classes.js';
import { FOES } from './foes.js';
import { BOOST, ITEM, SEATS } from './effects.js';
import { autoPlace, autoRun } from './auto.js';
import { readOpen, openNight, closeNight } from './engine.js';
import { fresh, readSave, equip, autoEquip } from './save.js';
import { canFight, need } from './people.js';
import { key, dist } from './hex.js';
import { flowOf } from './maps.js';
import { connect } from './bridge.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) k === 'class' ? n.className = v : k.startsWith('on') || k in n ? n[k] = v : n.setAttribute(k, v); n.append(...kids.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false)); return n; };
const mark = name => (/^[\x00-\x7f]/.test(name) ? name.slice(0, 2) : [...name].slice(0, 2).join(''));
const ICON = {
  shade: '<circle cx="8" cy="8" r="6"/>', swift: '<path d="M2 3l12 5-12 5 3-5z"/>', swarm: '<path d="M4 3l3 5H1zM12 3l3 5H9zM8 9l3 5H5z"/>', husk: '<path d="M8 1l6 3.500v7L8 15l-6-3.500v-7z"/>',
  spit: '<circle cx="8" cy="8" r="3.500"/><path d="M8 0a8 8 0 100 16A8 8 0 008 0zm0 1.600A6.400 6.400 0 118 14.400 6.400 6.400 0 018 1.600z" fill-rule="evenodd"/>', veil: '<circle cx="8" cy="8" r="5.500" fill="none" stroke="currentColor" stroke-width="1.800" stroke-dasharray="3 2.500"/>',
  drift: '<path d="M8 4l7 4-7 4-7-4z"/>', maw: '<path d="M8 0l3 3 4 1-1 4 1 4-4 1-3 3-3-3-4-1 1-4-1-4 4-1z"/>',
};
const icon = kind => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICON[kind]; return s; };

const HOME_KEY = 'honeycomb-td';
const S = { o: null, g: null, sel: null, speed: 1, paused: false, acc: 0, link: null, drag: null, done: null, home: null };
let view;

// ── 开局 ──
function begin(raw) {
  S.o = readOpen(raw); S.g = openNight(S.o); S.sel = null; S.paused = false; S.acc = 0; S.done = null;
  view.setMap(S.g.field); view.home(); view.setLights(S.g.lights);
  $('sheet').hidden = true;
  if (S.o.auto) return finish(true);
  render(); hint(view.blind ? '这台设备开不了 3D 画面，点“自动站位”或者直接跳过' : '点一个人，再点亮起来的格子。也可以直接拖上去');
}
function homeSave() { try { return JSON.parse(localStorage.getItem(HOME_KEY)) ?? {}; } catch { return {}; } }
function beginHome() {
  S.home ??= { 天: 1, 能量: 1, 存档: null, 种子: (Math.random() * 4294967295) >>> 0, ...homeSave() };
  begin({ 局号: `home-${S.home.天}`, 天: S.home.天, 种子: S.home.种子, 能量: S.home.能量, 存档: S.home.存档 });
}
function keepHome() { try { localStorage.setItem(HOME_KEY, JSON.stringify(S.home)); } catch { /* 浏览器不让存就算了，这一局照样能玩 */ } }

// ── 打完 ──
function finish(skipped = false) {
  if (S.g.phase !== 'done') autoRun(S.g, { keepPlaces: true });
  if (!S.done) {
    const { change, report } = closeNight(S.o, S.g, skipped);
    S.done = { change, report };
    if (S.link?.linked) S.link.send('done', report);
    else if (S.home) { S.home.天++; S.home.存档 = S.o.save; keepHome(); }
  }
  view.setLights(S.g.lights); render(); showEnd();
}

// ── 小工具 ──
const hint = text => { $('hint').textContent = text ?? ''; };
const placing = () => S.g && ['place', 'pick'].includes(S.g.phase) && !S.g.offer.length;
function float(name, text, bad) {
  const at = view.screen(name); if (!at || $('labels').childElementCount > 9) return;
  const b = el('b', { class: bad ? 'bad' : '', textContent: text }); b.style.left = `${at[0]}px`; b.style.top = `${at[1]}px`;
  $('labels').append(b); setTimeout(() => b.remove(), 950);
}
function relight() {
  const g = S.g, p = S.sel && g.who(S.sel);
  if (!placing()) view.setFlow(null);
  if (!placing() && g.phase !== 'fight') return view.mark();
  const at = p && (g.battle && g.phase === 'fight' ? g.battle.units.find(u => u.id === p.name)?.at : g.spots.get(p.name));
  const hover = S.drag?.cell && g.canPlace(S.drag.name, S.drag.cell) ? S.drag.cell : null, from = hover ?? at;
  const reach = p && from ? [...g.field.tiles.values()].filter(t => t.kind !== 'core' && dist(t.cell, from) <= p.cls.range + (g.boosts.reach && p.cls.role === 'fire' ? 1 : 0) + (g.boosts.wide && ['field', 'mend', 'power'].includes(p.cls.role) ? 1 : 0)).map(t => t.cell) : [];
  const spots = p && placing() && (S.drag || !at) ? [...g.field.tiles.values()].filter(t => g.canPlace(p.name, t.cell)).map(t => t.cell) : [];
  view.mark({ spots, range: reach, hover });
  if (placing()) reflow(hover);
}
// 站位的时候，箭头跟着人变：撞上谁、谁会绕、从哪儿绕
function reflow(hover) {
  const g = S.g, walls = new Set();
  for (const [n, at] of g.spots) if (g.who(n).cls.place === 'road' && n !== S.drag?.name) walls.add(key(at));
  if (S.drag && g.who(S.drag.name).cls.place === 'road') { const at = hover ?? g.spots.get(S.drag.name); if (at) walls.add(key(at)); }
  const sly = [...new Set(g.waves.slice(g.wave).flat().map(x => FOES[x.kind]).filter(f => f.dodge).map(f => f.name))], flows = flowOf(g.field, walls);
  if (!sly.length) flows.forEach(f => { f.way = null; });
  view.setFlow(flows);
  const text = flows.some(f => f.way) ? `紫箭头：${sly.join('和')}会从这边绕过去` : '', now = $('hint').textContent;
  if (!now || now === S.flowHint) hint(text);
  S.flowHint = text;
}

// ── 右边那一栏 ──
function render() {
  const g = S.g, fighting = g.phase === 'fight';
  $('app').dataset.phase = g.phase;
  $('night').textContent = `第 ${g.night} 晚`; $('place').textContent = g.field.name;
  renderLamps();
  const c = $('ctrl'); c.replaceChildren();
  if (fighting) c.append(...[1, 2, 4].map(n => el('button', { 'aria-pressed': String(!S.paused && S.speed === n), textContent: `${n} 倍`, onclick: () => { S.speed = n; S.paused = false; render(); } })), el('button', { 'aria-pressed': String(S.paused), textContent: '暂停', onclick: () => { S.paused = !S.paused; render(); } }));
  if (g.phase !== 'done') c.append(el('button', { textContent: '跳过', title: '剩下的直接算完', onclick: () => finish(true) }));

  const p = $('panel'), top = p.querySelector('.scroll')?.scrollTop ?? 0, box = el('div', { class: 'scroll' });
  const waveRow = (w, i) => el('li', { class: i < g.wave ? 'past' : i === g.wave ? 'next' : '' }, el('em', {}, `第${'一二三四五'[i]}波`), census(w).map(x => el('span', { title: FOES[x.kind].say }, icon(x.kind), `${x.name} ${x.n}${FOES[x.kind].dodge ? '，会绕路' : ''}`)));
  if (placing() || g.phase === 'pick') {
    const later = g.waves.map(waveRow).slice(g.wave + 1);
    box.append(el('h2', {}, '下一波来的'), el('ul', { class: 'coming' }, waveRow(g.waves[g.wave], g.wave)), later.length ? el('details', { open: S.peek ?? innerWidth > 820, ontoggle: e => { S.peek = e.target.open; } }, el('summary', {}, `再往后 ${later.length} 波`), el('ul', { class: 'coming' }, later)) : null);
  }

  box.append(el('h2', {}, fighting ? '场上' : '人手', el('span', {}, `上场 ${g.spots.size} / ${g.slots}`)));
  if (placing()) box.append(el('div', { class: 'tools' }, el('button', { textContent: '自动站位', onclick: () => { autoPlace(g); S.sel = null; render(); } }), el('button', { textContent: '全撤下来', onclick: () => { [...g.spots.keys()].forEach(n => g.remove(n)); render(); } }), g.phase === 'place' && Object.keys(S.o.save.bag).length ? el('button', { textContent: '自动换装', onclick: () => { autoEquip(S.o.save, g.people.filter(canFight).map(x => x.name)); reload(); } }) : null));
  const list = g.people.filter(x => !x.seat && (!fighting || g.battle.units.some(u => u.id === x.name))).sort((a, b) => g.spots.has(b.name) - g.spots.has(a.name) || a.body.down - b.body.down || !!a.resting - !!b.resting || b.level - a.level);
  box.append(el('div', { class: 'crew' }, list.map(x => [row(x, fighting), S.sel === x.name ? info(x) : null])));

  const seats = g.people.filter(x => x.seat);
  if (g.phase === 'place' && seats.length) box.append(el('h2', {}, '指挥席'), el('div', { class: 'tools' }, seats.map(x => el('button', { 'aria-pressed': String(g.seat === x), title: (SEATS[x.seat] ?? SEATS.support).say, textContent: x.name, onclick: () => { g.setSeat(g.seat === x ? null : x.name); render(); } }))), g.seat ? el('p', { style: 'margin:0 0 4px' }, `${g.seatFx.name}：${g.seatFx.say}`) : null);
  if (S.home && g.phase === 'place') box.append(el('h2', {}, '屏障读数'), el('div', { class: 'tools' }, ['低', '稳', '满'].map((t, i) => el('button', { 'aria-pressed': String(S.home.能量 === i), textContent: `${t}，上 ${6 + i} 人`, onclick: () => { S.home.能量 = i; keepHome(); beginHome(); } }))));

  const got = Object.entries(g.boosts);
  if (got.length) box.append(el('h2', {}, '今晚的增益'), el('ul', { class: 'coming' }, got.map(([id, n]) => el('li', {}, `${BOOST[id].name}${n > 1 ? ` ×${n}` : ''}：${BOOST[id].say}`))));
  p.replaceChildren(box);
  if (placing()) p.append(el('div', { class: 'foot' }, el('button', { class: 'go', 'aria-disabled': String(!g.spots.size), textContent: g.spots.size ? `开打第${'一二三四五'[g.wave]}波` : '先放人上去', onclick: fight })));
  box.scrollTop = top; relight();
}
function renderLamps() { const g = S.g; $('lamps').replaceChildren(...Array.from({ length: g.lightsMax }, (_, i) => el('i', { class: i < g.lights ? 'on' : '' }))); $('lamps').setAttribute('aria-label', `灯还亮着 ${g.lights} 盏，一共 ${g.lightsMax} 盏`); }

function row(p, fighting) {
  const g = S.g, on = g.spots.has(p.name), st = p.body.down ? ['断线', 'bad'] : p.away ? ['不在', ''] : on ? ['上场', 'on'] : p.resting ? [`带伤，还要躺 ${p.resting} 天`, 'bad'] : ['', ''];
  const badge = el('span', { class: 'bdg', textContent: mark(p.name) }); badge.style.background = ROLE_COLOR[p.cls.role];
  const b = el('button', { class: `row${p.body.down || p.away ? ' off' : ''}`, 'aria-pressed': String(S.sel === p.name) }, badge,
    el('span', { class: 'who' }, p.name, el('small', {}, `${ROLES[p.cls.role].name} ${p.cls.name}，${p.level} 级`)),
    fighting ? el('span', { class: 'st', id: `st-${g.people.indexOf(p)}` }, el('span', { class: 'meter' }, el('i')), el('span', { class: 'meter mp' }, el('i'))) : el('span', { class: `st ${st[1]}` }, st[0]));
  b.onclick = () => { if (S.justDragged) return; S.sel = S.sel === p.name ? null : p.name; if (placing()) hint(''); if (S.sel && placing() && !on && canFight(p) && !p.body.down) hint(p.cls.place === 'road' ? `${p.name}站路上，点亮起来的格子` : `${p.name}站高台，点亮起来的格子`); render(); };
  b.onpointerdown = e => { if (placing() && canFight(p) && !p.body.down && e.button === 0) armDrag(p.name, e, true); };
  return b;
}
function info(p) {
  const c = p.cls, k = 1 + 0.06 * (p.level - 1), s = S.o.save.people[p.name], num = x => Math.round(x);
  const pickGear = (slot, label) => {
    const now = p.save[slot], have = Object.keys(S.o.save.bag).filter(id => ITEM[id].slot === slot);
    const sel = el('select', { 'aria-label': label, onchange: e => { equip(S.o.save, p.name, e.target.value || null, slot); reload(); } }, el('option', { value: '', textContent: '空着' }), now ? el('option', { value: now, textContent: `${ITEM[now].name}：${ITEM[now].say}`, selected: true }) : null, have.filter(id => id !== now).map(id => el('option', { value: id, textContent: `${ITEM[id].name}：${ITEM[id].say}` })));
    if (!now) sel.value = '';
    return el('label', {}, label, sel);
  };
  return el('div', { class: 'info' },
    el('p', {}, el('b', {}, `${c.skill.name}：`), `${c.skill.say}。充满要 ${c.skill.need} 秒`),
    el('p', {}, el('b', {}, `${p.trait.name}：`), p.trait.say),
    el('dl', {}, [['生命', num(c.hp * k)], c.heal ? ['修补', num(c.heal * k)] : ['攻击', num(c.atk * k)], ['射程', `${c.range} 格`], c.block ? ['能挡', `${c.block} 个`] : ['几秒一下', c.gap]].map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b)))),
    el('p', {}, `克${c.good}，怕${c.bad}`),
    p.level < 40 ? el('p', {}, `经验 ${s?.exp ?? 0} / ${need(p.level)}`) : null,
    S.g.phase === 'place' ? [pickGear('core', '电芯'), pickGear('coat', '外套')] : null,
    placing() && S.g.spots.has(p.name) ? el('p', { style: 'margin:10px 0 0' }, el('button', { textContent: '撤下来', onclick: () => { S.g.remove(p.name); render(); } })) : null);
}
// 换了装备要重算面板，站位照旧
function reload() {
  const spots = [...S.g.spots], seat = S.g.seat?.name, sel = S.sel;
  S.g = openNight(S.o); S.g.setSeat(seat); for (const [n, c] of spots) S.g.place(n, c);
  S.sel = sel;
  if (S.link?.linked) S.link.send('save', { 局号: S.o.id, 存档: S.o.save }); else if (S.home) { S.home.存档 = S.o.save; keepHome(); }
  render();
}

function fight() { if (!S.g.spots.size) return hint('先放人上去'); S.sel = null; S.acc = 0; S.g.startWave(); hint(''); render(); }

// ── 三选一、结算 ──
function showDeal() {
  const g = S.g, box = el('div', { class: 'deal' }, el('h2', {}, `第${'一二三四五'[g.wave - 1]}波清了，选一个带进下一波`), el('div', { class: 'cards' }, g.offer.map(id => el('button', { onclick: () => { g.pick(id); $('sheet').hidden = true; view.setLights(g.lights); hint('可以重新站位，好了就接着打'); render(); } }, el('strong', {}, BOOST[id].name), el('span', {}, BOOST[id].say)))));
  $('sheet').replaceChildren(box); $('sheet').hidden = false; box.querySelector('.cards button')?.focus({ preventScroll: true });
}
function showEnd() {
  const { change, report: r } = S.done, g = S.g, days = Object.entries(r.躺几天);
  const line = (a, b) => (b ? [el('dt', {}, a), el('dd', {}, b)] : null);
  const box = el('div', { class: 'end' }, el('h1', {}, r.胜 ? '守住了' : '没守住'), el('p', {}, r.一句话), r.经过.length ? el('ul', {}, r.经过.map(t => el('li', {}, t))) : null,
    el('dl', {}, line('灯', `亮着 ${g.lights} 盏，灭了 ${r.灭灯} 盏`), line('用时', `${Math.floor(r.时长 / 60)} 分 ${r.时长 % 60} 秒`), line('功劳', r.功), line('要躺的', days.map(([n, d]) => `${n} ${d} 天`).join('，')), line('升级', change.ups.map(u => `${u.name} ${u.to} 级`).join('，')), line('得到', change.loot.map(id => ITEM[id].name).join('，'))),
    S.link?.linked ? el('button', { class: 'go', textContent: '回蜂巢', onclick: () => S.link.send('close') }) : el('button', { class: 'go', textContent: r.胜 ? '下一晚' : '歇一天再来', onclick: beginHome }));
  $('sheet').replaceChildren(box); $('sheet').hidden = false; hint(''); box.querySelector('.go')?.focus({ preventScroll: true });
}

// ── 拖 ──
const touches = new Map(); let cam = null;
function armDrag(name, e, fromList) { S.arm = { name, x: e.clientX, y: e.clientY, id: e.pointerId, fromList, touch: e.pointerType === 'touch' }; }
function moveDrag(e) {
  const a = S.arm;
  if (a && a.id === e.pointerId && !S.drag) {
    const dx = e.clientX - a.x, dy = e.clientY - a.y;
    // 手机上竖着划是滚名单，横着拖才算拿起来
    if (Math.hypot(dx, dy) > 8 && !(a.fromList && a.touch && Math.abs(dy) > Math.abs(dx))) { S.drag = { name: a.name, cell: null }; S.sel = a.name; if (a.fromList) { S.ghost = el('div', { class: 'ghost', textContent: mark(a.name) }); S.ghost.style.background = ROLE_COLOR[S.g.who(a.name).cls.role]; document.body.append(S.ghost); } }
  }
  if (!S.drag) return false;
  e.preventDefault?.();
  if (S.ghost) { S.ghost.style.left = `${e.clientX}px`; S.ghost.style.top = `${e.clientY}px`; }
  const r = $('view').getBoundingClientRect(), over = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom, cell = over ? view.pick(e.clientX, e.clientY).cell : null;
  if (key(cell ?? [-9, -9]) !== key(S.drag.cell ?? [-9, -9])) { S.drag.cell = cell; relight(); }
  S.drag.over = over;
  return true;
}
function endDrag() {
  const d = S.drag; S.arm = null; S.ghost?.remove(); S.ghost = null;
  if (!d) return false;
  S.drag = null; S.justDragged = true; setTimeout(() => { S.justDragged = false; }, 0);
  if (d.cell && S.g.place(d.name, d.cell)) S.sel = null;
  else if (d.cell) hint(S.g.field.tiles.get(key(d.cell))?.door ? '核心门口不能站人' : S.g.who(d.name).cls.place === 'road' ? '她要站在路上' : S.g.spots.size >= S.g.slots && !S.g.spots.has(d.name) ? `最多上 ${S.g.slots} 个人` : '她要站在高台上');
  render(); return true;
}
function wire() {
  const c = $('view');
  c.addEventListener('pointerdown', e => {
    c.setPointerCapture(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 1) {
      const hit = placing() && e.button === 0 ? view.pick(e.clientX, e.clientY) : null;
      const who = hit && (hit.name ?? [...S.g.spots].find(([, at]) => hit.cell && key(at) === key(hit.cell))?.[0]);
      if (who) armDrag(who, e, false);
      cam = { x: e.clientX, y: e.clientY, moved: 0, slide: e.button === 2 || e.shiftKey, tap: true };
    } else { S.arm = null; cam = { tap: false, pinch: spread(), mid: middle() }; }
  });
  const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }, middle = () => { const [a, b] = [...touches.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  c.addEventListener('pointermove', e => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (S.arm || S.drag) { moveDrag(e); return; }
    if (!cam) return;
    if (touches.size >= 2 && cam.pinch) { const s = spread(), m = middle(); view.scale(cam.pinch / s); view.slide(m[0] - cam.mid[0], m[1] - cam.mid[1]); cam.pinch = s; cam.mid = m; return; }
    const dx = e.clientX - cam.x, dy = e.clientY - cam.y; cam.moved += Math.abs(dx) + Math.abs(dy); cam.x = e.clientX; cam.y = e.clientY;
    if (cam.moved > 6) { cam.tap = false; c.classList.add('drag'); cam.slide ? view.slide(dx, dy) : view.turn(dx, dy); }
  });
  const up = e => {
    if (!touches.delete(e.pointerId)) return;
    c.classList.remove('drag');
    if (endDrag()) { cam = null; return; }
    if (e.type === 'pointerup' && cam?.tap && !touches.size) tap(e.clientX, e.clientY);
    cam = touches.size ? { tap: false, x: [...touches.values()][0][0], y: [...touches.values()][0][1], moved: 99 } : null;
  };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('contextmenu', e => e.preventDefault());
  c.addEventListener('wheel', e => { e.preventDefault(); view.scale(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022)); }, { passive: false });
  addEventListener('pointermove', e => { if (S.arm?.fromList) moveDrag(e); }, { passive: false });
  addEventListener('pointerup', () => { if (S.arm?.fromList) endDrag(); }); addEventListener('pointercancel', () => { if (S.arm?.fromList) { S.drag = null; endDrag(); } });
  $('home').onclick = () => view.home();
  $('tone').onclick = () => tone(!view.dark);
  addEventListener('keydown', e => { if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || S.g?.phase !== 'fight') return; if (e.code === 'Space') { e.preventDefault(); S.paused = !S.paused; render(); } const n = { Digit1: 1, Digit2: 2, Digit3: 4 }[e.code]; if (n) { S.speed = n; S.paused = false; render(); } });
}
function tap(x, y) {
  const g = S.g, hit = view.pick(x, y), who = hit.name ?? [...g.spots].find(([, at]) => hit.cell && key(at) === key(hit.cell))?.[0];
  if (placing() && S.sel && hit.cell && !hit.name && S.sel !== who && g.canPlace(S.sel, hit.cell)) { g.place(S.sel, hit.cell); S.sel = null; hint(''); return render(); }
  if (placing() && S.sel && hit.cell && !who && !g.canPlace(S.sel, hit.cell)) { const p = g.who(S.sel); hint(g.spots.size >= g.slots && !g.spots.has(S.sel) ? `最多上 ${g.slots} 个人，先撤一个` : g.field.tiles.get(key(hit.cell))?.door ? '核心门口不能站人' : p.cls.place === 'road' ? '她要站在路上' : '她要站在高台上'); return; }
  S.sel = who && S.sel !== who ? who : null; render();
}
function tone(dark) { document.documentElement.dataset.tone = dark ? 'dark' : 'light'; if (view) { view.theme(dark); if (S.g) { view.setLights(S.g.lights); relight(); } } try { localStorage.setItem(`${HOME_KEY}-tone`, dark ? 'dark' : 'light'); } catch { /* 不让存就算了 */ } }

// ── 每一帧 ──
let last = 0, meters = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000 || 0.016); last = now;
  tickOnce(dt); requestAnimationFrame(frame);
}
function tickOnce(dt) {
  const g = S.g; if (!g) return;
  if (g.phase === 'fight') {
    if (!S.paused) { S.acc += dt * S.speed; while (S.acc >= TICK && g.phase === 'fight') { g.step(); S.acc -= TICK; } }
    const ev = g.battle.events.splice(0);
    view.setUnits(g.battle.units.map(u => ({ person: u.person, cell: u.at, hp: u.hp / u.now.hp, charge: u.active > 0 ? u.active / u.now.last : u.charge / u.cls.skill.need, active: u.active > 0, down: u.down })), dt);
    view.setFoes(g.battle.foes, dt); view.setTraps(g.battle.traps); view.play(ev);
    for (const e of ev) { if (e.type === 'cast') float(e.unit, e.name); if (e.type === 'down') float(e.unit, '断线', true); if (e.type === 'leak') { view.setLights(g.lights); renderLamps(); } }
    $('clock').textContent = `第 ${g.battle.wave + 1} / ${WAVES} 波，${g.battle.waveTime.toFixed(0)} 秒`;
    if ((meters += dt) > 0.15) { meters = 0; for (const u of g.battle.units) { const m = $(`st-${g.people.indexOf(u.person)}`)?.querySelectorAll('i'); if (m) { m[0].style.width = `${100 * Math.max(0, u.hp / u.now.hp)}%`; m[1].style.width = `${u.down ? 0 : 100 * Math.min(1, u.active > 0 ? u.active / u.now.last : u.charge / u.cls.skill.need)}%`; } } }
    if (g.phase !== 'fight') { S.sel = null; view.setLights(g.lights); render(); if (g.phase === 'done') finish(); else { showDeal(); hint(''); } }
  } else {
    const list = [...g.spots].map(([n, cell]) => { const p = g.who(n); return { person: p, cell: S.drag?.name === n && S.drag.cell && g.canPlace(n, S.drag.cell) ? S.drag.cell : cell, hp: p.body.hpRate, charge: p.body.charge / p.cls.skill.need, active: false, down: false, lift: S.drag?.name === n, bars: g.wave > 0 }; });
    view.setUnits(list, dt); view.setFoes([], dt); view.setTraps([]);
    $('clock').textContent = g.phase === 'done' ? '' : g.wave ? `打完 ${g.wave} / ${WAVES} 波` : '';
  }
  view.draw(dt, { flow: g.phase !== 'fight' });
}

// ── 启动 ──
// 开不了 3D 的设备：画面全是空动作，名单、自动站位、三选一、跳过照样能用
const blind = dark => new Proxy({ blind: true, dark, pick: () => ({ name: null, cell: null }), screen: () => null }, { get: (o, k) => (k in o ? o[k] : () => null) });
function boot() {
  let dark = matchMedia('(prefers-color-scheme: dark)').matches; try { const t = localStorage.getItem(`${HOME_KEY}-tone`); if (t) dark = t === 'dark'; } catch { /* 不让读就跟系统走 */ }
  document.documentElement.dataset.tone = dark ? 'dark' : 'light';
  try { view = new View($('view'), { dark }); } catch (e) { view = blind(dark); console.error(e); }
  wire();
  S.link = connect({ onOpen: d => { S.home = null; begin(d); } });
  // 不是从卡里开的，就用自带的名单和本地存档
  if (!S.link) beginHome(); else { hint('等蜂巢把名单递过来……'); setTimeout(() => { if (!S.g) beginHome(); }, 4000); }
  // 调试用：在控制台里看状态、手动走一帧
  window.HoneycombTD = { state: S, tick: tickOnce, begin, readSave, fresh, pick: (x, y) => view.pick(x, y), screen: n => view.screen(n), camera: () => ({ yaw: view.yaw, pitch: view.pitch, zoom: view.zoom }) };
  if (!new URLSearchParams(location.search).has('still')) requestAnimationFrame(frame);
}
boot();
