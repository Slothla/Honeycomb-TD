// 3D 画面。只读战场的状态，不改规则。
// 以后有立绘了：人的 face 填图片地址，立牌会自动换成那张图（透明底 PNG 或 WebP）。
import * as T from '../vendor/three.js';
import { center, key, dist } from './hex.js';
import { along } from './maps.js';

export const ROLE_COLOR = { guard: '#3f6f97', fire: '#b9603a', field: '#2f8a83', mend: '#5f9550', power: '#b98a22' };
const LOOK = {
  light: { bg: '#dfe6eb', floor: '#d3dce2', road: '#a9b8c3', deck: '#f3f7f9', side: '#b9c6cf', lip: '#90a2af', sky: '#ffffff', ground: '#a9bac6', sun: 2.1, amb: 1.5, foe: '#1a1522', rim: '#6d61ad', arrow: '#4b5a66', sly: '#6d4fd0', door: '#ffd9a0', ink: '#1c2329' },
  dark: { bg: '#161b20', floor: '#1b2127', road: '#34404a', deck: '#5d6c78', side: '#434f59', lip: '#2b353d', sky: '#dfe9f2', ground: '#28323b', sun: 1.7, amb: 1.15, foe: '#0b0910', rim: '#9a8ee0', arrow: '#9fb0bd', sly: '#b7a5ff', door: '#ffc98a', ink: '#eef3f6' },
};
const AMBER = '#e0a12e', TOP = { road: 0.12, deck: 0.85, rift: 0.06, core: 0.2 };
const PITCH = 1.08, BEHIND = 6;      // BEHIND：只画被别的东西挡住的那部分，高台后面的人和影子靠它透出来
const HEX = 0.545, still = matchMedia('(prefers-reduced-motion: reduce)').matches;

function hexShape(r) {
  const s = new T.Shape();
  for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6, x = r * Math.cos(a), y = r * Math.sin(a); k ? s.lineTo(x, y) : s.moveTo(x, y); }
  s.closePath(); return s;
}
function prism(r, h) {
  const g = new T.ExtrudeGeometry(hexShape(r - 0.025), { depth: h - 0.025, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2, curveSegments: 1 });
  g.rotateX(-Math.PI / 2); return g;
}
const plate = r => { const g = new T.CircleGeometry(r, 6); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI / 6); return g; };

// 立牌上的字母牌
function cardTexture(p) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 320;
  const x = c.getContext('2d'), col = ROLE_COLOR[p.cls.role], cut = 34;
  const path = m => { x.beginPath(); x.moveTo(cut + m, m); x.lineTo(256 - cut - m, m); x.lineTo(256 - m, cut + m); x.lineTo(256 - m, 320 - cut - m); x.lineTo(256 - cut - m, 320 - m); x.lineTo(cut + m, 320 - m); x.lineTo(m, 320 - cut - m); x.lineTo(m, cut + m); x.closePath(); };
  path(2); x.fillStyle = '#f7fafb'; x.fill();
  path(13); x.fillStyle = col; x.fill();
  x.save(); path(13); x.clip(); x.fillStyle = 'rgba(255,255,255,.93)'; x.fillRect(0, 226, 256, 94); x.restore();
  const mark = /^[\x00-\x7f]/.test(p.name) ? p.name.slice(0, 2) : [...p.name].slice(0, 2).join('');
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
  x.font = `600 ${mark.length > 1 && !/^[\x00-\x7f]/.test(mark) ? 92 : 124}px system-ui,"PingFang SC","Microsoft YaHei",sans-serif`; x.fillText(mark, 128, 126);
  x.fillStyle = '#1c2329'; x.font = '600 52px system-ui,"PingFang SC","Microsoft YaHei",sans-serif'; x.fillText(p.cls.name, 128, 268);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}

export class View {
  constructor(canvas, { dark = false } = {}) {
    this.canvas = canvas;
    this.gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    this.gl.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = T.PCFSoftShadowMap;
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera(34, 1, 0.1, 80);
    this.hemi = new T.HemisphereLight('#fff', '#999', 1); this.scene.add(this.hemi);
    this.sun = new T.DirectionalLight('#fff', 2); this.sun.position.set(-4.5, 10, 4); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1536, 1536); Object.assign(this.sun.shadow.camera, { left: -7.5, right: 7.5, top: 7.5, bottom: -7.5, near: 1, far: 26 }); this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun);
    this.board = new T.Group(); this.actors = new T.Group(); this.fxg = new T.Group(); this.scene.add(this.board, this.actors, this.fxg);
    this.units = new Map(); this.foes = new Map(); this.cards = new Map(); this.time = 0; this.dying = [];
    this.yaw = 0; this.pitch = PITCH; this.zoom = 1; this.pan = new T.Vector3(); this.base = 14;
    this.geo = {
      ped: prism(0.37, 0.07), card: new T.PlaneGeometry(0.64, 0.8), bar: new T.PlaneGeometry(1, 1), beam: new T.BoxGeometry(1, 1, 1), ring: new T.RingGeometry(0.86, 1, 40), plate: plate(HEX * 0.98), edge: (() => { const g = new T.RingGeometry(HEX * 0.84, HEX * 1.0, 6); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI / 6); return g; })(),
    };
    this.geo.card.translate(0, 0.4, 0); this.geo.ring.rotateX(-Math.PI / 2);
    this.beams = this.pool(56, () => new T.Mesh(this.geo.beam, new T.MeshBasicMaterial({ transparent: true, depthWrite: false })));
    this.rings = this.pool(28, () => new T.Mesh(this.geo.ring, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide })));
    this.ray = new T.Raycaster(); this.v = new T.Vector3(); this.m = new T.Matrix4();
    this.theme(dark);
  }
  pool(n, make) { const list = Array.from({ length: n }, () => { const m = make(); m.visible = false; m.life = 0; this.fxg.add(m); return m; }); let i = 0; return { list, get: () => list[i++ % n] }; }

  theme(dark) {
    this.look = LOOK[dark ? 'dark' : 'light']; this.dark = dark;
    this.scene.background = new T.Color(this.look.floor); this.scene.fog = new T.Fog(this.look.floor, 26, 70);
    this.hemi.color.set(this.look.sky); this.hemi.groundColor.set(this.look.ground); this.hemi.intensity = this.look.amb; this.sun.intensity = this.look.sun;
    if (this.field) { this.setMap(this.field); }
    for (const [id, o] of this.foes) { this.actors.remove(o); this.foes.delete(id); }
  }

  // ── 棋盘 ──
  setMap(field) {
    this.field = field; this.board.clear(); this.spin = [];
    const xs = [], ys = [];
    for (const t of field.tiles.values()) { const [x, y] = center(t.cell); xs.push(x); ys.push(y); }
    this.mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    // 镜头要装得下的点：每格的左右和底边，加上站在上面的人的头顶
    this.edges = [...field.tiles.values()].flatMap(t => { const [x, z] = this.xz(t.cell), y = TOP[t.kind]; return [[x - 0.6, y, z], [x + 0.6, y, z], [x, -0.1, z + 0.62], [x, y + (t.kind === 'core' ? 1.1 : 0.95), z]]; });
    { const [x, z] = this.xz(field.core); this.edges.push([x - 1.5, 0, z + 1.1], [x + 1.5, 0, z + 1.1]); }
    const L = this.look, mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.82, metalness: 0.04, ...o });
    const floor = new T.Mesh(new T.PlaneGeometry(240, 240), mat(L.floor, { roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.16; floor.receiveShadow = true; this.board.add(floor);
    this.hit = [];
    for (const kind of ['road', 'deck']) {
      const list = [...field.tiles.values()].filter(t => t.kind === kind);
      const im = new T.InstancedMesh(prism(HEX, TOP[kind] + 0.12), [mat(L[kind]), mat(L.side)], list.length);
      list.forEach((t, i) => { const [x, z] = this.xz(t.cell); im.setMatrixAt(i, this.m.makeTranslation(x, -0.12, z)); if (kind === 'road') im.setColorAt(i, new T.Color(t.door ? L.door : '#fff')); });
      im.castShadow = im.receiveShadow = true; im.userData.cells = list.map(t => t.cell); this.board.add(im); this.hit.push(im);
    }
    const decks = [...field.tiles.values()].filter(t => t.kind === 'deck'), lip = new T.InstancedMesh(prism(HEX + 0.012, 0.09), mat(L.lip), decks.length);
    decks.forEach((t, i) => { const [x, z] = this.xz(t.cell); lip.setMatrixAt(i, this.m.makeTranslation(x, TOP.deck - 0.2, z)); }); lip.receiveShadow = true; this.board.add(lip);
    for (const t of field.tiles.values()) if (t.kind === 'rift') this.board.add(this.rift(t.cell));
    this.board.add(this.core(field.core));
    // 路上的小箭头，看得出往哪走。另外备一串给会绕路的
    const cone = k => { const g = new T.ConeGeometry(0.1 * k, 0.2 * k, 3); g.rotateX(Math.PI / 2); g.scale(1, 0.12, 1); return g; };
    const flock = (n, k, opacity) => { const im = new T.InstancedMesh(cone(k), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity, depthWrite: false }), n); im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.frustumCulled = false; this.board.add(im); return im; };
    this.arrows = field.lanes.map(lane => ({ lane, n: lane.length - 2, im: flock(lane.length - 2, 1, 0.6) }));
    this.detour = flock(160, 1.45, 0.95); this.flows = null;
    this.veiled = flock(160, 1.45, 0.4); this.veiled.instanceMatrix = this.detour.instanceMatrix; this.veiled.material.depthFunc = BEHIND; this.veiled.renderOrder = 3;      // 高台挡住的那几个也透出来
    this.marks = new T.Group(); this.board.add(this.marks);
    this.fit();
  }
  // flows 来自 maps.js 的 flowOf：一排影子撞上人以后，后面的箭头变淡；会绕路的另走一串紫箭头
  setFlow(flows) { this.flows = flows; }
  drawFlow(on) {
    if (!this.arrows) return;
    const shift = still ? 0.5 : this.time * 0.7 % 1, up = new T.Vector3(0, 1, 0), q = new T.Quaternion(), s = new T.Vector3(1, 1, 1), at = new T.Vector3();
    const full = new T.Color(this.look.arrow), faint = full.clone().lerp(new T.Color(this.look.road), 0.8), sly = new T.Color(this.look.sly);
    const put = (im, i, cells, d, color, lift) => { const a = along(cells, d), b = along(cells, d + 0.1); q.setFromAxisAngle(up, Math.atan2(b[0] - a[0], b[1] - a[1])); im.setMatrixAt(i, this.m.compose(at.set(a[0] - this.mid[0], TOP.road + lift, a[1] - this.mid[1]), q, s)); im.setColorAt(i, color); };
    this.arrows.forEach(({ lane, im, n }, k) => {
      im.visible = on; if (!on) return;
      const stop = this.flows?.[k]?.stop ?? -1;
      for (let i = 0; i < n; i++) { const d = i + 0.6 + shift; put(im, i, lane, d, stop >= 0 && d > stop - 0.5 ? faint : full, 0.02); }
      im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
    });
    let n = 0; const ways = on ? (this.flows ?? []).map(f => f.way).filter(Boolean) : [];
    for (const way of ways) for (let i = 0; i < way.length - 1 && n < 160; i++) put(this.detour, n++, way, i + shift, sly, 0.035);
    for (const im of [this.detour, this.veiled]) { im.count = n; im.visible = n > 0; } this.veiled.instanceColor = this.detour.instanceColor;
    if (n) { this.detour.instanceMatrix.needsUpdate = true; this.detour.instanceColor.needsUpdate = true; }
  }
  xz(cell) { const [x, y] = center(cell); return [x - this.mid[0], y - this.mid[1]]; }
  top(cell) { return TOP[this.field.tiles.get(key(cell))?.kind ?? 'road']; }
  rift(cell) {
    const g = new T.Group(), [x, z] = this.xz(cell); g.position.set(x, 0, z);
    const hole = new T.Mesh(prism(HEX, 0.18), new T.MeshStandardMaterial({ color: '#0d0a14', roughness: 0.5 })); hole.position.y = -0.12; g.add(hole);
    // 一扇立着的六边形门，门里是黑的，对着路的方向
    const lane = this.field.lanes.find(l => key(l[0]) === key(cell)), [nx, nz] = this.xz(lane[1]), gate = new T.Group(); gate.position.y = 0.66; gate.rotation.y = Math.atan2(nx - x, nz - z) * 0.45; g.add(gate);
    const ink = new T.Mesh(new T.CircleGeometry(0.58, 6), new T.MeshBasicMaterial({ color: '#0d0a14', side: T.DoubleSide })); gate.add(ink);
    const rim = new T.Mesh(new T.TorusGeometry(0.6, 0.045, 6, 6), new T.MeshStandardMaterial({ color: this.look.deck, roughness: 0.5 })); rim.castShadow = true; gate.add(rim);
    this.spin ??= []; for (let i = 0; i < 3; i++) { const r = new T.Mesh(new T.TorusGeometry(0.16 + i * 0.13, 0.009, 4, 6), new T.MeshBasicMaterial({ color: this.look.rim })); r.position.z = 0.012; gate.add(r); this.spin.push([r, (i % 2 ? -1 : 1) * (0.5 + i * 0.2)]); }
    return g;
  }
  core(cell) {
    const g = new T.Group(), [x, z] = this.xz(cell); g.position.set(x, 0, z);
    const base = new T.Mesh(prism(HEX, 0.32), new T.MeshStandardMaterial({ color: this.look.deck, roughness: 0.6 })); base.position.y = -0.12; base.castShadow = base.receiveShadow = true; g.add(base);
    this.gem = new T.Mesh(new T.OctahedronGeometry(0.3, 0), new T.MeshStandardMaterial({ color: AMBER, emissive: AMBER, emissiveIntensity: 0.55, roughness: 0.35 })); this.gem.position.y = 0.62; this.gem.scale.y = 1.35; this.gem.castShadow = true; g.add(this.gem);
    this.lamps = Array.from({ length: 10 }, (_, i) => { const m = new T.Mesh(prism(0.115, 0.1), new T.MeshStandardMaterial({ color: '#888' })); m.position.set((i - 4.5) * 0.29, -0.1, 0.95 + Math.abs(i - 4.5) * -0.035); m.castShadow = true; g.add(m); return m; });
    return g;
  }
  setLights(n) { this.lamps?.forEach((m, i) => { const on = i < n; m.material.color.set(on ? AMBER : this.look.side); m.material.emissive.set(on ? AMBER : '#000'); m.material.emissiveIntensity = on ? 0.7 : 0; }); if (this.gem) this.gem.material.emissiveIntensity = 0.12 + 0.05 * n; }

  // 高亮：spots 能站的格子，range 射程，hover 拖到哪
  mark({ spots = [], range = [], hover = null } = {}) {
    this.marks.clear();
    const add = (cell, geo, color, opacity, lift, through = false) => { const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: !through })), [x, z] = this.xz(cell); m.position.set(x, this.top(cell) + lift, z); this.marks.add(m); };
    for (const c of range) add(c, this.geo.plate, AMBER, 0.24, 0.006);
    for (const c of spots) add(c, this.geo.edge, AMBER, 0.95, 0.01, true);
    if (hover) add(hover, this.geo.plate, AMBER, 0.55, 0.014, true);
  }

  // ── 人 ──
  card(p) {
    const id = p.face ? `img:${p.face}` : `${p.name}/${p.cls.id}`;
    if (!this.cards.has(id)) {
      const made = { map: cardTexture(p), art: false }; this.cards.set(id, made);
      if (p.face) new T.TextureLoader().setCrossOrigin('anonymous').load(p.face, t => { t.colorSpace = T.SRGBColorSpace; made.map = t; made.art = true; made.ratio = t.image.width / t.image.height; for (const o of this.units.values()) if (o.cardId === id) this.dress(o, made); }, undefined, () => {});
    }
    return [id, this.cards.get(id)];
  }
  dress(o, c) { for (const m of [o.card, o.ghost]) { m.material.map = c.map; m.material.needsUpdate = true; } if (c.art) { const h = 1.35; o.card.scale.set(h * c.ratio / 0.64, h / 0.8, 1); o.bars.position.y = h + 0.1; } }
  makeUnit(p) {
    const g = new T.Group(), col = ROLE_COLOR[p.cls.role], [cardId, c] = this.card(p);
    const ped = new T.Mesh(this.geo.ped, new T.MeshStandardMaterial({ color: col, roughness: 0.55 })); ped.castShadow = ped.receiveShadow = true; g.add(ped);
    const glow = new T.Mesh(this.geo.ring, new T.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false })); glow.scale.setScalar(0.5); glow.position.y = 0.09; g.add(glow);
    const stand = new T.Group(); stand.position.y = 0.07; g.add(stand);
    const card = new T.Mesh(this.geo.card, new T.MeshBasicMaterial({ map: c.map, transparent: true, alphaTest: 0.35, side: T.DoubleSide })); card.castShadow = true; stand.add(card);
    const ghost = new T.Mesh(this.geo.card, new T.MeshBasicMaterial({ map: c.map, transparent: true, opacity: 0.5, alphaTest: 0.2, side: T.DoubleSide, depthFunc: BEHIND, depthWrite: false })); ghost.renderOrder = 5; card.add(ghost);
    const bars = new T.Group(); bars.position.set(0, 0.92, 0.01); stand.add(bars);
    const bar = (y, h, color) => { const m = new T.Mesh(this.geo.bar, new T.MeshBasicMaterial({ color, depthTest: false, transparent: true })); m.position.y = y; m.scale.set(0.6, h, 1); m.renderOrder = 6; bars.add(m); return m; };
    bar(0, 0.062, '#1c2329'); const hp = bar(0, 0.042, '#6fb35c'); hp.renderOrder = 7; bar(-0.06, 0.044, '#1c2329'); const mp = bar(-0.06, 0.026, AMBER); mp.renderOrder = 7;
    const o = Object.assign(g, { ped, glow, stand, card, ghost, bars, hp, mp, cardId, fall: 0, pop: 0 });
    this.dress(o, c); this.actors.add(g); return o;
  }
  // list: [{ person, cell, hp 0-1, charge 0-1, active, down, lift }]
  setUnits(list, dt) {
    const seen = new Set();
    for (const u of list) {
      seen.add(u.person.name);
      let o = this.units.get(u.person.name); const fresh = !o;
      if (!o) { o = this.makeUnit(u.person); this.units.set(u.person.name, o); }
      const [x, z] = this.xz(u.cell), y = this.top(u.cell) + (u.lift ? 0.35 : 0);
      if (fresh) { o.position.set(x, y + 0.5, z); }
      const k = Math.min(1, dt * 14); o.position.x += (x - o.position.x) * k; o.position.y += (y - o.position.y) * k; o.position.z += (z - o.position.z) * k;
      o.fall += ((u.down ? 1 : 0) - o.fall) * Math.min(1, dt * 7);
      o.card.material.opacity = 1 - o.fall * 0.62; o.ghost.visible = o.fall < 0.3; o.bars.visible = !u.down && u.bars !== false;
      o.stand.rotation.set(-this.lean() - o.fall * 1.1, this.yaw, 0, 'YXZ');
      const w = 0.57; for (const [m, v] of [[o.hp, u.hp], [o.mp, u.charge]]) { const s = Math.max(0.001, Math.min(1, v)) * w; m.scale.x = s; m.position.x = (s - w) / 2; }
      o.hp.material.color.set(u.hp > 0.5 ? '#6fb35c' : u.hp > 0.25 ? '#d9a13a' : '#cc5a45');
      o.glow.material.opacity += ((u.active ? 0.95 : 0) - o.glow.material.opacity) * Math.min(1, dt * 10); o.glow.scale.setScalar(0.5 + 0.03 * Math.sin(this.time * 6));
      o.pop = Math.max(0, o.pop - dt * 4); o.card.position.y = 0.05 * Math.sin(o.pop * Math.PI);
    }
    for (const [name, o] of this.units) if (!seen.has(name)) { this.actors.remove(o); this.units.delete(name); }
  }
  lean() { return Math.max(0, this.pitch - 0.35) * 0.62; }

  // ── 影子 ──
  makeFoe(f) {
    const g = new T.Group(), L = this.look, skin = () => new T.MeshStandardMaterial({ color: L.foe, roughness: 0.38, metalness: 0.15 });
    const add = (geo, s = 1.1, m = skin()) => { const a = new T.Mesh(geo, m); a.castShadow = true; const r = new T.Mesh(geo, new T.MeshBasicMaterial({ color: L.rim, side: T.BackSide })); r.scale.setScalar(this.dark ? 1 + (s - 1) * 1.9 : s); a.add(r); const x = new T.Mesh(geo, new T.MeshBasicMaterial({ color: L.rim, transparent: true, opacity: 0.5, depthFunc: BEHIND, depthWrite: false })); x.renderOrder = 4; a.add(x); g.add(a); return a; };
    const k = f.kind; let y = 0.24;
    if (k === 'shade') g.body = add(new T.IcosahedronGeometry(0.2, 1), 1.13);
    if (k === 'swift') { const c = new T.ConeGeometry(0.13, 0.46, 5); c.rotateX(Math.PI / 2); g.body = add(c, 1.16); y = 0.2; }
    if (k === 'swarm') { g.body = add(new T.TetrahedronGeometry(0.14), 1.2); y = 0.15; }
    if (k === 'husk') { g.body = add(new T.DodecahedronGeometry(0.25, 0), 1.1); const s = add(new T.CylinderGeometry(0.3, 0.33, 0.16, 6), 1.07); s.position.y = -0.06; y = 0.3; }
    if (k === 'spit') { g.body = add(new T.IcosahedronGeometry(0.17, 0), 1.15); const t = new T.Mesh(new T.TorusGeometry(0.27, 0.025, 6, 20), new T.MeshBasicMaterial({ color: L.rim })); t.rotation.x = 1.2; g.add(t); g.halo = t; y = 0.34; }
    if (k === 'veil') g.body = add(new T.IcosahedronGeometry(0.2, 1), 1.13);
    if (k === 'drift') { const o = new T.OctahedronGeometry(0.24, 0); o.scale(1, 0.5, 1); g.body = add(o, 1.13); y = 0.95; }
    if (k === 'maw') { g.body = add(new T.IcosahedronGeometry(0.44, 1), 1.07); const t = add(new T.TorusGeometry(0.5, 0.06, 6, 6), 1.03); t.rotation.x = Math.PI / 2; g.halo = t; y = 0.55; }
    const spot = new T.Mesh(this.geo.plate, new T.MeshBasicMaterial({ color: L.rim, transparent: true, opacity: this.dark ? 0.42 : 0.3, depthWrite: false })); spot.scale.setScalar(k === 'maw' ? 1.15 : 0.46); g.add(spot); g.spot = spot;
    const bars = new T.Group(), mk = c => { const m = new T.Mesh(this.geo.bar, new T.MeshBasicMaterial({ color: c, depthTest: false, transparent: true })); m.renderOrder = 6; bars.add(m); return m; };
    const w = k === 'maw' ? 0.9 : 0.4; const back = mk('#1c2329'); back.scale.set(w + 0.04, 0.06, 1); const hp = mk('#c9c2ea'); hp.renderOrder = 7; hp.scale.set(w, 0.034, 1);
    bars.position.y = k === 'maw' ? 0.75 : 0.36; g.add(bars);
    const h = Math.imul(f.id, 2654435761) >>> 0; g.off = [((h & 255) / 255 - 0.5) * 0.34, ((h >> 8 & 255) / 255 - 0.5) * 0.34];
    Object.assign(g, { bars, hp, w, y, kind: k, grow: 0 }); this.actors.add(g); return g;
  }
  setFoes(list, dt) {
    const seen = new Set();
    for (const f of list) {
      if (f.gone) continue;
      seen.add(f.id);
      let o = this.foes.get(f.id); if (!o) { o = this.makeFoe(f); this.foes.set(f.id, o); }
      const [x, z] = along(f.lane, f.d), [x2, z2] = along(f.lane, f.d + 0.2), boss = f.def.boss ? 0 : 1;
      const px = x - this.mid[0] + o.off[0] * boss, pz = z - this.mid[1] + o.off[1] * boss, bob = still ? 0 : Math.sin(this.time * 5 + f.id) * 0.025;
      const py = 0.12 + o.y + bob, ease = o.grow ? Math.min(1, dt * 16) : 1; o.position.set(o.position.x + (px - o.position.x) * ease, py, o.position.z + (pz - o.position.z) * ease);
      if (f.d < f.lane.length - 1.2) o.body.rotation.y = Math.atan2(x2 - x, z2 - z);
      o.spot.position.y = 0.015 - o.y - bob;
      if (o.halo && !still) o.halo.rotation.z += dt * 1.5;
      o.grow = Math.min(1, o.grow + dt * 4); o.scale.setScalar(o.grow * (f.stun > 0 ? 0.94 : 1));
      const seenNow = !f.def.veiled || f.by || f.seen > 0; o.body.material.transparent = !seenNow; o.body.material.opacity = seenNow ? 1 : 0.22; o.body.children[0].visible = seenNow;
      o.body.material.emissive.set(f.stun > 0 ? '#3b6f8f' : f.slowed ? '#23465a' : f.weak > 0 ? '#6b4a10' : '#000');
      const r = Math.max(0, f.hp / f.hpMax); o.bars.visible = r < 0.999; o.hp.scale.x = Math.max(0.001, r * o.w); o.hp.position.x = (r - 1) * o.w / 2; o.bars.rotation.set(-this.pitch, this.yaw, 0, 'YXZ');
    }
    for (const [id, o] of this.foes) if (!seen.has(id)) { this.foes.delete(id); this.dying.push(o); }
    this.dying = this.dying.filter(o => { const s = o.scale.x - dt * 6; if (s <= 0.02) { this.actors.remove(o); return false; } o.scale.setScalar(s); o.position.y += dt * 0.7; return true; });
  }
  setTraps(list) { this.trapg ??= (() => { const g = new T.Group(); this.actors.add(g); return g; })(); if (this.trapg.children.length === list.length) return; this.trapg.clear(); for (const t of list) { const m = new T.Mesh(this.geo.edge, new T.MeshBasicMaterial({ color: ROLE_COLOR.field })); const [x, z] = this.xz(t.at); m.position.set(x, TOP.road + 0.015, z); m.scale.setScalar(0.6); this.trapg.add(m); } }

  // ── 特效 ──
  spotOf(id, foe) { const o = foe ? this.foes.get(id) ?? this.dying.find(d => d.fid === id) : this.units.get(id); return o ? this.v.clone().copy(o.position).add(new T.Vector3(0, foe ? 0 : 0.55, 0)) : null; }
  beam(a, b, color, w = 0.035, life = 0.14) { if (!a || !b) return; const m = this.beams.get(); m.visible = true; m.life = m.full = life; m.material.color.set(color); m.position.copy(a).lerp(b, 0.5); m.scale.set(w, w, a.distanceTo(b)); m.lookAt(b); }
  ring(p, r, color, life = 0.45) { if (!p) return; const m = this.rings.get(); m.visible = true; m.life = m.full = life; m.max = r; m.material.color.set(color); m.position.copy(p); }
  play(events) {
    for (const e of events) {
      if (e.type === 'shot') {
        const a = this.spotOf(e.unit), b = this.spotOf(e.foe, true), o = this.units.get(e.unit); if (o) o.pop = 1;
        if (e.look === 'field') { const p = a?.clone(); if (p) { p.y -= 0.45; this.ring(p, 2.3, ROLE_COLOR.field, 0.5); } }
        else if (e.look === 'burst') { this.beam(a, b, ROLE_COLOR.fire, 0.05, 0.12); if (b) this.ring(b, 1, ROLE_COLOR.fire, 0.35); }
        else if (e.look === 'long') this.beam(a, b, this.look.ink, 0.045, 0.26);
        else if (['prism', 'cell', 'beacon'].includes(e.look)) this.beam(a, b, AMBER, 0.045, 0.18);
        else if (['jam', 'net'].includes(e.look)) this.beam(a, b, ROLE_COLOR.field, 0.03, 0.2);
        else this.beam(a, b, this.look.ink, 0.026, 0.09);
      }
      if (e.type === 'chain') this.beam(this.spotOf(e.from, true), this.spotOf(e.foe, true), AMBER, 0.035, 0.2);
      if (e.type === 'heal') { this.beam(this.spotOf(e.by), this.spotOf(e.unit), ROLE_COLOR.mend, 0.04, 0.22); }
      if (e.type === 'bite') this.beam(this.spotOf(e.foe, true), this.spotOf(e.unit), this.look.rim, 0.04, 0.12);
      if (e.type === 'cast') { const p = this.units.get(e.unit)?.position.clone(); if (p) { p.y += 0.12; this.ring(p, 1.5, AMBER, 0.6); } }
      if (e.type === 'reel') this.beam(this.spotOf(e.unit), this.spotOf(e.foe, true), ROLE_COLOR.guard, 0.05, 0.3);
      if (e.type === 'down') { const p = this.units.get(e.unit)?.position.clone(); if (p) { p.y += 0.1; this.ring(p, 1.8, '#cc5a45', 0.7); } }
      if (e.type === 'leak') { const [x, z] = this.xz(this.field.core); this.ring(new T.Vector3(x, 0.3, z), 2.2, this.look.rim, 0.8); }
    }
  }

  // ── 镜头 ──
  fit() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1; this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    const saved = [this.yaw, this.pitch, this.zoom]; this.yaw = 0; this.pitch = PITCH; this.zoom = 1;
    let lo = 5, hi = 40;
    for (let i = 0; i < 22; i++) {
      this.base = (lo + hi) / 2; this.aim();
      let ok = true;
      for (const [x, y, z] of this.edges) { const p = this.v.set(x, y, z).project(this.cam); if (Math.abs(p.x) > 0.96 || p.y > 0.93 || p.y < -0.88) { ok = false; break; } }
      if (ok) hi = this.base; else lo = this.base;
    }
    this.base = hi; [this.yaw, this.pitch, this.zoom] = saved; this.aim();
  }
  aim() {
    const d = this.base * this.zoom, c = Math.cos(this.pitch) * d;
    this.cam.position.set(this.pan.x + Math.sin(this.yaw) * c, Math.sin(this.pitch) * d, this.pan.z + Math.cos(this.yaw) * c + 0.25); this.cam.lookAt(this.pan.x, 0, this.pan.z + 0.25); this.cam.updateMatrixWorld();
  }
  home() { this.yaw = 0; this.pitch = PITCH; this.zoom = 1; this.pan.set(0, 0, 0); }
  turn(dx, dy) { this.yaw -= dx * 0.0065; this.pitch = Math.max(0.36, Math.min(1.45, this.pitch + dy * 0.005)); }
  slide(dx, dy) { const k = this.base * this.zoom * 0.0011, s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.pan.x = Math.max(-4, Math.min(4, this.pan.x - (dx * c + dy * s) * k)); this.pan.z = Math.max(-5, Math.min(5, this.pan.z - (dy * c - dx * s) * k)); }
  scale(k) { this.zoom = Math.max(0.42, Math.min(1.5, this.zoom * k)); }
  resize() { const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return; const q = this.gl.getPixelRatio(); if (this.canvas.width !== Math.floor(w * q) || this.canvas.height !== Math.floor(h * q)) { this.gl.setSize(w, h, false); if (this.field) this.fit(); } }

  // 屏幕上这一点指着谁、指着哪格
  pick(cx, cy) {
    const r = this.canvas.getBoundingClientRect(); this.ray.setFromCamera(new T.Vector2((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2), this.cam);
    const cards = [...this.units].map(([name, o]) => { o.card.userData.name = name; return o.card; });
    const u = this.ray.intersectObjects(cards, false)[0], t = this.ray.intersectObjects(this.hit, false)[0];
    return { name: u ? u.object.userData.name : null, cell: t ? t.object.userData.cells[t.instanceId] : null };
  }
  screen(name) { const o = this.units.get(name); if (!o) return null; const p = this.v.copy(o.position); p.y += 1.25; p.project(this.cam); return [(p.x + 1) / 2 * this.canvas.clientWidth, (1 - p.y) / 2 * this.canvas.clientHeight]; }

  draw(dt, { flow = true } = {}) {
    this.time += dt; this.resize(); this.aim();
    for (const m of this.beams.list) if (m.visible) { m.life -= dt; m.material.opacity = Math.max(0, m.life / m.full); m.visible = m.life > 0; }
    for (const m of this.rings.list) if (m.visible) { m.life -= dt; const k = 1 - Math.max(0, m.life / m.full); m.scale.setScalar(0.25 + (m.max - 0.25) * k); m.material.opacity = 0.75 * (1 - k); m.visible = m.life > 0; }
    if (!still) { this.spin?.forEach(([r, v]) => { r.rotation.z += v * dt; }); if (this.gem) this.gem.rotation.y += dt * 0.6; }
    this.drawFlow(flow);
    this.gl.render(this.scene, this.cam);
  }
}
export { dist };
