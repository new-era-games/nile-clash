/* نزاع النيل — one-lane MOBA. Original work: geometry, effects and audio are generated in code. */
(function () {
'use strict';

// ------------------------------------------------------------------ config
var CFG = {
  laneHalfW: 7,
  blueBaseZ: 56, redBaseZ: -56,
  towers: [
    { team: 'b', z: 16, x: -3.2 }, { team: 'b', z: 36, x: 3.2 }, { team: 'b', z: 52, x: -3.4 },
    { team: 'r', z: -16, x: 3.2 }, { team: 'r', z: -36, x: -3.2 }, { team: 'r', z: -52, x: 3.4 }
  ],
  waveEvery: 22, waveStart: 3,
  heroSpawn: { b: { x: 2.6, z: 58 }, r: { x: -2.6, z: -58 } },
  colors: {
    bMain: 0x2f8fd6, bDark: 0x14384f, bLight: 0x9fe0ff,
    rMain: 0xd8442c, rDark: 0x571a10, rLight: 0xffb0a0,
    lane: 0x6b5734, sand: 0x3b3222, rock: 0x574a37, gold: 0xe0a51b
  }
};

// ------------------------------------------------------------------ three basics
var canvas = document.getElementById('gl');
var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
var DPR_CAP = 1.75;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.setClearColor(0x0b0f14, 1);

var scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0b0f14, 55, 115);

var camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, 240);
camera.position.set(0, 22, 76);

scene.add(new THREE.HemisphereLight(0x9fc4e8, 0x3a2c1c, 0.95));
var sun = new THREE.DirectionalLight(0xffe3b0, 0.85);
sun.position.set(-24, 40, 18);
scene.add(sun);
var rim = new THREE.DirectionalLight(0x5ea8ff, 0.35);
rim.position.set(18, 16, -30);
scene.add(rim);

// ------------------------------------------------------------------ helpers
var V3 = THREE.Vector3;
var tmpV = new V3(), tmpV2 = new V3();

function mat(color, opts) {
  var m = new THREE.MeshLambertMaterial({ color: color });
  if (opts && opts.emissive) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.ei || 1; }
  if (opts && opts.flat === false) m.flatShading = false;
  return m;
}
function basic(color, opacity) {
  return new THREE.MeshBasicMaterial({ color: color, transparent: opacity !== undefined, opacity: opacity === undefined ? 1 : opacity });
}
function box(w, h, d, color, x, y, z) {
  var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z); return m;
}
function cyl(rt, rb, h, seg, color, x, y, z) {
  var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
  m.position.set(x, y, z); return m;
}
function rnd(a, b) { return a + Math.random() * (b - a); }

// ------------------------------------------------------------------ world
var world = new THREE.Group();
scene.add(world);

function buildGround() {
  var g = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), mat(CFG.colors.sand));
  g.rotation.x = -Math.PI / 2;
  g.position.y = 0;
  world.add(g);

  // lane strip: one mesh, striped with a tiny repeating texture (1 draw call)
  var lc = document.createElement('canvas'); lc.width = 4; lc.height = 8;
  var lx = lc.getContext('2d');
  lx.fillStyle = '#6b5734'; lx.fillRect(0, 0, 4, 8);
  lx.fillStyle = '#645132'; lx.fillRect(0, 0, 4, 4);
  var ltex = new THREE.CanvasTexture(lc);
  ltex.wrapS = ltex.wrapT = THREE.RepeatWrapping;
  ltex.repeat.set(1, 16);
  var lane = new THREE.Mesh(new THREE.PlaneGeometry(14, 118), new THREE.MeshLambertMaterial({ map: ltex }));
  lane.rotation.x = -Math.PI / 2;
  lane.position.set(0, 0.02, 0);
  world.add(lane);
  // lane edge lines
  for (var side = -1; side <= 1; side += 2) {
    var e = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 118), mat(0x9c8452));
    e.rotation.x = -Math.PI / 2;
    e.position.set(side * 7.1, 0.04, 0);
    world.add(e);
  }
  // base plazas
  [[CFG.blueBaseZ, 0x16232c], [CFG.redBaseZ, 0x2c1613]].forEach(function (p) {
    var pl = new THREE.Mesh(new THREE.CircleGeometry(11, 24), mat(p[1]));
    pl.rotation.x = -Math.PI / 2;
    pl.position.set(0, 0.03, p[0]);
    world.add(pl);
  });
}

function buildWalls() {
  var geo = new THREE.DodecahedronGeometry(1, 0);
  var m = mat(CFG.colors.rock);
  var count = 150;
  var inst = new THREE.InstancedMesh(geo, m, count);
  var dummy = new THREE.Object3D();
  var n = 0;
  for (var i = 0; i < count; i++) {
    var side = i % 2 ? 1 : -1;
    var z = -62 + (i / count) * 124 + rnd(-1.5, 1.5);
    var x = side * rnd(10.5, 19);
    var s = rnd(0.9, 2.4);
    dummy.position.set(x, rnd(0.4, 1.4), z);
    dummy.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
    dummy.scale.set(s * rnd(0.8, 1.5), s * rnd(0.7, 1.3), s * rnd(0.8, 1.5));
    dummy.updateMatrix();
    inst.setMatrixAt(n++, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  world.add(inst);

  // obelisks marking each tower's approach (instanced)
  var obGeo = new THREE.CylinderGeometry(0.16, 0.5, 4.6, 4);
  var tipGeo = new THREE.OctahedronGeometry(0.34, 0);
  var byTeam = { b: [], r: [] };
  CFG.towers.forEach(function (tw) { byTeam[tw.team].push(tw); });
  ['b', 'r'].forEach(function (team) {
    var list = byTeam[team], d = new THREE.Object3D();
    var shaft = new THREE.InstancedMesh(obGeo, mat(team === 'b' ? 0x2b4a63 : 0x5c2a20), list.length * 2);
    var tips = new THREE.InstancedMesh(tipGeo, basic(team === 'b' ? 0x7fd0ff : 0xff8a72, 0.9), list.length * 2);
    var n2 = 0;
    list.forEach(function (tw) {
      for (var s3 = -1; s3 <= 1; s3 += 2) {
        d.position.set(s3 * 6.4, 2.3, tw.z + 3); d.rotation.set(0, Math.PI / 4, 0); d.scale.set(1, 1, 1);
        d.updateMatrix(); shaft.setMatrixAt(n2, d.matrix);
        d.position.set(s3 * 6.4, 4.9, tw.z + 3); d.rotation.set(0, 0, 0);
        d.updateMatrix(); tips.setMatrixAt(n2, d.matrix);
        n2++;
      }
    });
    shaft.instanceMatrix.needsUpdate = true; tips.instanceMatrix.needsUpdate = true;
    world.add(shaft); world.add(tips);
  });
}

function buildBase(team) {
  var g = new THREE.Group();
  var dir = team === 'b' ? 1 : -1;
  var z = team === 'b' ? CFG.blueBaseZ + 2 : CFG.redBaseZ - 2;
  var c1 = team === 'b' ? CFG.colors.bDark : CFG.colors.rDark;
  var c2 = team === 'b' ? CFG.colors.bMain : CFG.colors.rMain;
  var plat = cyl(7.5, 7.9, 0.5, 20, team === 'b' ? 0x1b2d3a : 0x3a1d18, 0, 0.25, z);
  g.add(plat);
  for (var sx = -1; sx <= 1; sx += 2) {
    g.add(cyl(1.0, 1.3, 5.4, 6, c1, sx * 10.5, 2.9, z + dir * 1.5));
    var glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), basic(c2, 0.95));
    glow.position.set(sx * 10.5, 6.1, z + dir * 1.5);
    g.add(glow);
  }
  var core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 0), mat(c2, { emissive: c2, ei: 0.5 }));
  core.position.set(-8.2, 1.9, z + dir * 1.5);
  g.add(core);
  g.add(cyl(1.05, 1.35, 1.0, 8, c1, -8.2, 0.5, z + dir * 1.5));
  g.userData.core = core;
  world.add(g);
  return g;
}

var bases = { b: buildBase('b'), r: buildBase('r') };

buildGround();
buildWalls();

// ------------------------------------------------------------------ audio (synthesised, effects only, never music)
var A = {
  ctx: null, master: null, on: true,
  init: function () {
    if (this.ctx) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.on = false; return; }
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.35;
    this.master.connect(this.ctx.destination);
  },
  tone: function (f0, f1, dur, type, vol) {
    if (!this.on || !this.ctx) return;
    var t = this.ctx.currentTime;
    var o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.25, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  },
  noise: function (dur, vol, hp) {
    if (!this.on || !this.ctx) return;
    var t = this.ctx.currentTime, n = Math.floor(this.ctx.sampleRate * dur);
    var buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = this.ctx.createBufferSource(); s.buffer = buf;
    var f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp || 700;
    var g = this.ctx.createGain(); g.gain.value = vol || 0.18;
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t);
  },
  swing: function () { this.noise(0.09, 0.1, 1400); },
  hit: function () { this.tone(210, 90, 0.09, 'square', 0.14); },
  heavy: function () { this.tone(150, 60, 0.16, 'sawtooth', 0.18); this.noise(0.12, 0.1, 500); },
  cast: function () { this.tone(520, 880, 0.16, 'triangle', 0.16); },
  spear: function () { this.tone(700, 260, 0.22, 'sawtooth', 0.12); },
  storm: function () { this.noise(0.9, 0.14, 300); this.tone(120, 260, 0.9, 'triangle', 0.1); },
  shot: function () { this.tone(340, 200, 0.1, 'square', 0.07); },
  towerDown: function () { this.tone(180, 40, 0.7, 'sawtooth', 0.22); this.noise(0.6, 0.16, 200); },
  die: function () { this.tone(320, 70, 0.3, 'triangle', 0.16); },
  win: function () { var s = this; [523, 659, 784, 1046].forEach(function (f, i) { setTimeout(function () { s.tone(f, f, 0.26, 'triangle', 0.18); }, i * 130); }); },
  lose: function () { var s = this; [392, 330, 262, 196].forEach(function (f, i) { setTimeout(function () { s.tone(f, f, 0.32, 'triangle', 0.16); }, i * 160); }); }
};

// ------------------------------------------------------------------ state
var G = {
  units: [], heroes: [], towers: [], projectiles: [], fx: [],
  time: 0, state: 'idle', kills: { b: 0, r: 0 },
  player: null, nextWave: CFG.waveStart, wave: 0, bannerT: 0, lastT: 0, over: false
};

// ------------------------------------------------------------------ health bars
function makeBar(width) {
  var g = new THREE.Group();
  var bg = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.12, 0.28), new THREE.MeshBasicMaterial({ color: 0x05070a, transparent: true, opacity: 0.85, depthTest: false }));
  bg.renderOrder = 20;
  var fill = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.18), new THREE.MeshBasicMaterial({ color: 0x6ef07a, transparent: true, opacity: 1, depthTest: false }));
  fill.position.z = 0.01; fill.renderOrder = 21;
  g.add(bg); g.add(fill);
  g.userData.w = width;
  g.userData.fill = fill;
  g.visible = false;
  return g;
}
function setBar(u) {
  var b = u.bar; if (!b) return;
  var r = Math.max(0, u.hp / u.maxHp);
  var w = b.userData.w;
  b.userData.fill.scale.x = Math.max(0.001, r);
  b.userData.fill.position.x = -(w * (1 - r)) / 2;
  b.userData.fill.material.color.setHex(u.team === 'b' ? 0x5fe07a : 0xff6a52);
  b.position.set(u.pos.x, u.barY, u.pos.z);
  b.quaternion.copy(camera.quaternion);
}

// ------------------------------------------------------------------ unit meshes
function heroMesh(team, isPlayer) {
  var g = new THREE.Group();
  var main = team === 'b' ? CFG.colors.bMain : CFG.colors.rMain;
  var dark = team === 'b' ? CFG.colors.bDark : CFG.colors.rDark;
  var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.85, 4, 10), mat(main));
  body.position.y = 0.95; g.add(body);
  var head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), mat(dark));
  head.position.y = 1.72; g.add(head);
  var crest = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 4), basic(team === 'b' ? 0xbfe9ff : 0xffc0b0, 0.95));
  crest.position.set(0, 2.02, -0.05); g.add(crest);
  var cape = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.9, 0.1), mat(dark));
  cape.position.set(0, 1.05, -0.36); cape.rotation.x = 0.12; g.add(cape);
  var sw = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1.15), mat(0xdfe9f0));
  sw.position.set(0.46, 1.12, 0.45); g.add(sw);
  var hilt = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.09), mat(CFG.colors.gold));
  hilt.position.set(0.46, 1.12, -0.12); g.add(hilt);
  var ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 1.0, 20), new THREE.MeshBasicMaterial({ color: team === 'b' ? 0x63c8ff : 0xff7f66, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  if (isPlayer) {
    var glow = new THREE.Mesh(new THREE.RingGeometry(1.02, 1.16, 20), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.06; g.add(glow);
  }
  return g;
}

function minionMesh(team, ranged) {
  var g = new THREE.Group();
  var main = team === 'b' ? CFG.colors.bMain : CFG.colors.rMain;
  var dark = team === 'b' ? CFG.colors.bDark : CFG.colors.rDark;
  var s = ranged ? 0.82 : 1;
  var body = new THREE.Mesh(new THREE.BoxGeometry(0.5 * s, 0.62 * s, 0.44 * s), mat(main));
  body.position.y = 0.4 * s; g.add(body);
  var head = new THREE.Mesh(new THREE.SphereGeometry(0.19 * s, 8, 6), mat(dark));
  head.position.y = 0.82 * s; g.add(head);
  var wep;
  if (ranged) {
    wep = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 0.06), mat(0xc9a86a));
    wep.position.set(0.3 * s, 0.55 * s, 0.1); g.add(wep);
  } else {
    wep = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.7), mat(0xcfd8de));
    wep.position.set(0.32 * s, 0.45 * s, 0.28); g.add(wep);
  }
  return g;
}

function towerMesh(team) {
  var g = new THREE.Group();
  var main = team === 'b' ? CFG.colors.bDark : CFG.colors.rDark;
  var glow = team === 'b' ? CFG.colors.bMain : CFG.colors.rMain;
  var base = cyl(1.15, 1.5, 0.8, 8, main, 0, 0.4, 0); g.add(base);
  var shaft = cyl(0.6, 0.95, 3.1, 8, 0x6b5c47, 0, 2.05, 0); g.add(shaft);
  var collar = cyl(0.82, 0.7, 0.34, 8, main, 0, 3.75, 0); g.add(collar);
  var head = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), mat(glow, { emissive: glow, ei: 0.9 }));
  head.position.y = 4.45; g.add(head);
  var ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 1.95, 24), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07; g.add(ring);
  var shield = new THREE.Mesh(new THREE.SphereGeometry(1.8, 12, 8), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide }));
  shield.position.y = 2.2; shield.visible = false; g.add(shield);
  g.userData.head = head; g.userData.shield = shield; g.userData.ring = ring;
  return g;
}

// ------------------------------------------------------------------ unit factory
function addUnit(o) {
  var u = {
    team: o.team, kind: o.kind, pos: new V3(o.x || 0, 0, o.z || 0),
    radius: o.radius || 0.55, maxHp: o.hp, hp: o.hp, maxMana: o.mana || 0, mana: o.mana || 0,
    atk: o.atk || 0, range: o.range || 2, aspd: o.aspd || 1, speed: o.speed || 3,
    atkCd: 0, alive: true, mesh: o.mesh, target: null, targetLock: 0,
    level: o.level || 1, xp: 0, xpNext: 100, gold: 0, kills: 0, deaths: 0,
    isPlayer: !!o.isPlayer, bot: !!o.bot, respawnAt: 0, facing: o.team === 'b' ? Math.PI : 0,
    ranged: !!o.ranged, tier: o.tier, invuln: false, slowT: 0, hitT: 0, healT: 0,
    name: o.name || '', aiTimer: 0, retreating: false, goldStep: 0
  };
  if (u.mesh) u.mesh.position.set(u.pos.x, 0, u.pos.z);
  u.bar = makeBar(o.kind === 'hero' ? 1.9 : (o.kind === 'tower' ? 2.6 : 1.1));
  u.barY = o.kind === 'hero' ? 2.5 : (o.kind === 'tower' ? 5.5 : 1.25);
  u.bar.position.set(u.pos.x, u.barY, u.pos.z);
  scene.add(u.bar);
  scene.add(u.mesh);
  G.units.push(u);
  if (o.kind === 'hero') G.heroes.push(u);
  if (o.kind === 'tower') G.towers.push(u);
  return u;
}

// ------------------------------------------------------------------ combat
function dist2(a, b) { var dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z; return dx * dx + dz * dz; }
function isEnemy(a, b) { return a.team !== b.team; }

function enemiesOf(u) { return G.units.filter(function (o) { return o.alive && isEnemy(u, o) && o.kind !== 'tower' || (o.alive && isEnemy(u, o) && o.kind === 'tower'); }); }

function nearestEnemy(u, range, opts) {
  var best = null, bd = range * range;
  var preferMinion = opts && opts.preferMinion;
  for (var i = 0; i < G.units.length; i++) {
    var o = G.units[i];
    if (!o.alive || !isEnemy(u, o)) continue;
    if (o.kind === 'tower' && o.invuln) continue;
    var d = dist2(u, o);
    if (d > bd) continue;
    if (preferMinion && best && best.kind === 'minion' && o.kind !== 'minion') continue;
    bd = d; best = o;
  }
  return best;
}

function nearestKind(u, kind, range) {
  var best = null, bd = range * range;
  for (var i = 0; i < G.units.length; i++) {
    var o = G.units[i];
    if (!o.alive || o.kind !== kind || !isEnemy(u, o)) continue;
    if (o.kind === 'tower' && o.invuln) continue;
    var d = dist2(u, o);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

function damage(t, amount, src, silent) {
  if (!t.alive) return;
  if (t.kind === 'tower' && t.invuln) return;
  amount = Math.max(1, Math.round(amount));
  t.hp -= amount;
  t.hitT = 0.16;
  if (!silent && Math.random() < 0.55) A.hit();
  if (t.isPlayer && t.hp > 0) flashHurt();
  if (t.hp <= 0) killUnit(t, src);
}

function killUnit(t, src) {
  t.hp = 0; t.alive = false;
  if (t.bar) t.bar.visible = false;
  if (t.kind === 'tower') {
    t.mesh.userData.head.visible = false;
    t.mesh.userData.shield.visible = false;
    burst(t.pos.x, 4.45, t.pos.z, t.team === 'b' ? 0x9fd8ff : 0xffb0a0, 26);
    A.towerDown();
    onTowerDown(t);
  } else if (t.kind === 'hero') {
    t.deaths++;
    t.mesh.visible = false;
    t.respawnAt = G.time + 6 + t.level * 1.1;
    burst(t.pos.x, 1.2, t.pos.z, t.team === 'b' ? 0x9fd8ff : 0xffb0a0, 18);
    A.die();
    if (t.isPlayer) showBanner('لقد سقطت', '#ff8b7a');
    if (src && src.kind === 'hero') { src.kills++; G.kills[src.team]++; award(src, 180, 130); }
    else { G.kills[t.team === 'b' ? 'r' : 'b']++; }
  } else {
    t.mesh.visible = false;
    burst(t.pos.x, 0.6, t.pos.z, t.team === 'b' ? 0x9fd8ff : 0xffb0a0, 8);
    if (src && src.kind === 'hero') award(src, 22, 30);
    else if (src && src.kind === 'tower' && src.owner) award(src.owner, 0, 0);
  }
  // small pickup orbs
}

function award(u, gold, xp) {
  u.gold += gold;
  if (u.isPlayer) {
    G.player.goldStep += gold;
    if (G.player.goldStep >= 250) {
      G.player.goldStep -= 250;
      u.atk += 6;
      showBanner('تجهيز جديد +٦ هجوم', '#ffe08a');
    }
  }
  if (xp) addXp(u, xp);
}

var XP_TABLE = [0, 100, 240, 420, 640, 900, 1200, 1550, 1950, 2400];
function addXp(u, n) {
  if (!u || u.kind !== 'hero') return;
  u.xp += n;
  while (u.level < 10 && u.xp >= XP_TABLE[u.level]) {
    u.level++;
    u.maxHp += 130; u.hp = Math.min(u.maxHp, u.hp + 130);
    u.maxMana += 40; u.mana = Math.min(u.maxMana, u.mana + 40);
    u.atk += 8;
    if (u.isPlayer) { showBanner('المستوى ' + u.level, '#9fe0ff'); A.cast(); }
  }
}

// ------------------------------------------------------------------ projectiles & fx
function shoot(from, target, dmg, team, opts) {
  opts = opts || {};
  var m = new THREE.Mesh(new THREE.SphereGeometry(opts.size || 0.19, 6, 5),
    basic(opts.color || (team === 'b' ? 0x9fe0ff : 0xffb0a0)));
  m.position.copy(from.pos); m.position.y = opts.y || 1.4;
  scene.add(m);
  G.projectiles.push({
    mesh: m, target: target, dmg: dmg, team: team, speed: opts.speed || 22,
    life: 3, src: opts.src || null, straight: null
  });
}

function spear(from, dir, dmg, team, src) {
  var g = new THREE.Group();
  var shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.7, 6), mat(0xd9b46a));
  shaft.rotation.x = Math.PI / 2; g.add(shaft);
  var tip = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.5, 6), basic(0xffe08a));
  tip.rotation.x = Math.PI / 2; tip.position.z = 1.05; g.add(tip);
  g.position.copy(from.pos); g.position.y = 1.15;
  g.rotation.y = Math.atan2(dir.x, dir.z);
  scene.add(g);
  G.projectiles.push({
    mesh: g, dir: dir.clone(), dmg: dmg, team: team, speed: 26, life: 0.85,
    src: src, straight: true, hitSet: {}
  });
}

function burst(x, y, z, color, n) {
  var geo = new THREE.SphereGeometry(0.16, 4, 3);
  for (var i = 0; i < n; i++) {
    var m = new THREE.Mesh(geo, basic(color, 0.9));
    m.position.set(x, y, z);
    var a = Math.random() * Math.PI * 2, sp = rnd(2, 7);
    scene.add(m);
    G.fx.push({ mesh: m, vx: Math.cos(a) * sp, vy: rnd(1, 6), vz: Math.sin(a) * sp, life: rnd(0.35, 0.7), max: 0.7, grav: true });
  }
}

function ringFx(x, z, r0, r1, color, life) {
  var m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 24),
    new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.12, z);
  scene.add(m);
  G.fx.push({ mesh: m, life: life || 0.4, max: life || 0.4, grow: 2.6, flat: true });
}

function slashFx(u, color) {
  var m = new THREE.Mesh(new THREE.RingGeometry(0.6, 2.3, 16, 1, -0.9, 1.8),
    new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = -u.facing + Math.PI / 2;
  m.position.set(u.pos.x, 1.0, u.pos.z);
  scene.add(m);
  G.fx.push({ mesh: m, life: 0.22, max: 0.22, follow: u });
}

// ------------------------------------------------------------------ towers
function refreshInvuln() {
  ['b', 'r'].forEach(function (team) {
    var list = G.towers.filter(function (t) { return t.team === team; });
    list.sort(function (a, b) { return Math.abs(a.pos.z) - Math.abs(b.pos.z); }); // tier 0 = outer tower
    list.forEach(function (t, i) {
      var inv = false;
      if (i === 1) inv = list[0].alive;
      if (i === 2) inv = list[1].alive;
      t.invuln = inv;
      if (t.mesh) {
        t.mesh.userData.shield.visible = inv;
        t.mesh.userData.head.visible = t.alive;
        t.mesh.userData.ring.material.opacity = inv ? 0.15 : 0.35;
      }
    });
  });
}

function onTowerDown(t) {
  refreshInvuln();
  if (t.tier === 2) {
    setTimeout(function () { endMatch(t.team !== 'b'); }, 700);
  } else if (t.team === 'b') {
    showBanner('سقط برجك', '#ff8b7a');
  } else {
    showBanner('سقط برج العدو', '#9fe0ff');
  }
}

function spawnTowers() {
  var byTeam = { b: [], r: [] };
  CFG.towers.forEach(function (d) {
    var m = towerMesh(d.team);
    m.position.set(d.x, 0, d.z);
    var t = addUnit({ team: d.team, kind: 'tower', x: d.x, z: d.z, hp: 2100, atk: 62, range: 9.6, aspd: 0.85, radius: 1.6, mesh: m, name: 'برج' });
    byTeam[d.team].push(t);
  });
  // tiers: outer (closest to mid) = 0
  ['b', 'r'].forEach(function (team) {
    byTeam[team].sort(function (a, b) { return Math.abs(a.pos.z) - Math.abs(b.pos.z); });
    byTeam[team].forEach(function (t, i) { t.tier = i; });
  });
  refreshInvuln();
}

function updateTower(t, dt) {
  if (!t.alive || t.invuln) return;
  t.atkCd -= dt;
  var head = t.mesh.userData.head;
  head.rotation.y += dt * 1.2;
  if (t.atkCd > 0) return;
  var tgt = nearestKind(t, 'minion', t.range) || nearestKind(t, 'hero', t.range);
  if (!tgt) return;
  t.atkCd = 1 / t.aspd;
  head.rotation.y = Math.atan2(tgt.pos.x - t.pos.x, tgt.pos.z - t.pos.z);
  shoot(t, tgt, t.atk, t.team, { y: 4.45, speed: 26, size: 0.26, color: t.team === 'b' ? 0x9fe0ff : 0xffa08a });
  A.shot();
}

// ------------------------------------------------------------------ minions
function spawnWave() {
  G.wave++;
  ['b', 'r'].forEach(function (team) {
    var z = team === 'b' ? CFG.blueBaseZ - 4 : CFG.redBaseZ + 4;
    for (var i = 0; i < 4; i++) {
      var ranged = i === 3;
      var off = (i - 1.5) * 1.15;
      var m = minionMesh(team, ranged);
      var u = addUnit({
        team: team, kind: 'minion', x: off + rnd(-0.2, 0.2), z: z + rnd(-0.6, 0.6),
        hp: ranged ? 175 : 235, atk: ranged ? 24 : 19, range: ranged ? 6.2 : 1.9,
        aspd: ranged ? 0.8 : 1.0, speed: 3.3, radius: 0.42, mesh: m, ranged: ranged
      });
      u.laneX = off * 1.5;
      u.mesh.rotation.y = team === 'b' ? Math.PI : 0;
    }
  });
}

function updateMinion(u, dt) {
  if (!u.alive) return;
  u.atkCd -= dt;
  var t = u.target;
  if (t && (!t.alive || dist2(u, t) > 64)) t = u.target = null;
  if (!t) {
    t = u.target = nearestEnemy(u, 8.5, { preferMinion: false });
  }
  if (t) {
    var d = Math.sqrt(dist2(u, t));
    var reach = u.range + t.radius + u.radius;
    if (d > reach) {
      var dx = t.pos.x - u.pos.x, dz = t.pos.z - u.pos.z;
      moveUnit(u, dx / d, dz / d, u.speed * (u.slowT > 0 ? 0.6 : 1), dt);
      u.mesh.rotation.y = Math.atan2(dx, dz);
    } else if (u.atkCd <= 0) {
      u.atkCd = 1 / u.aspd;
      u.mesh.rotation.y = Math.atan2(t.pos.x - u.pos.x, t.pos.z - u.pos.z);
      if (u.ranged) shoot(u, t, u.atk, u.team, { y: 0.9, speed: 18, size: 0.14, color: u.team === 'b' ? 0x8fd8ff : 0xffa08a });
      else { damage(t, u.atk, u); slashFx(u, u.team === 'b' ? 0x8fd8ff : 0xffa08a); }
    }
  } else {
    var dirZ = u.team === 'b' ? -1 : 1;
    var tx = u.laneX * (u.team === 'b' ? 1 : -1);
    var dx2 = (tx - u.pos.x) * 0.6, dz2 = dirZ;
    var len = Math.sqrt(dx2 * dx2 + dz2 * dz2) || 1;
    moveUnit(u, dx2 / len, dz2 / len, u.speed * (u.slowT > 0 ? 0.6 : 1), dt);
    u.mesh.rotation.y = Math.atan2(dx2, dz2);
  }
}

// ------------------------------------------------------------------ movement
function laneLimitX(z) {
  if (z > 44 || z < -44) return 12;
  return CFG.laneHalfW - 0.4;
}
function moveUnit(u, dx, dz, speed, dt) {
  var nx = u.pos.x + dx * speed * dt;
  var nz = u.pos.z + dz * speed * dt;
  var lim = laneLimitX(nz) - u.radius;
  if (nx > lim) nx = lim; if (nx < -lim) nx = -lim;
  if (nz > 64) nz = 64; if (nz < -64) nz = -64;
  // push out of standing towers
  for (var i = 0; i < G.towers.length; i++) {
    var t = G.towers[i];
    if (!t.alive) continue;
    var ddx = nx - t.pos.x, ddz = nz - t.pos.z;
    var dd = Math.sqrt(ddx * ddx + ddz * ddz);
    var min = t.radius + u.radius;
    if (dd < min && dd > 0.001) { nx = t.pos.x + ddx / dd * min; nz = t.pos.z + ddz / dd * min; }
  }
  u.pos.x = nx; u.pos.z = nz;
  u.mesh.position.set(u.pos.x, 0, u.pos.z);
}

function separate() {
  for (var i = 0; i < G.units.length; i++) {
    var a = G.units[i];
    if (!a.alive || a.kind === 'tower') continue;
    for (var j = i + 1; j < G.units.length; j++) {
      var b = G.units[j];
      if (!b.alive || b.kind === 'tower') continue;
      var dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      var min = a.radius + b.radius;
      var d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 0.0001) {
        var d = Math.sqrt(d2), push = (min - d) * 0.5;
        var ux = dx / d, uz = dz / d;
        a.pos.x -= ux * push; a.pos.z -= uz * push;
        b.pos.x += ux * push; b.pos.z += uz * push;
        a.mesh.position.set(a.pos.x, 0, a.pos.z);
        b.mesh.position.set(b.pos.x, 0, b.pos.z);
      }
    }
  }
}

// ------------------------------------------------------------------ abilities
var ABILITY_DEFS = [
  { name: 'ضربة السيف', cd: 6, mana: 28, el: 's1' },
  { name: 'رمح الرمال', cd: 9, mana: 36, el: 's2' },
  { name: 'عاصفة الرمال', cd: 24, mana: 62, el: 's3' }
];

function heroAbility(u, idx) {
  if (!u.alive) return false;
  var d = ABILITY_DEFS[idx];
  if (u.cds[idx] > 0 || u.mana < d.mana) return false;
  u.cds[idx] = d.cd;
  u.mana -= d.mana;
  var lvl = u.level;
  if (idx === 0) {
    var fx2 = Math.sin(u.facing), fz2 = Math.cos(u.facing);
    moveUnit(u, fx2, fz2, 16, 0.16);
    var dmg = 100 + 14 * lvl;
    var hit = 0;
    for (var i = 0; i < G.units.length; i++) {
      var o = G.units[i];
      if (!o.alive || !isEnemy(u, o)) continue;
      var dx = o.pos.x - u.pos.x, dz = o.pos.z - u.pos.z;
      if (dx * dx + dz * dz < 16) { damage(o, dmg, u); hit++; }
    }
    slashFx(u, 0xffe08a);
    ringFx(u.pos.x, u.pos.z, 0.4, 2.6, 0xffe08a, 0.35);
    A.heavy();
  } else if (idx === 1) {
    var tgt = nearestEnemy(u, 15);
    var dir = new V3();
    if (tgt) { dir.set(tgt.pos.x - u.pos.x, 0, tgt.pos.z - u.pos.z).normalize(); u.facing = Math.atan2(dir.x, dir.z); }
    else dir.set(Math.sin(u.facing), 0, Math.cos(u.facing));
    spear(u, dir, 150 + 20 * lvl, u.team, u);
    A.spear();
  } else {
    G.fx.push({ storm: true, pos: new V3(u.pos.x, 0, u.pos.z), life: 3.2, max: 3.2, tick: 0, owner: u, radius: 5.2 });
    ringFx(u.pos.x, u.pos.z, 1, 5.4, 0xffd27a, 0.6);
    A.storm();
  }
  return true;
}

function updateStorm(s, dt) {
  s.life -= dt;
  s.tick -= dt;
  s.pos.x = s.owner.alive ? s.owner.pos.x : s.pos.x;
  s.pos.z = s.owner.alive ? s.owner.pos.z : s.pos.z;
  if (s.tick <= 0) {
    s.tick = 0.45;
    var r2 = s.radius * s.radius;
    for (var i = 0; i < G.units.length; i++) {
      var o = G.units[i];
      if (!o.alive || !isEnemy(s.owner, o)) continue;
      if (o.kind === 'tower') continue;
      var dx = o.pos.x - s.pos.x, dz = o.pos.z - s.pos.z;
      if (dx * dx + dz * dz < r2) { damage(o, 22 + 5 * s.owner.level, s.owner, true); o.slowT = 0.7; }
    }
    if (s.owner.alive) s.owner.hp = Math.min(s.owner.maxHp, s.owner.hp + 14);
  }
  // visual swirl
  if (!s.vis) {
    s.vis = new THREE.Group();
    for (var k = 0; k < 3; k++) {
      var tor = new THREE.Mesh(new THREE.TorusGeometry(1.6 + k * 1.1, 0.12, 4, 16),
        new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.5 }));
      tor.rotation.x = Math.PI / 2; tor.position.y = 0.5 + k * 0.8;
      s.vis.add(tor);
    }
    scene.add(s.vis);
  }
  s.vis.position.set(s.pos.x, 0, s.pos.z);
  s.vis.rotation.y += dt * 5;
  s.vis.children.forEach(function (c, i) { c.position.y = 0.4 + i * 0.75 + Math.sin(G.time * 4 + i) * 0.2; });
  if (s.life <= 0 && s.vis) { scene.remove(s.vis); s.vis = null; }
}

// ------------------------------------------------------------------ hero target picking
function heroTarget(u, range) {
  var best = null, bd = range * range, prio = 9;
  for (var i = 0; i < G.units.length; i++) {
    var o = G.units[i];
    if (!o.alive || !isEnemy(u, o)) continue;
    if (o.kind === 'tower' && o.invuln) continue;
    var d = dist2(u, o);
    if (d > bd) continue;
    var p = o.kind === 'hero' ? 0 : (o.kind === 'minion' ? 1 : 2);
    if (p < prio) { prio = p; best = o; bd = range * range; }
    if (p === prio && d < bd) { bd = d; best = o; }
  }
  return best;
}

// ------------------------------------------------------------------ player hero
function updatePlayerHero(u, dt) {
  u.cds = u.cds || [0, 0, 0];
  for (var i = 0; i < 3; i++) if (u.cds[i] > 0) u.cds[i] = Math.max(0, u.cds[i] - dt);
  if (u.slowT > 0) u.slowT -= dt;
  if (!u.alive) {
    if (G.time >= u.respawnAt) respawnHero(u);
    return;
  }
  u.hp = Math.min(u.maxHp, u.hp + 5.5 * dt);
  u.mana = Math.min(u.maxMana, u.mana + 8 * dt);
  u.atkCd -= dt;

  var mag = Math.sqrt(input.x * input.x + input.y * input.y);
  if (mag > 0.12) {
    var nx = input.x / mag, ny = input.y / mag;
    var s = Math.min(1, mag) * u.speed;
    moveUnit(u, nx, ny, s, dt);
    u.facing = Math.atan2(nx, ny);
    u.moving = true;
  } else {
    u.moving = false;
  }

  var t = heroTarget(u, u.range + 0.9);
  if (!t) { t = null; }
  if (t && u.atkCd <= 0 && (attackHeld || !u.moving)) {
    basicAttack(u, t);
  } else if (!u.moving && t) {
    u.facing = Math.atan2(t.pos.x - u.pos.x, t.pos.z - u.pos.z);
  }
  if (!t && !u.moving) {
    var tt = heroTarget(u, 12);
    if (tt) u.facing = Math.atan2(tt.pos.x - u.pos.x, tt.pos.z - u.pos.z);
  }
  u.mesh.rotation.y = u.facing;
}

function basicAttack(u, t) {
  var d = Math.sqrt(dist2(u, t));
  if (d > u.range + t.radius + u.radius) return;
  u.atkCd = 1 / u.aspd;
  u.facing = Math.atan2(t.pos.x - u.pos.x, t.pos.z - u.pos.z);
  damage(t, u.atk, u);
  slashFx(u, u.team === 'b' ? 0xbfe9ff : 0xffc0b0);
  A.swing();
}

function respawnHero(u) {
  u.alive = true; u.hp = u.maxHp; u.mana = u.maxMana; u.target = null;
  var sp = CFG.heroSpawn[u.team];
  u.pos.set(sp.x + rnd(-1, 1), 0, sp.z + rnd(-1, 1));
  u.mesh.position.set(u.pos.x, 0, u.pos.z);
  u.mesh.visible = true; u.bar.visible = true;
  u.facing = u.team === 'b' ? Math.PI : 0;
}

// ------------------------------------------------------------------ bot heroes
function updateBotHero(u, dt) {
  u.cds = u.cds || [0, 0, 0];
  for (var i = 0; i < 3; i++) if (u.cds[i] > 0) u.cds[i] = Math.max(0, u.cds[i] - dt);
  if (u.slowT > 0) u.slowT -= dt;
  if (!u.alive) {
    if (G.time >= u.respawnAt) respawnHero(u);
    return;
  }
  u.hp = Math.min(u.maxHp, u.hp + 5 * dt);
  u.mana = Math.min(u.maxMana, u.mana + 7 * dt);
  u.atkCd -= dt;
  u.aiTimer -= dt;

  var hpR = u.hp / u.maxHp;
  if (hpR < 0.3) u.retreating = true;
  if (hpR > 0.72) u.retreating = false;

  var t = heroTarget(u, 10.5);

  if (u.retreating) {
    var bz = u.team === 'b' ? CFG.blueBaseZ : CFG.redBaseZ;
    var dz = bz - u.pos.z, dx = -u.pos.x;
    var l = Math.sqrt(dx * dx + dz * dz) || 1;
    moveUnit(u, dx / l, dz / l, u.speed * 1.05, dt);
    u.facing = Math.atan2(dx, dz);
    u.mesh.rotation.y = u.facing;
    if (t && t.kind === 'hero' && dist2(u, t) < 9 && u.cds[1] <= 0 && u.mana > 40) { u.facing = Math.atan2(t.pos.x - u.pos.x, t.pos.z - u.pos.z); heroAbility(u, 1); }
    return;
  }

  if (t) {
    var d = Math.sqrt(dist2(u, t));
    var reach = u.range + t.radius + u.radius;
    if (d > reach * 0.9) {
      var mx = (t.pos.x - u.pos.x) / d, mz = (t.pos.z - u.pos.z) / d;
      moveUnit(u, mx, mz, u.speed, dt);
      u.facing = Math.atan2(mx, mz);
    } else if (u.atkCd <= 0) {
      basicAttack(u, t);
    }
    if (u.aiTimer <= 0) {
      u.aiTimer = rnd(1.4, 2.6);
      var r = Math.random();
      if (t.kind === 'hero' && d < 5 && u.cds[0] <= 0 && u.mana >= 28 && r < 0.55) heroAbility(u, 0);
      else if (d < 13 && u.cds[1] <= 0 && u.mana >= 36 && r < 0.8) heroAbility(u, 1);
      else if (d < 6 && u.cds[2] <= 0 && u.mana >= 62) heroAbility(u, 2);
    }
  } else {
    // push the lane
    var obj = null, bd = 1e9;
    for (var k = 0; k < G.towers.length; k++) {
      var tw = G.towers[k];
      if (!tw.alive || tw.invuln || tw.team === u.team) continue;
      var dd = dist2(u, tw);
      if (dd < bd) { bd = dd; obj = tw; }
    }
    if (!obj) obj = { pos: new V3(0, 0, u.team === 'b' ? CFG.redBaseZ : CFG.blueBaseZ), range: 0, radius: 1 };
    var ddx = obj.pos.x - u.pos.x, ddz = obj.pos.z - u.pos.z;
    var dl = Math.sqrt(ddx * ddx + ddz * ddz) || 1;
    // don't dive a live tower alone
    var safe = true;
    if (obj.range && dl < obj.range + 2.5) {
      var ally = false;
      for (var m = 0; m < G.units.length; m++) {
        var a2 = G.units[m];
        if (a2.alive && a2.team === u.team && a2.kind === 'minion' && dist2(a2, obj) < obj.range * obj.range) { ally = true; break; }
      }
      safe = ally;
    }
    if (safe) {
      moveUnit(u, ddx / dl, ddz / dl, u.speed, dt);
      u.facing = Math.atan2(ddx, ddz);
    } else {
      var bz2 = u.team === 'b' ? CFG.blueBaseZ : CFG.redBaseZ;
      moveUnit(u, 0, (bz2 - u.pos.z) > 0 ? 0.5 : -0.5, u.speed * 0.5, dt);
    }
    u.mesh.rotation.y = u.facing;
  }
}

// ------------------------------------------------------------------ projectiles / fx
function updateProjectiles(dt) {
  for (var i = G.projectiles.length - 1; i >= 0; i--) {
    var p = G.projectiles[i];
    p.life -= dt;
    if (p.straight) {
      p.mesh.position.x += p.dir.x * p.speed * dt;
      p.mesh.position.z += p.dir.z * p.speed * dt;
      for (var j = 0; j < G.units.length; j++) {
        var o = G.units[j];
        if (!o.alive || o.team === p.team || o.kind === 'tower') continue;
        var key = G.units.indexOf(o);
        if (p.hitSet[key]) continue;
        var dx = o.pos.x - p.mesh.position.x, dz = o.pos.z - p.mesh.position.z;
        if (dx * dx + dz * dz < 1.1) {
          p.hitSet[key] = 1;
          damage(o, p.dmg, p.src);
          burst(o.pos.x, 1.1, o.pos.z, 0xffe08a, 5);
          if (o.kind === 'hero') { p.life = 0; }
        }
      }
      if (p.life <= 0) { scene.remove(p.mesh); G.projectiles.splice(i, 1); }
      continue;
    }
    var t = p.target;
    if (!t || !t.alive || p.life <= 0) { scene.remove(p.mesh); G.projectiles.splice(i, 1); continue; }
    var tx = t.pos.x, ty = t.kind === 'tower' ? 6.5 : 1.0, tz = t.pos.z;
    var vx = tx - p.mesh.position.x, vy = ty - p.mesh.position.y, vz = tz - p.mesh.position.z;
    var d = Math.sqrt(vx * vx + vy * vy + vz * vz);
    var step = p.speed * dt;
    if (d <= step + 0.35) {
      damage(t, p.dmg, p.src);
      burst(tx, ty, tz, p.team === 'b' ? 0x9fe0ff : 0xffb0a0, 5);
      scene.remove(p.mesh); G.projectiles.splice(i, 1);
    } else {
      p.mesh.position.x += vx / d * step;
      p.mesh.position.y += vy / d * step;
      p.mesh.position.z += vz / d * step;
    }
  }
}

function updateFx(dt) {
  for (var i = G.fx.length - 1; i >= 0; i--) {
    var f = G.fx[i];
    if (f.storm) {
      updateStorm(f, dt);
      if (f.life <= 0) { G.fx.splice(i, 1); }
      continue;
    }
    f.life -= dt;
    if (f.life <= 0) { scene.remove(f.mesh); G.fx.splice(i, 1); continue; }
    if (f.grav) {
      f.vy -= 18 * dt;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.position.z += f.vz * dt;
      if (f.mesh.position.y < 0.1) { f.mesh.position.y = 0.1; f.vy *= -0.35; f.vx *= 0.6; f.vz *= 0.6; }
    } else if (f.flat) {
      var k = 1 + (1 - f.life / f.max) * (f.grow || 2);
      f.mesh.scale.set(k, k, k);
      f.mesh.material.opacity = 0.85 * (f.life / f.max);
    } else if (f.follow) {
      f.mesh.position.x = f.follow.pos.x; f.mesh.position.z = f.follow.pos.z;
      f.mesh.material.opacity = 0.75 * (f.life / f.max);
    }
  }
}

// ------------------------------------------------------------------ camera
var camLook = new V3(0, 1.4, 0);
function updateCamera(dt) {
  var p = G.player;
  if (!p) return;
  var target = tmpV.set(p.pos.x * 0.82, 12.0, p.pos.z + 13.0);
  if (!p.alive) target.set(p.pos.x * 0.82, 15, p.pos.z + 12);
  camera.position.lerp(target, 1 - Math.exp(-7 * dt));
  camLook.lerp(tmpV2.set(p.pos.x, 1.5, p.pos.z - 4.2), 1 - Math.exp(-8 * dt));
  camera.lookAt(camLook);
}

// ------------------------------------------------------------------ input
var input = { x: 0, y: 0 };
var attackHeld = false;
var stickZone = document.getElementById('stick');
var stickBase = document.getElementById('stickBase');
var knob = document.getElementById('knob');
var stickId = null, baseCX = 0, baseCY = 0, STICK_R = 54;

function setKnob(dx, dy) {
  knob.style.transform = 'translate(calc(-50% + ' + dx + 'px), ' + dy + 'px)';
}
function stickStart(e) {
  if (stickId !== null) return;
  stickId = e.pointerId;
  var r = stickBase.getBoundingClientRect();
  baseCX = r.left + r.width / 2; baseCY = r.top + r.height / 2;
  stickBase.classList.add('on'); knob.classList.add('on');
  stickMove(e);
}
function stickMove(e) {
  if (stickId !== e.pointerId) return;
  var dx = e.clientX - baseCX, dy = e.clientY - baseCY;
  var d = Math.sqrt(dx * dx + dy * dy);
  var cl = Math.min(d, STICK_R);
  if (d > 0.001) { dx = dx / d * cl; dy = dy / d * cl; }
  setKnob(dx, dy);
  input.x = dx / STICK_R; input.y = dy / STICK_R;
}
function stickEnd(e) {
  if (stickId !== e.pointerId) return;
  stickId = null; input.x = 0; input.y = 0;
  setKnob(0, 0);
  stickBase.classList.remove('on'); knob.classList.remove('on');
}
stickZone.addEventListener('pointerdown', function (e) { e.preventDefault(); stickStart(e); });
window.addEventListener('pointermove', function (e) { if (stickId === e.pointerId) { e.preventDefault(); stickMove(e); } }, { passive: false });
window.addEventListener('pointerup', stickEnd);
window.addEventListener('pointercancel', stickEnd);

var atkBtn = document.getElementById('atk');
atkBtn.addEventListener('pointerdown', function (e) {
  e.preventDefault(); attackHeld = true;
  if (G.player && G.player.alive) {
    var t = heroTarget(G.player, G.player.range + 1.2);
    if (t) basicAttack(G.player, t);
  }
});
['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
  atkBtn.addEventListener(ev, function () { attackHeld = false; });
});

[1, 2, 3].forEach(function (n) {
  var el = document.getElementById('s' + n);
  el.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (G.state === 'play' && G.player && G.player.alive) {
      if (!heroAbility(G.player, n - 1)) {
        if (G.player.cds[n - 1] > 0) A.tone(140, 110, 0.06, 'square', 0.06);
      }
    }
  });
});

window.addEventListener('resize', function () {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});
window.addEventListener('contextmenu', function (e) { e.preventDefault(); });

// ------------------------------------------------------------------ HUD
var H = {
  kB: document.getElementById('kB'), kR: document.getElementById('kR'),
  clock: document.getElementById('clock'), lvl: document.getElementById('lvl'),
  hpF: document.getElementById('hpF'), hpT: document.getElementById('hpT'), mpF: document.getElementById('mpF'),
  goldV: document.getElementById('goldV'), banner: document.getElementById('banner'),
  map: document.getElementById('map'), dbg: document.getElementById('dbg')
};
var mapCtx = H.map.getContext('2d');

var bannerEl = H.banner, bannerT = 0;
function showBanner(text, color) {
  bannerEl.textContent = text;
  bannerEl.style.color = color || '#fff';
  bannerEl.classList.add('on');
  bannerT = 1.7;
}

var deadEl = document.createElement('div');
deadEl.style.cssText = 'position:absolute;inset:0;display:none;place-items:center;pointer-events:none;z-index:9;' +
  'color:#ffb3a6;font-size:15px;font-weight:800;text-shadow:0 2px 10px #000;letter-spacing:.5px';
document.getElementById('app').appendChild(deadEl);

var hurtEl = document.createElement('div');
hurtEl.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:8;opacity:0;transition:opacity .35s;' +
  'background:radial-gradient(ellipse at center,rgba(255,0,0,0) 45%,rgba(190,20,20,.55) 100%)';
document.getElementById('app').appendChild(hurtEl);
function flashHurt() { hurtEl.style.opacity = '1'; setTimeout(function () { hurtEl.style.opacity = '0'; }, 90); }

var hudTick = 0;
function updateHud(dt) {
  var p = G.player; if (!p) return;
  var hpR = Math.max(0, p.hp / p.maxHp), mpR = Math.max(0, p.mana / p.maxMana);
  H.hpF.style.width = (hpR * 100).toFixed(1) + '%';
  H.mpF.style.width = (mpR * 100).toFixed(1) + '%';
  hudTick -= dt;
  if (hudTick <= 0) {
    hudTick = 0.12;
    H.hpT.textContent = Math.ceil(Math.max(0, p.hp)) + '/' + Math.round(p.maxHp);
    H.lvl.textContent = p.level;
    H.goldV.textContent = p.gold;
    H.kB.textContent = G.kills.b; H.kR.textContent = G.kills.r;
    var s = Math.floor(G.time);
    H.clock.textContent = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
    for (var i = 0; i < 3; i++) {
      var el = document.getElementById('s' + (i + 1));
      var cd = p.cds ? p.cds[i] : 0;
      var cdEl = el.querySelector('.cd'), cdT = el.querySelector('.cdT');
      if (cd > 0) {
        el.classList.add('cooling');
        cdEl.style.height = Math.min(100, (cd / ABILITY_DEFS[i].cd) * 100) + '%';
        cdT.textContent = cd > 1 ? Math.ceil(cd) : cd.toFixed(1);
      } else {
        el.classList.remove('cooling');
        cdEl.style.height = '0%';
      }
      if (p.mana < ABILITY_DEFS[i].mana) el.classList.add('nomana'); else el.classList.remove('nomana');
      if (cd <= 0 && p.mana >= ABILITY_DEFS[i].mana) el.classList.add('ready'); else el.classList.remove('ready');
    }
    if (!p.alive && G.state === 'play') {
      deadEl.style.display = 'grid';
      deadEl.textContent = 'العودة بعد ' + Math.max(0, Math.ceil(p.respawnAt - G.time)) + ' ث';
    } else {
      deadEl.style.display = 'none';
    }
  }
  if (bannerT > 0) {
    bannerT -= dt;
    if (bannerT <= 0) bannerEl.classList.remove('on');
  }
}

var mapTick = 0;
function drawMap(dt) {
  mapTick -= dt; if (mapTick > 0) return; mapTick = 0.1;
  var w = 70, h = 150, c = mapCtx;
  c.clearRect(0, 0, w, h);
  c.fillStyle = 'rgba(10,14,20,.85)'; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(74,61,39,.9)'; c.fillRect(27, 6, 16, 138);
  // bases
  c.fillStyle = 'rgba(58,160,224,.55)'; c.fillRect(20, 134, 30, 8);
  c.fillStyle = 'rgba(224,90,68,.55)'; c.fillRect(20, 8, 30, 8);
  function my(z) { return 8 + ((z + 64) / 128) * 134; }
  function mx(x) { return 35 + (x / 13) * 13; }
  for (var i = 0; i < G.towers.length; i++) {
    var t = G.towers[i];
    if (!t.alive) continue;
    c.fillStyle = t.team === 'b' ? (t.invuln ? 'rgba(120,200,255,.35)' : '#63c8ff') : (t.invuln ? 'rgba(255,140,120,.35)' : '#ff7f66');
    c.fillRect(mx(t.pos.x) - 2.5, my(t.pos.z) - 2.5, 5, 5);
  }
  for (var j = 0; j < G.units.length; j++) {
    var u = G.units[j];
    if (!u.alive || u.kind === 'tower') continue;
    if (u.kind === 'minion') {
      c.fillStyle = u.team === 'b' ? 'rgba(99,200,255,.75)' : 'rgba(255,127,102,.75)';
      c.fillRect(mx(u.pos.x) - 1, my(u.pos.z) - 1, 2, 2);
    } else if (!u.isPlayer) {
      c.fillStyle = u.team === 'b' ? '#63c8ff' : '#ff7f66';
      c.beginPath(); c.arc(mx(u.pos.x), my(u.pos.z), 2.6, 0, 6.29); c.fill();
    }
  }
  if (G.player && G.player.alive) {
    c.fillStyle = '#ffe08a';
    c.beginPath(); c.arc(mx(G.player.pos.x), my(G.player.pos.z), 3.4, 0, 6.29); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 1; c.stroke();
  }
}

// ------------------------------------------------------------------ match flow
function clearMatch() {
  G.units.forEach(function (u) {
    if (u.bar && u.bar.parent) scene.remove(u.bar);
    if (u.mesh && u.mesh.parent) scene.remove(u.mesh);
    if (u.mesh) u.mesh.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
  });
  G.fx.forEach(function (f) { if (f.vis) scene.remove(f.vis); if (f.mesh && f.mesh.parent) scene.remove(f.mesh); });
  G.projectiles.forEach(function (p) { if (p.mesh.parent) scene.remove(p.mesh); });
  G.units = []; G.heroes = []; G.towers = []; G.fx = []; G.projectiles = [];
  G.kills = { b: 0, r: 0 }; G.time = 0; G.wave = 0; G.nextWave = CFG.waveStart; G.over = false;
  G.player = null;
  input.x = 0; input.y = 0; attackHeld = false;
  deadEl.style.display = 'none';
}

function spawnHeroes() {
  var p = addUnit({
    team: 'b', kind: 'hero', x: 2.6, z: 58, hp: 1280, mana: 320, atk: 64, range: 2.75,
    aspd: 1.15, speed: 4.6, radius: 0.62, mesh: heroMesh('b', true), isPlayer: true
  });
  p.cds = [0, 0, 0]; p.gold = 0; p.xp = 0; p.level = 1;
  G.player = p;
  var allies = [[-1.5, 56], [5.2, 56.5]];
  allies.forEach(function (a) {
    var u = addUnit({ team: 'b', kind: 'hero', x: a[0], z: a[1], hp: 1180, mana: 300, atk: 56, range: 2.7, aspd: 1.05, speed: 4.4, radius: 0.62, mesh: heroMesh('b', false), bot: true });
    u.cds = [0, 0, 0];
  });
  var foes = [[-2.6, -58], [1.5, -56], [-5.2, -56.5]];
  foes.forEach(function (a) {
    var u = addUnit({ team: 'r', kind: 'hero', x: a[0], z: a[1], hp: 1180, mana: 300, atk: 56, range: 2.7, aspd: 1.05, speed: 4.4, radius: 0.62, mesh: heroMesh('r', false), bot: true });
    u.cds = [0, 0, 0];
  });
  G.heroes.forEach(function (u) { u.bar.visible = true; u.mesh.rotation.y = u.team === 'b' ? Math.PI : 0; u.facing = u.team === 'b' ? Math.PI : 0; });
}

function startMatch() {
  A.init();
  if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume();
  clearMatch();
  spawnTowers();
  spawnHeroes();
  G.state = 'play';
  document.getElementById('start').classList.add('hide');
  document.getElementById('end').classList.add('hide');
  document.getElementById('load').classList.add('hide');
  camera.position.set(2.6, 12.0, 71.0);
  camLook.set(2.6, 1.5, 53.8);
  G.nextWave = CFG.waveStart;
  G.lastT = performance.now();
  showBanner('ابدأ التقدّم', '#ffe08a');
  setTimeout(function () { var h = document.getElementById('hint'); if (h) h.style.opacity = '0'; }, 7000);
}

function endMatch(win) {
  if (G.state !== 'play') return;
  G.state = 'over';
  var p = G.player;
  document.getElementById('endTitle').textContent = win ? 'النصر' : 'الهزيمة';
  document.getElementById('endTitle').className = win ? 'win' : 'lose';
  document.getElementById('endSub').textContent = win ? 'سقط برج قاعدة الخصم' : 'سقط برج قاعدتك';
  document.getElementById('eK').textContent = p.kills;
  document.getElementById('eD').textContent = p.deaths;
  document.getElementById('eG').textContent = p.gold;
  var s = Math.floor(G.time);
  document.getElementById('eT').textContent = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  document.getElementById('end').classList.remove('hide');
  if (win) A.win(); else A.lose();
}

document.getElementById('startBtn').addEventListener('click', function () { startMatch(); });
document.getElementById('againBtn').addEventListener('click', function () { startMatch(); });

// ------------------------------------------------------------------ loop
var fpsAcc = 0, fpsN = 0, quality = 1;
function step(dt) {
  if (G.state !== 'play') return;
  G.time += dt;
  if (G.time >= G.nextWave) { G.nextWave += CFG.waveEvery; spawnWave(); }
  for (var i = 0; i < G.units.length; i++) {
    var u = G.units[i];
    if (u.kind === 'tower') updateTower(u, dt);
    else if (u.kind === 'minion') updateMinion(u, dt);
    else if (u.kind === 'hero') {
      if (u.hitT > 0) u.hitT -= dt;
      if (u.isPlayer) updatePlayerHero(u, dt); else updateBotHero(u, dt);
    }
    if (u.bar) {
      var showBar = u.alive && (u.kind !== 'minion' || u.hp < u.maxHp);
      u.bar.visible = showBar;
      if (showBar) setBar(u);
    }
    if (u.mesh && u.hitT > 0) {
      u.mesh.position.y = Math.sin(u.hitT * 40) * 0.06;
    } else if (u.mesh) {
      u.mesh.position.y = 0;
    }
  }
  separate();
  updateProjectiles(dt);
  updateFx(dt);
}

function frame(now) {
  requestAnimationFrame(frame);
  var dt = (now - (G.lastT || now)) / 1000;
  G.lastT = now;
  if (dt > 0.06) dt = 0.06;
  if (dt <= 0) dt = 0.016;

  step(dt);
  updateCamera(dt);
  if (G.player) { updateHud(dt); drawMap(dt); }

  // adaptive resolution: keep a mid-range phone smooth
  fpsAcc += dt; fpsN++;
  if (fpsN >= 45) {
    var avg = fpsAcc / fpsN;
    if (avg > 0.026 && quality > 0.62) {
      quality -= 0.12;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP) * quality);
    }
    fpsAcc = 0; fpsN = 0;
  }
  renderer.render(scene, camera);
}

requestAnimationFrame(frame);

// boot: draw the lane behind the start screen so it never looks broken
spawnTowers();
spawnHeroes();
G.state = 'idle';
document.getElementById('load').classList.add('hide');
if (window.location.search.indexOf('debug') >= 0) {
  H.dbg.style.display = 'block'; window.__G = G; window.__renderer = renderer;
  window.__ff = function (sec) { var n = Math.round(sec / 0.033); for (var i = 0; i < n; i++) step(0.033); return G.time; };
  window.__snap = function () { for (var i = 0; i < 60; i++) updateCamera(0.06); };
  window.__input = input;
}

})();
