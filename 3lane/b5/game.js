/* نزاع النيل — one-lane MOBA. Original work: geometry, effects and audio are generated in code. */
(function () {
'use strict';

// ------------------------------------------------------------------ config
var CFG = {
  blueBaseZ: 60, redBaseZ: -60, baseTowerZ: 50,
  // three lanes; t=0 at the blue end, t=1 at the red end
  laneDefs: [
    { id: 'mid', pts: [[0, 50], [0.8, 26], [0.5, 8], [-1, -8], [-0.5, -26], [0, -50]] },
    { id: 'top', pts: [[0, 50], [-4, 48], [-8.8, 45], [-13.8, 37], [-21.7, 29], [-28.7, 21], [-32.7, 13], [-34.7, 5], [-34.9, 0], [-34.2, -7], [-31.9, -15], [-28.0, -23], [-23.75, -27], [-19.1, -31], [-15.1, -35], [-10.55, -43], [-7.5, -47], [-4, -50], [0, -52]] },
    { id: 'bot', pts: [[0, 50], [4, 48], [8.8, 45], [13.8, 37], [21.7, 29], [28.7, 21], [32.7, 13], [34.7, 5], [34.9, 0], [34.2, -7], [31.9, -15], [28.0, -23], [23.75, -27], [19.1, -31], [15.1, -35], [10.55, -43], [7.5, -47], [4, -50], [0, -52]] }
  ],
  waveEvery: 26, waveStart: 4,
  // jungle: four buff camps between the lanes, one big neutral objective in the middle
  camps: [
    { x: -12, z: 14, buff: 'atk', label: 'معسكر القوة' },
    { x: 12, z: 14, buff: 'spd', label: 'معسكر السرعة' },
    { x: -12, z: -14, buff: 'spd', label: 'معسكر السرعة' },
    { x: 12, z: -14, buff: 'atk', label: 'معسكر القوة' }
  ],
  objective: { x: -9, z: 2, hp: 5200, label: 'وحش النيل' },
  // the painted lagoon: nothing solid is placed in the water
  lagoon: { x: -3.5, z: 2, rx: 12.5, rz: 13.5 },
  campRespawn: 95, objectiveRespawn: 210,
  heroSpawn: { b: { x: 0, z: 58 }, r: { x: 0, z: -58 } },
  colors: {
    bMain: 0x5aa2d8, bDark: 0x1a3348, bLight: 0xd2ecf6,
    rMain: 0xa8432f, rDark: 0x351410, rLight: 0xe8b09c,
    lane: 0x8d9284, sand: 0x2c3530, rock: 0x5b625d, gold: 0xe8b54a
  }
};

var LANES = [];
(function buildLanes() {
  CFG.laneDefs.forEach(function (d) {
    var pts = d.pts, seg = [], total = 0;
    for (var i = 1; i < pts.length; i++) {
      var dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1];
      var L = Math.sqrt(dx * dx + dz * dz);
      seg.push(L); total += L;
    }
    LANES.push({ id: d.id, pts: pts, seg: seg, len: total });
  });
})();

function lanePoint(lane, t) {
  var d = Math.max(0, Math.min(1, t)) * lane.len, pts = lane.pts;
  for (var i = 1; i < pts.length; i++) {
    var L = lane.seg[i - 1];
    if (d <= L || i === pts.length - 1) {
      var f = L > 0 ? Math.min(1, d / L) : 0;
      return { x: pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, z: pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f };
    }
    d -= L;
  }
  return { x: 0, z: 0 };
}

function distToLane(x, z, lane) {
  var pts = lane.pts, best = 1e9;
  for (var i = 1; i < pts.length; i++) {
    var ax = pts[i - 1][0], az = pts[i - 1][1], bx = pts[i][0], bz = pts[i][1];
    var dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    var t = L2 > 0 ? ((x - ax) * dx + (z - az) * dz) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    var px = ax + dx * t, pz = az + dz * t;
    var d = Math.sqrt((x - px) * (x - px) + (z - pz) * (z - pz));
    if (d < best) best = d;
  }
  return best;
}

// ------------------------------------------------------------------ three basics
var canvas = document.getElementById('gl');
var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
var DPR_CAP = 1.75;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.setClearColor(0x0b0f14, 1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

var scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0b0f14, 55, 115);

var camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 240);
camera.position.set(0, 22, 76);

scene.background = new THREE.Color(0x24343d);
scene.fog = new THREE.Fog(0x2b3d47, 52, 135);
scene.add(new THREE.HemisphereLight(0x9dc0d8, 0x1d2a24, 0.62));
var sun = new THREE.DirectionalLight(0xffe8c8, 1.5);
sun.position.set(-22, 34, 16);
sun.castShadow = true;
sun.shadow.mapSize.width = 1024;
sun.shadow.mapSize.height = 1024;
sun.shadow.camera.left = -34; sun.shadow.camera.right = 34;
sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -34;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 90;
sun.shadow.bias = -0.0012;
sun.shadow.normalBias = 0.035;
scene.add(sun);
scene.add(sun.target);
var rim = new THREE.DirectionalLight(0x5c93c8, 0.42);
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

var GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sph: new THREE.SphereGeometry(1, 8, 6),
  cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
  cyl12: new THREE.CylinderGeometry(1, 1, 1, 12),
  taper: new THREE.CylinderGeometry(0.72, 1, 1, 8),
  cone: new THREE.ConeGeometry(1, 1, 6),
  cone4: new THREE.ConeGeometry(1, 1, 4),
  oct: new THREE.OctahedronGeometry(1, 0),
  ico: new THREE.IcosahedronGeometry(1, 0),
  dodec: new THREE.DodecahedronGeometry(1, 0),
  tor: new THREE.TorusGeometry(1, 0.12, 4, 14)
};

function MB() { this.p = []; this.n = []; this.c = []; this.u = []; }
MB.prototype.add = function (geo, color, m, uvScale) {
  var g = geo.index ? geo.toNonIndexed() : geo;
  var pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv;
  var us = uvScale === undefined ? 1 : uvScale;
  var col = new THREE.Color(color);
  var nm = new THREE.Matrix3().getNormalMatrix(m);
  var v = new THREE.Vector3(), vn = new THREE.Vector3();
  for (var i = 0; i < pa.count; i++) {
    v.fromBufferAttribute(pa, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z);
    vn.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); this.n.push(vn.x, vn.y, vn.z);
    this.c.push(col.r, col.g, col.b);
    if (ua) this.u.push(ua.getX(i) * us, ua.getY(i) * us); else this.u.push(0, 0);
  }
};
MB.prototype.build = function (fade) {
  var g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
  var m = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.82, metalness: 0.06,
    map: fade ? TEX.stoneMap : null, normalMap: fade ? TEX.stoneNormal : null
  });
  if (fade) { m.transparent = true; m.opacity = 1; }
  var mesh = new THREE.Mesh(g, m);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
};

// ------------------------------------------------------------------ textures (tiny, generated once, reused)
function cvs(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function toTex(c, rx, ry) {
  var t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx || 1, ry || 1);
  t.anisotropy = 2;
  return t;
}
function heightToNormal(src, strength) {
  var w = src.width, h = src.height;
  var sctx = src.getContext('2d');
  var d = sctx.getImageData(0, 0, w, h).data;
  var out = cvs(w, h), octx = out.getContext('2d');
  var img = octx.createImageData(w, h), o = img.data;
  function lum(x, y) { var i = (((y + h) % h) * w + ((x + w) % w)) * 4; return (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255; }
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      var dx = (lum(x + 1, y) - lum(x - 1, y)) * strength;
      var dy = (lum(x, y + 1) - lum(x, y - 1)) * strength;
      var nz = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      var i2 = (y * w + x) * 4;
      o[i2] = (dx * nz * 0.5 + 0.5) * 255;
      o[i2 + 1] = (dy * nz * 0.5 + 0.5) * 255;
      o[i2 + 2] = (nz * 0.5 + 0.5) * 255;
      o[i2 + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}
function noiseCanvas(size, base, tones, blobs, blobScale) {
  var c = cvs(size, size), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, size, size);
  for (var i = 0; i < (blobs || 26); i++) {
    var bx = Math.random() * size, by = Math.random() * size;
    var r = size * (0.10 + Math.random() * 0.30) * (blobScale || 1);
    var t = tones[(Math.random() * tones.length) | 0];
    var gr = x.createRadialGradient(bx, by, 0, bx, by, r);
    gr.addColorStop(0, t + ',0.55)'); gr.addColorStop(1, t + ',0)');
    x.fillStyle = gr;
    x.beginPath(); x.arc(bx, by, r, 0, 6.2832); x.fill();
  }
  for (var n = 0; n < size * 26; n++) {
    x.fillStyle = 'rgba(0,0,0,' + (0.03 + Math.random() * 0.09) + ')';
    var s2 = 1 + Math.random() * 2.2;
    x.fillRect(Math.random() * size, Math.random() * size, s2, s2);
  }
  for (var m = 0; m < size * 10; m++) {
    x.fillStyle = 'rgba(255,255,255,' + (0.015 + Math.random() * 0.045) + ')';
    x.fillRect(Math.random() * size, Math.random() * size, 1.6, 1.6);
  }
  return c;
}
function stoneCanvas(size) {
  var c = cvs(size, size), x = c.getContext('2d');
  x.fillStyle = '#6f7672'; x.fillRect(0, 0, size, size);
  var rows = 5, bh = size / rows;
  for (var r = 0; r < rows; r++) {
    var off = (r % 2) * (size / 8);
    for (var k = -1; k < 4; k++) {
      var bx = off + k * (size / 4), by = r * bh;
      var sh = 0.86 + Math.random() * 0.22;
      x.fillStyle = 'rgb(' + Math.round(122 * sh) + ',' + Math.round(130 * sh) + ',' + Math.round(126 * sh) + ')';
      x.fillRect(bx + 2, by + 2, size / 4 - 4, bh - 4);
      x.fillStyle = 'rgba(0,0,0,0.2)';
      x.fillRect(bx + 2, by + bh - 4, size / 4 - 4, 2);
    }
  }
  for (var i = 0; i < size * 8; i++) {
    x.fillStyle = 'rgba(0,0,0,' + (Math.random() * 0.1) + ')';
    x.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
  return c;
}
function hexCanvas(size) {
  var c = cvs(size, size), x = c.getContext('2d');
  x.fillStyle = '#0b1a26'; x.fillRect(0, 0, size, size);
  var r = size / 8;
  x.strokeStyle = 'rgba(140,220,255,0.85)'; x.lineWidth = 2;
  for (var row = -1; row < 9; row++) {
    for (var col = -1; col < 9; col++) {
      var cx = col * r * 1.5, cy = row * r * Math.sqrt(3) + (col % 2 ? r * Math.sqrt(3) / 2 : 0);
      x.beginPath();
      for (var i = 0; i < 6; i++) {
        var a = Math.PI / 3 * i;
        var px = cx + Math.cos(a) * r * 0.94, py = cy + Math.sin(a) * r * 0.94;
        if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
      }
      x.closePath(); x.stroke();
    }
  }
  return c;
}
function patchCanvas() {
  var c = cvs(256, 256), x = c.getContext('2d');
  x.clearRect(0, 0, 256, 256);
  for (var i = 0; i < 34; i++) {
    var bx = Math.random() * 256, by = Math.random() * 256, r = 26 + Math.random() * 62;
    var dark = Math.random() < 0.55;
    var gr = x.createRadialGradient(bx, by, 0, bx, by, r);
    gr.addColorStop(0, dark ? 'rgba(16,28,26,0.55)' : 'rgba(96,124,104,0.4)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.beginPath(); x.arc(bx, by, r, 0, 6.2832); x.fill();
  }
  var t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
  return t;
}
function shoulderCanvas() {
  var c = cvs(64, 8), x = c.getContext('2d');
  var gr = x.createLinearGradient(0, 0, 64, 0);
  gr.addColorStop(0, 'rgba(30,42,36,0)');
  gr.addColorStop(0.28, 'rgba(30,42,36,0.55)');
  gr.addColorStop(0.5, 'rgba(30,42,36,0.72)');
  gr.addColorStop(0.72, 'rgba(30,42,36,0.55)');
  gr.addColorStop(1, 'rgba(30,42,36,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 8);
  var t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

var TEX = {};
function buildTextures() {
  var sc = noiseCanvas(256, '#8d9284', ['rgba(112,118,106', 'rgba(156,160,144', 'rgba(96,102,92'], 14, 0.42);
  TEX.sandMap = toTex(sc, 4, 4);
  TEX.sandNormal = toTex(heightToNormal(sc, 1.1), 4, 4);
  var jc = noiseCanvas(256, '#2c3c3c', ['rgba(36,50,50', 'rgba(52,70,68', 'rgba(28,40,40', 'rgba(62,84,78'], 46);
  TEX.jungleMap = toTex(jc, 7, 7);
  TEX.jungleNormal = toTex(heightToNormal(jc, 1.6), 7, 7);
  var st = stoneCanvas(128);
  TEX.stoneMap = toTex(st, 2, 2);
  TEX.stoneNormal = toTex(heightToNormal(st, 2.4), 2, 2);
  var hx = hexCanvas(128);
  TEX.hexMap = toTex(hx, 2, 1);
  TEX.hexNormal = toTex(heightToNormal(hx, 1.2), 2, 1);
  TEX.shoulder = shoulderCanvas();
  TEX.patch = patchCanvas();
}
buildTextures();

var _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _sv = new THREE.Vector3();
function part(mb, geo, color, x, y, z, rx, ry, rz, sx, sy, sz, uvScale) {
  _e.set(rx || 0, ry || 0, rz || 0);
  _q.setFromEuler(_e);
  _v.set(x || 0, y || 0, z || 0);
  _sv.set(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz);
  _m4.compose(_v, _q, _sv);
  mb.add(geo, color, _m4, uvScale);
}

// ------------------------------------------------------------------ world
var world = new THREE.Group();
scene.add(world);

// the painted map: one hand-painted image, mapped so that world x -46.5..46.5 and z -62..62
// are exactly the image's edges. Every lane below was measured off this painting.
var GROUND_W = 93, GROUND_D = 124;
var paintedTex = new THREE.Texture();
(function () {
  var img = new Image();
  img.onload = function () {
    paintedTex.image = img;
    paintedTex.flipY = false;
    paintedTex.minFilter = THREE.LinearMipmapLinearFilter;
    paintedTex.magFilter = THREE.LinearFilter;
    paintedTex.anisotropy = 4;
    paintedTex.needsUpdate = true;
  };
  img.src = window.__MAP_IMG || 'map-ground.jpg';
})();

function buildGround() {
  // dark jungle bed that carries on past the painting, under the fog
  var bed = new THREE.Mesh(new THREE.PlaneGeometry(220, 240),
    new THREE.MeshStandardMaterial({ color: 0x17251f, roughness: 1, metalness: 0 }));
  bed.rotation.x = -Math.PI / 2;
  bed.position.y = -0.06;
  world.add(bed);

  var g = new THREE.Mesh(new THREE.PlaneGeometry(GROUND_W, GROUND_D),
    new THREE.MeshStandardMaterial({ map: paintedTex, roughness: 0.97, metalness: 0, color: 0xb2beb7 }));
  g.rotation.x = -Math.PI / 2;
  g.position.y = 0;
  g.receiveShadow = true;
  world.add(g);


  // base plazas: only thin rims, the painted platforms carry the floor
  [[CFG.blueBaseZ - 2, 0x16232c], [CFG.redBaseZ + 2, 0x2c1613]].forEach(function (p) {
    var warm = p[0] === CFG.blueBaseZ - 2;
    var rim2 = new THREE.Mesh(new THREE.RingGeometry(10.5, 10.95, 44),
      new THREE.MeshStandardMaterial({ color: warm ? 0x8f7024 : 0x53636c, roughness: 0.88, metalness: 0.12 }));
    rim2.rotation.x = -Math.PI / 2;
    rim2.position.set(0, 0.05, p[0]);
    world.add(rim2);
    var inner = new THREE.Mesh(new THREE.RingGeometry(3.3, 3.62, 32),
      new THREE.MeshStandardMaterial({ color: warm ? 0x7d6222 : 0x4a5a63, roughness: 0.9, metalness: 0.1 }));
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(0, 0.05, p[0]);
    world.add(inner);
  });
}

function jitterGeo(g, amt) {
  var p = g.attributes.position, seen = {};
  for (var i = 0; i < p.count; i++) {
    var key = p.getX(i).toFixed(3) + ',' + p.getY(i).toFixed(3) + ',' + p.getZ(i).toFixed(3);
    if (seen[key] === undefined) seen[key] = 1 - amt + Math.random() * amt * 2;
    var k = seen[key];
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.84, p.getZ(i) * k);
  }
  g.computeVertexNormals(); return g;
}
function treeGeometry(kind) {
  var mb = new MB();
  if (kind === 1) {
    // tall, narrow: a stack of shrinking clusters
    part(mb, GEO.cyl6, 0x39312a, 0, 1.3, 0, 0, 0, 0, 0.16, 2.6, 0.16);
    part(mb, GEO.ico, 0x35503f, 0, 2.3, 0, 0.4, 0.6, 0.2, 0.86, 0.72, 0.82);
    part(mb, GEO.ico, 0x41624e, 0.18, 3.0, -0.12, 0.9, 0.3, 0.4, 0.72, 0.6, 0.7);
    part(mb, GEO.ico, 0x2d4336, -0.22, 3.5, 0.1, 0.3, 1.4, 0, 0.6, 0.5, 0.58);
    part(mb, GEO.ico, 0x50775c, 0.05, 4.0, -0.04, 0.6, 0.8, 0.3, 0.44, 0.4, 0.44);
    part(mb, GEO.ico, 0x5e8a6a, 0.0, 4.3, 0.0, 0.2, 0.4, 0.6, 0.26, 0.24, 0.26);
  } else {
    // broad, low, wide crown with a lighter top
    part(mb, GEO.cyl6, 0x3b3228, 0, 1.0, 0, 0, 0, 0, 0.21, 2.0, 0.21);
    part(mb, GEO.cyl6, 0x3b3228, 0.32, 1.75, 0.1, 0, 0, -0.5, 0.1, 0.9, 0.1);
    part(mb, GEO.ico, 0x2f4739, 0, 2.5, 0, 0.3, 0.5, 0.1, 1.2, 0.78, 1.14);
    part(mb, GEO.ico, 0x3d5a47, 0.56, 2.78, 0.22, 0.9, 0.2, 0.3, 0.78, 0.58, 0.76);
    part(mb, GEO.ico, 0x2a3f33, -0.52, 2.72, -0.28, 0.2, 1.3, 0, 0.76, 0.54, 0.72);
    part(mb, GEO.ico, 0x456851, -0.1, 3.12, 0.5, 0.6, 1.1, 0.2, 0.62, 0.46, 0.6);
    part(mb, GEO.ico, 0x527d5f, 0.14, 3.34, -0.2, 0.5, 0.9, 0.2, 0.5, 0.42, 0.5);
  }
  return mb.build().geometry;
}
function cardGeo(tile, quads) {
  var g = new THREE.BufferGeometry();
  var pos = [], uv = [], idx = [], n = quads || 3;
  var u0 = tile / 4, u1 = (tile + 1) / 4;
  for (var k = 0; k < n; k++) {
    var a = k * Math.PI / n, ca = Math.cos(a), sa = Math.sin(a), b = k * 4;
    pos.push(-0.5 * ca, 0, -0.5 * sa, 0.5 * ca, 0, 0.5 * sa, 0.5 * ca, 1, 0.5 * sa, -0.5 * ca, 1, -0.5 * sa);
    uv.push(u0, 0, u1, 0, u1, 1, u0, 1);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
var _blobTex = null, propList = [];
function blobCanvas() {
  if (_blobTex) return _blobTex;
  var c = cvs(64, 64), x = c.getContext('2d');
  var gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(6,14,12,0.85)');
  gr.addColorStop(0.55, 'rgba(6,14,12,0.45)');
  gr.addColorStop(1, 'rgba(6,14,12,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  _blobTex = new THREE.CanvasTexture(c);
  return _blobTex;
}

function buildWalls() {
  var d = new THREE.Object3D();
  function clearOfLanes(x, z, pad) {
    for (var i = 0; i < LANES.length; i++) if (distToLane(x, z, LANES[i]) < pad) return false;
    if (Math.hypot(x, z - CFG.blueBaseZ) < 15) return false;
    if (Math.hypot(x, z - CFG.redBaseZ) < 15) return false;
    var lg = CFG.lagoon, lx = (x - lg.x) / lg.rx, lz = (z - lg.z) / lg.rz;
    if (lx * lx + lz * lz < 1) return false;
    return true;
  }

  // --- props: painted cards on the painted ground, one draw call per type
  var propTex = new THREE.Texture();
  (function () {
    var img = new Image();
    img.onload = function () { propTex.image = img; propTex.needsUpdate = true; };
    img.src = window.__PROP_IMG || 'prop-atlas.png';
  })();
  var propMat = new THREE.MeshBasicMaterial({ map: propTex, transparent: true, alphaTest: 0.42, side: THREE.DoubleSide, color: 0xe2e8e0 });
  var blobList = [];
  var PROP = [
    { tile: 0, count: 104, min: 3.2, max: 5.4, pad: 7.6, blob: 1.0 },   // tree
    { tile: 2, count: 86,  min: 1.5, max: 2.8, pad: 6.0, blob: 0.8 },   // bush
    { tile: 1, count: 130, min: 1.0, max: 2.4, pad: 6.4, blob: 1.1 },   // rock
    { tile: 3, count: 250, min: 0.7, max: 1.6, pad: 4.6, blob: 0 }
  ];
  PROP.forEach(function (p) {
    var mesh = new THREE.InstancedMesh(cardGeo(p.tile, 4), propMat, p.count);
    var n = 0, guard = 0;
    while (n < p.count && guard++ < 9000) {
      var px = rnd(-46, 46), pz = rnd(-57, 57);
      if (!clearOfLanes(px, pz, p.pad)) continue;
      var sc = rnd(p.min, p.max);
      d.position.set(px, -0.03, pz);
      d.rotation.set(0, rnd(0, 6.28), 0);
      d.scale.set(sc, sc * rnd(0.9, 1.15), sc);
      d.updateMatrix(); mesh.setMatrixAt(n++, d.matrix);
      propList.push({ mesh: mesh, i: n - 1, x: px, z: pz, s: sc, sy: sc * d.scale.y / sc, rot: d.rotation.y, hidden: false });
      if (p.blob) blobList.push([px, pz, sc * p.blob]);
    }
    for (var k = n; k < p.count; k++) { d.position.set(0, -80, 0); d.scale.set(0.01, 0.01, 0.01); d.updateMatrix(); mesh.setMatrixAt(k, d.matrix); }
    mesh.instanceMatrix.needsUpdate = true; world.add(mesh);
  });

  // --- soft contact shadows under the painted cards
  var blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: blobCanvas(), transparent: true, opacity: 0.42, depthWrite: false }), blobList.length || 1);
  for (var bi = 0; bi < blobList.length; bi++) {
    var b2 = blobList[bi];
    d.position.set(b2[0], 0.012, b2[1]);
    d.rotation.set(-Math.PI / 2, 0, 0);
    d.scale.set(b2[2] * 1.5, b2[2] * 1.5, 1);
    d.updateMatrix(); blobs.setMatrixAt(bi, d.matrix);
  }
  blobs.instanceMatrix.needsUpdate = true; world.add(blobs);
}

// props between the camera and the player fade out so the hero is never hidden
var propTick = 0, _pod = new THREE.Object3D();
function updateProps(dt) {
  propTick -= dt; if (propTick > 0) return; propTick = 0.1;
  var p = G.player; if (!p) return;
  var cx = p.pos.x * 0.86, cz = p.pos.z + 7.4;
  var dx = p.pos.x - cx, dz = p.pos.z - cz, len2 = dx * dx + dz * dz;
  if (len2 < 0.001) return;
  for (var i = 0; i < propList.length; i++) {
    var o = propList[i], hide = false;
    var t = ((o.x - cx) * dx + (o.z - cz) * dz) / len2;
    if (t > 0.04 && t < 1.02) {
      var qx = cx + dx * t, qz = cz + dz * t;
      var ex = o.x - qx, ez = o.z - qz, rad = 2.0 + o.s * 0.52;
      hide = (ex * ex + ez * ez) < rad * rad;
    }
    if (hide === o.hidden) continue;
    o.hidden = hide;
    _pod.position.set(o.x, -0.03, o.z);
    _pod.rotation.set(0, o.rot, 0);
    _pod.scale.set(hide ? 0.0001 : o.s, hide ? 0.0001 : o.sy, hide ? 0.0001 : o.s);
    _pod.updateMatrix();
    o.mesh.setMatrixAt(o.i, _pod.matrix);
    o.mesh.instanceMatrix.needsUpdate = true;
  }
}

function buildBase(team) {
  var g = new THREE.Group();
  var dir = team === 'b' ? 1 : -1;
  var z = team === 'b' ? CFG.blueBaseZ + 2 : CFG.redBaseZ - 2;
  var c1 = team === 'b' ? CFG.colors.bDark : CFG.colors.rDark;
  var c2 = team === 'b' ? CFG.colors.bMain : CFG.colors.rMain;
  // no solid disc here: the painted platform is the floor
  for (var sx = -1; sx <= 1; sx += 2) {
    g.add(cyl(1.0, 1.3, 5.4, 6, c1, sx * 8.5, 2.9, z + dir * 1.5));
    var glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), basic(c2, 0.95));
    glow.position.set(sx * 8.5, 6.1, z + dir * 1.5);
    g.add(glow);
  }
  var core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 0), mat(c2, { emissive: c2, ei: 0.5 }));
  core.position.set(8.5, 1.9, z + dir * 1.0);
  g.add(core);
  g.add(cyl(1.05, 1.35, 1.0, 8, c1, 8.5, 0.5, z + dir * 1.0));
  g.userData.core = core;
  world.add(g);
  return g;
}

var bases = { b: buildBase('b'), r: buildBase('r') };

buildGround();
buildWalls();

// ------------------------------------------------------------------ audio (synthesised, effects only, never music)
var A = {
  ctx: null, master: null, on: true, muted: false,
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
    if (!this.on || this.muted || !this.ctx) return;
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
  units: [], heroes: [], towers: [], monsters: [], projectiles: [], fx: [], walls: [], zones: [],
  time: 0, state: 'idle', kills: { b: 0, r: 0 },
  player: null, nextWave: CFG.waveStart, wave: 0, bannerT: 0, lastT: 0, over: false
};

// ------------------------------------------------------------------ player nameplate (in the world, above the hero)
var plateC = cvs(256, 56), plateX = plateC.getContext('2d');
var plateTex = new THREE.CanvasTexture(plateC);
var plateSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: plateTex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
plateSprite.scale.set(3.0, 0.656, 1); plateSprite.renderOrder = 40; plateSprite.visible = false;
var plateKey = '';
function roundRect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
}
function drawPlate(p) {
  if (window.__clean) { plateSprite.visible = false; return; }
  if (!p) { plateSprite.visible = false; return; }
  var hp = Math.max(0, p.hp), mp = Math.max(0, p.mana), res = p.resolve || 0;
  var key = Math.round(hp) + '|' + Math.round(mp) + '|' + p.level + '|' + res + '|' + (p.alive ? 1 : 0);
  if (key !== plateKey) {
    plateKey = key;
    var W = 256, x = plateX;
    x.clearRect(0, 0, W, 56);
    // name + level
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.font = '700 15px system-ui,"Segoe UI",sans-serif';
    x.fillStyle = 'rgba(0,0,0,.55)'; x.fillText('ثوران', W / 2 + 1, 15);
    x.fillStyle = '#eaf2f8'; x.fillText('ثوران', W / 2, 14);
    x.beginPath(); x.arc(14, 9, 9, 0, 6.2832); x.fillStyle = 'rgba(10,14,20,.85)'; x.fill();
    x.lineWidth = 1.4; x.strokeStyle = 'rgba(255,200,87,.8)'; x.stroke();
    x.font = '800 12px system-ui,sans-serif'; x.fillStyle = '#ffc857'; x.fillText(p.level, 14, 14);
    // hp
    var hpR = Math.max(0, hp / p.maxHp);
    roundRect(x, 10, 22, W - 20, 15, 7); x.fillStyle = 'rgba(3,8,5,.85)'; x.fill();
    x.save(); x.beginPath(); roundRect(x, 10, 22, W - 20, 15, 7); x.clip();
    x.fillStyle = hpR > 0.5 ? '#4fdc72' : (hpR > 0.22 ? '#e8c33c' : '#e8503c');
    x.fillRect(10, 22, (W - 20) * hpR, 15); x.restore();
    x.font = '800 13px system-ui,sans-serif'; x.fillStyle = '#fff';
    x.shadowColor = 'rgba(0,0,0,.9)'; x.shadowBlur = 3;
    x.fillText(Math.ceil(hp) + ' / ' + Math.round(p.maxHp), W / 2, 34);
    x.shadowBlur = 0;
    // mana
    var mpR = Math.max(0, mp / p.maxMana);
    roundRect(x, 10, 40, W - 20, 9, 4); x.fillStyle = 'rgba(3,5,12,.85)'; x.fill();
    x.save(); x.beginPath(); roundRect(x, 10, 40, W - 20, 9, 4); x.clip();
    x.fillStyle = '#3f8ce8'; x.fillRect(10, 40, (W - 20) * mpR, 9); x.restore();
    plateTex.needsUpdate = true;
  }
  plateSprite.visible = !!p.alive;
  plateSprite.position.set(p.pos.x, (p.barY || 2.9) + 1.0, p.pos.z);
}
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
  var light = team === 'b' ? CFG.colors.bLight : CFG.colors.rLight;
  var accent = CFG.colors.gold, skin = 0x8a6a4a, mb = new MB();
  function P(geo, col, x, y, z, rx, ry, rz, sx, sy, sz) { part(mb, geo, col, x, y, z, rx, ry, rz, sx, sy, sz); }

  // legs: heavy boots, greaves, knees, thighs
  for (var sg = -1; sg <= 1; sg += 2) {
    P(GEO.box, dark, sg * 0.19, 0.09, 0.04, 0, 0, 0, 0.26, 0.18, 0.38);
    P(GEO.box, 0x1b2228, sg * 0.19, 0.42, 0, 0, 0, 0, 0.19, 0.56, 0.21);
    P(GEO.oct, light, sg * 0.19, 0.73, 0.03, 0, 0, 0, 0.12, 0.12, 0.12);
    P(GEO.box, dark, sg * 0.19, 0.97, 0, 0, 0, 0, 0.23, 0.42, 0.25);
  }
  // hips, belt, torso
  P(GEO.box, dark, 0, 1.2, 0, 0, 0, 0, 0.64, 0.16, 0.42);
  P(GEO.oct, accent, 0, 1.2, 0.22, 0, 0, 0, 0.09, 0.1, 0.05);
  P(GEO.box, main, 0, 1.52, 0, 0, 0, 0, 0.58, 0.52, 0.38);
  P(GEO.box, light, 0, 1.6, 0.2, 0, 0, 0, 0.44, 0.32, 0.08);
  P(GEO.box, dark, 0, 1.36, 0.19, 0, 0, 0, 0.3, 0.12, 0.06);
  // shoulders and arms
  for (var s2 = -1; s2 <= 1; s2 += 2) {
    P(GEO.ico, main, s2 * 0.45, 1.76, 0, 0, 0, s2 * 0.2, 0.34, 0.3, 0.36);
    P(GEO.ico, dark, s2 * 0.45, 1.72, -0.02, 0, 0, s2 * 0.2, 0.36, 0.2, 0.38);
    P(GEO.cone4, light, s2 * 0.53, 1.9, 0, 0, 0, s2 * 0.5, 0.1, 0.24, 0.1);
    P(GEO.box, dark, s2 * 0.46, 1.5, 0.02, 0.08, 0, 0, 0.17, 0.36, 0.19);
    P(GEO.box, main, s2 * 0.48, 1.2, 0.04, 0.12, 0, 0, 0.16, 0.32, 0.17);
    P(GEO.oct, light, s2 * 0.49, 1.02, 0.05, 0, 0, 0, 0.12, 0.14, 0.12);
  }
  // neck, head, helmet with a tall crest
  P(GEO.cyl6, 0x6d5236, 0, 1.83, 0, 0, 0, 0, 0.11, 0.12, 0.11);
  P(GEO.box, skin, 0, 2.0, 0, 0, 0, 0, 0.28, 0.26, 0.28);
  P(GEO.box, dark, 0, 2.15, 0, 0, 0, 0, 0.35, 0.22, 0.35);
  P(GEO.box, main, 0, 2.04, 0.02, 0, 0, 0, 0.37, 0.1, 0.37);
  P(GEO.box, light, 0, 1.99, 0.16, 0, 0, 0, 0.2, 0.045, 0.03);
  P(GEO.box, light, 0, 2.36, -0.04, 0.16, 0, 0, 0.075, 0.34, 0.46);
  P(GEO.cone4, accent, 0, 2.52, -0.2, 0.5, 0, 0, 0.055, 0.22, 0.055);
  // cape
  P(GEO.box, main, 0, 1.22, -0.26, 0.16, 0, 0, 0.42, 0.86, 0.06);
  P(GEO.box, dark, 0, 0.84, -0.3, 0.3, 0, 0, 0.34, 0.3, 0.06);
  P(GEO.box, accent, 0, 1.9, -0.26, 0.1, 0, 0, 0.5, 0.12, 0.07);
  // shield on the left arm
  P(GEO.cyl8, main, -0.66, 1.14, 0.1, 0, 0, 0.34, 0.34, 0.42, 0.09);
  P(GEO.oct, accent, -0.68, 1.14, 0.16, 0, 0, 0, 0.08, 0.1, 0.05);
  P(GEO.box, light, -0.66, 1.31, 0.12, 0, 0, 0.34, 0.26, 0.05, 0.04);
  g.add(mb.build());

  // spear, held in the right hand, reaching above the head
  var wmb = new MB();
  part(wmb, GEO.cyl6, 0x6b4a2a, 0, 0, 0, 0, 0, 0, 0.055, 2.5, 0.055);
  part(wmb, GEO.cone4, 0xd8e4ec, 0, 1.42, 0, 0, 0, 0, 0.11, 0.4, 0.11);
  part(wmb, GEO.oct, accent, 0, 1.2, 0, 0, 0, 0, 0.09, 0.1, 0.09);
  part(wmb, GEO.cone4, 0x9aa8b2, 0, -1.32, 0, 0, 0, 0, 0.07, 0.16, 0.07);
  var spear = wmb.build();
  spear.position.set(0.52, 1.16, 0.14);
  spear.rotation.set(0.16, 0, -0.22);
  g.add(spear);
  g.userData.weapon = spear;

  g.scale.set(1.3, 1.3, 1.3);
  var ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 1.0, 22),
    new THREE.MeshBasicMaterial({ color: team === 'b' ? 0x63c8ff : 0xff7f66, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  if (isPlayer) {
    var glow = new THREE.Mesh(new THREE.RingGeometry(1.04, 1.2, 22),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.06; g.add(glow);
  }
  return g;
}

function minionMesh(team, ranged) {
  var g = new THREE.Group();
  var main = team === 'b' ? CFG.colors.bMain : CFG.colors.rMain;
  var dark = team === 'b' ? CFG.colors.bDark : CFG.colors.rDark;
  var light = team === 'b' ? 0x9fe0ff : 0xffc0b0;
  var mb = new MB(), sc = ranged ? 0.88 : 1;
  part(mb, GEO.box, 0x2a2f38, -0.11, 0.16, 0, 0, 0, 0, 0.12, 0.32, 0.14);
  part(mb, GEO.box, 0x2a2f38, 0.11, 0.16, 0, 0, 0, 0, 0.12, 0.32, 0.14);
  part(mb, GEO.box, main, 0, 0.52, 0, 0, 0, 0, 0.44, 0.42, 0.3);
  part(mb, GEO.box, light, 0, 0.56, 0.15, 0, 0, 0, 0.2, 0.18, 0.05);
  part(mb, GEO.box, dark, -0.25, 0.62, 0, 0, 0, 0, 0.14, 0.16, 0.2);
  part(mb, GEO.box, dark, 0.25, 0.62, 0, 0, 0, 0, 0.14, 0.16, 0.2);
  part(mb, GEO.box, dark, 0, 0.82, 0, 0, 0, 0, 0.26, 0.2, 0.26);
  part(mb, GEO.box, light, 0, 0.83, 0.13, 0, 0, 0, 0.18, 0.07, 0.04);
  if (ranged) {
    part(mb, GEO.box, 0x8a6a3a, 0.3, 0.6, 0.1, 0.25, 0, 0.2, 0.05, 0.9, 0.05);
    part(mb, GEO.oct, 0xbfe9ff, 0.3, 1.02, 0.14, 0, 0, 0, 0.07, 0.1, 0.07);
  } else {
    part(mb, GEO.box, 0xcfd8de, 0.3, 0.6, 0.16, 0, 0, 0, 0.05, 0.62, 0.05);
    part(mb, GEO.box, 0xe0a51b, 0.3, 0.32, 0.16, 0, 0, 0, 0.14, 0.05, 0.06);
    part(mb, GEO.box, dark, -0.3, 0.55, 0.06, 0, 0, 0, 0.05, 0.34, 0.24);
  }
  var mesh = mb.build();
  mesh.scale.set(sc, sc, sc);
  g.add(mesh);
  return g;
}

function towerMesh(team) {
  var g = new THREE.Group();
  var main = team === 'b' ? CFG.colors.bMain : CFG.colors.rMain;
  var dark = team === 'b' ? CFG.colors.bDark : CFG.colors.rDark;
  var glow = team === 'b' ? 0x9fdcff : 0xffb9a6;
  var stone = 0xa79f8b, stone2 = 0x6f6a5b, mb = new MB();
  function P(geo, col, x, y, z, rx, ry, rz, sx, sy, sz) { part(mb, geo, col, x, y, z, rx, ry, rz, sx, sy, sz); }

  P(GEO.cyl8, stone2, 0, 0.16, 0, 0, 0, 0, 1.85, 0.32, 1.85);
  P(GEO.cyl8, stone, 0, 0.48, 0, 0, 0, 0, 1.5, 0.38, 1.5);
  P(GEO.cyl8, dark, 0, 0.76, 0, 0, 0, 0, 1.24, 0.2, 1.24);
  // shaft: tapered, with buttresses
  P(GEO.taper, stone, 0, 2.0, 0, 0, 0, 0, 1.0, 2.6, 1.0);
  for (var i = 0; i < 4; i++) {
    var a = i * Math.PI / 2 + Math.PI / 4;
    P(GEO.box, stone2, Math.cos(a) * 0.78, 1.5, Math.sin(a) * 0.78, 0, -a, 0.1, 0.28, 1.6, 0.24);
  }
  P(GEO.cyl8, dark, 0, 3.34, 0, 0, 0, 0, 1.2, 0.18, 1.2);
  P(GEO.cyl8, stone, 0, 3.62, 0, 0, 0, 0, 1.38, 0.42, 1.38);
  // crown merlons
  for (var k = 0; k < 6; k++) {
    var ang = k * Math.PI / 3 + 0.2;
    P(GEO.box, stone2, Math.cos(ang) * 1.16, 3.94, Math.sin(ang) * 1.16, 0, -ang, 0, 0.32, 0.42, 0.26);
  }
  // team bands: warm gold on the player's side, cool stone-grey on the enemy's
  var band = team === 'b' ? CFG.colors.gold : 0x8fa4b0;
  for (var bnd = -1; bnd <= 1; bnd += 2) {
    P(GEO.box, band, bnd * 1.18, 2.7, 0, 0, 0, 0, 0.05, 1.0, 0.42);
    P(GEO.box, glow, bnd * 1.2, 3.06, 0, 0, 0, 0, 0.06, 0.14, 0.46);
  }
  P(GEO.cyl8, band, 0, 3.62, 0, 0, 0, 0, 1.4, 0.1, 1.4);
  P(GEO.cyl8, dark, 0, 4.2, 0, 0, 0, 0, 0.66, 0.24, 0.66);
  var bodyMesh = mb.build(true);
  g.add(bodyMesh);
  g.userData.body = bodyMesh;
  var head = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), mat(glow, { emissive: glow, ei: 0.9 }));
  head.position.y = 4.7; g.add(head);
  var shield = new THREE.Mesh(new THREE.SphereGeometry(1.8, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide }));
  shield.position.y = 2.2; shield.visible = false; g.add(shield);
  g.userData.head = head; g.userData.shield = shield; g.userData.ring = { material: { opacity: 0.35 } };
  g.scale.set(0.95, 0.94, 0.95);
  return g;
}

function monsterMesh(big) {
  var g = new THREE.Group();
  var sc = big ? 2.0 : 1;
  var hide = big ? 0x8a6534 : 0x3f4a35, hide2 = big ? 0x5c4222 : 0x2b3524;
  var eye = big ? 0xffd166 : 0x9fe07a;
  var mb = new MB();
  part(mb, GEO.dodec, hide, 0, 0.85, 0, 0, 0, 0, 1.0, 0.85, 0.95);
  part(mb, GEO.dodec, hide2, 0, 1.45, -0.1, 0.2, 0.4, 0, 0.62, 0.55, 0.6);
  part(mb, GEO.cone, hide2, 0, 1.75, 0.1, -0.15, 0, 0, 0.32, 0.7, 0.32);
  part(mb, GEO.cone4, hide2, -0.5, 1.6, 0, 0, 0, 0.5, 0.16, 0.5, 0.16);
  part(mb, GEO.cone4, hide2, 0.5, 1.6, 0, 0, 0, -0.5, 0.16, 0.5, 0.16);
  for (var i = -1; i <= 1; i += 2) {
    part(mb, GEO.box, hide2, i * 0.28, 0.2, 0.1, 0, 0, 0, 0.26, 0.4, 0.3);
    part(mb, GEO.sph, eye, i * 0.22, 1.5, 0.42, 0, 0, 0, 0.11, 0.09, 0.06);
  }
  var mesh = mb.build();
  mesh.scale.set(sc, sc, sc);
  g.add(mesh);
  var ring = new THREE.Mesh(new THREE.RingGeometry(1.2 * sc, 1.45 * sc, 18),
    new THREE.MeshBasicMaterial({ color: eye, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  return g;
}

function spawnJungle() {
  G.monsters = [];
  CFG.camps.forEach(function (c) {
    var u = addUnit({ team: 'n', kind: 'monster', x: c.x, z: c.z, hp: 950, atk: 26, range: 3.2,
      aspd: 0.6, speed: 0, radius: 1.0, mesh: monsterMesh(false) });
    u.buff = c.buff; u.respawnAt = 0; u.campDef = c; u.big = false;
    u.bar.visible = false;
    G.monsters.push(u);
  });
  var o = CFG.objective;
  var big = addUnit({ team: 'n', kind: 'monster', x: o.x, z: o.z, hp: o.hp, atk: 85, range: 4.5,
    aspd: 0.75, speed: 0, radius: 1.9, mesh: monsterMesh(true) });
  big.buff = 'team'; big.respawnAt = 0; big.big = true;
  big.bar.visible = false;
  G.monsters.push(big);
}

function updateMonster(u, dt) {
  if (!u.alive) {
    if (u.respawnAt && G.time >= u.respawnAt) {
      u.alive = true; u.hp = u.maxHp; u.mesh.visible = true;
      u.respawnAt = 0;
      ringFx(u.pos.x, u.pos.z, 1, 3.5, u.big ? 0xffd166 : 0x9fe07a, 0.6);
    }
    return;
  }
  u.atkCd -= dt;
  if (u.atkCd > 0) return;
  var t = nearestEnemy(u, u.range + 1);
  if (!t || t.kind === 'tower') return;
  u.atkCd = 1 / u.aspd;
  u.mesh.rotation.y = Math.atan2(t.pos.x - u.pos.x, t.pos.z - u.pos.z);
  damage(t, u.atk, u);
  slashFx(u, u.big ? 0xffd166 : 0x9fe07a);
}

// ------------------------------------------------------------------ unit factory
function addUnit(o) {
  var u = {
    team: o.team, kind: o.kind, pos: new V3(o.x || 0, 0, o.z || 0),
    radius: o.radius || 0.55, maxHp: o.hp, hp: o.hp, maxMana: o.mana || 0, mana: o.mana || 0,
    atk: o.atk || 0, range: o.range || 2, aspd: o.aspd || 1, speed: o.speed || 3,
    atkCd: 0, alive: true, mesh: o.mesh, target: null, targetLock: 0,
    level: o.level || 1, xp: 0, xpNext: 100, gold: 0, kills: 0, deaths: 0, assists: 0,
    isPlayer: !!o.isPlayer, bot: !!o.bot, respawnAt: 0, facing: o.team === 'b' ? Math.PI : 0,
    ranged: !!o.ranged, tier: o.tier, invuln: false, slowT: 0, hitT: 0, healT: 0,
    name: o.name || '', aiTimer: 0, retreating: false, goldStep: 0
  };
  if (u.mesh) u.mesh.position.set(u.pos.x, 0, u.pos.z);
  u.bar = makeBar(o.kind === 'hero' ? 1.9 : (o.kind === 'tower' ? 2.6 : 1.1));
  u.barY = o.kind === 'hero' ? 3.25 : (o.kind === 'tower' ? 4.3 : 1.25);
  u.bar.position.set(u.pos.x, u.barY, u.pos.z);
  scene.add(u.bar);
  if (o.isPlayer && !plateSprite.parent) scene.add(plateSprite);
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
  // damage reduction from behind a friendly wall
  for (var wi = 0; wi < G.walls.length; wi++) {
    var wl = G.walls[wi];
    if (wl.team !== t.team || !wl.dr) continue;
    var rx = t.pos.x - wl.x, rz = t.pos.z - wl.z;
    var along = rx * wl.dx + rz * wl.dz;
    if (along > -0.5 && along < 5 && Math.abs(rx * wl.dz - rz * wl.dx) < wl.half) amount *= (1 - wl.dr);
  }
  // Fortress Will: resolve stacks give 1% reduction each
  if (t.isPlayer && t.heroDef) {
    t.resolve = Math.min(10, t.resolve + 1);
    amount *= (1 - 0.01 * t.resolve);
    if (t.resolve >= 10 && G.time >= t.resolveCd) {
      t.resolveCd = G.time + 12;
      t.shield = Math.max(t.shield || 0, t.maxHp * 0.05);
      t.shieldT = Math.max(t.shieldT || 0, 2);
      if (t.mesh) ringFx(t.pos.x, t.pos.z, 1.2, 2.4, 0xffe08a, 0.35);
    }
  }
  amount = Math.max(1, Math.round(amount));
  if (t.shield > 0) {
    var absorbed = Math.min(t.shield, amount);
    t.shield -= absorbed;
    amount -= absorbed;
    if (amount <= 0) { t.hitT = 0.16; if (t.isPlayer) flashHurt(); return; }
  }
  t.hp -= amount;
  if (src && src.isPlayer && t !== src) t.pHitT = G.time;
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
    if (src && src.kind === 'hero') award(src, 150, 150, t.pos);
    onTowerDown(t);
  } else if (t.kind === 'hero') {
    t.deaths++;
    t.mesh.visible = false;
    t.respawnAt = G.time + 6 + t.level * 1.1;
    burst(t.pos.x, 1.2, t.pos.z, t.team === 'b' ? 0x9fd8ff : 0xffb0a0, 18);
    A.die();
    if (t.isPlayer) showBanner('لقد سقطت', '#ff8b7a');
    if (src && src.kind === 'hero') { src.kills++; G.kills[src.team]++; award(src, 180, 130, t.pos);
      if (!src.isPlayer && G.player && G.player.team === src.team && t.pHitT && G.time - t.pHitT < 6) G.player.assists = (G.player.assists || 0) + 1; }
    else { G.kills[t.team === 'b' ? 'r' : 'b']++; }
  } else if (t.kind === 'monster') {
    t.mesh.visible = false;
    burst(t.pos.x, 1.2, t.pos.z, t.big ? 0xffd166 : 0x9fe07a, t.big ? 26 : 12);
    A.heavy();
    t.respawnAt = G.time + (t.big ? CFG.objectiveRespawn : CFG.campRespawn);
    if (t.big) {
      // the big objective swings the match for the team that lands the kill
      var winner = src && src.kind === 'hero' ? src.team : null;
      if (winner) {
        G.heroes.forEach(function (h) { if (h.team === winner) { h.atk += 18; h.maxHp += 180; h.hp += 180; } });
        showBanner(winner === 'b' ? 'وحش النيل معكم! +قوة للفريق' : 'الخصم أخذ وحش النيل', winner === 'b' ? '#ffe08a' : '#ff8b7a');
      }
    } else if (src && src.kind === 'hero') {
      award(src, 70, 90, t.pos);
      if (t.buff === 'atk') { src.atk += 14; if (src.isPlayer) showBanner('قوة المعسكر +١٤ هجوم', '#ffe08a'); }
      else { src.speed += 0.9; if (src.isPlayer) showBanner('سرعة المعسكر', '#9fe0ff'); }
    }
  } else {
    t.mesh.visible = false;
    t.removeAt = G.time + 0.4;
    burst(t.pos.x, 0.6, t.pos.z, t.team === 'b' ? 0x9fd8ff : 0xffb0a0, 8);
    if (src && src.kind === 'hero') award(src, 22, 30, t.pos);
    else if (src && src.kind === 'tower' && src.owner) award(src.owner, 0, 0);
  }
  // small pickup orbs
}

function award(u, gold, xp, at) {
  // before 5:00, farming a lane that is not yours pays less
  if (at && G.time < 300 && u.laneId) {
    var ln = laneAt(at.x, at.z);
    if (ln && ln !== u.laneId) {
      gold = Math.round(gold * 0.5); xp = Math.round(xp * 0.6);
      if (u.isPlayer && !u.warnedLane) { u.warnedLane = 1; showBanner('خارج مسارك: مكسب أقل', '#ffb0a0'); }
    }
  }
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

function addXp(u, n) {
  if (!u || u.kind !== 'hero') return;
  u.xp += n;
  while (u.level < MAX_LEVEL && u.xp >= XP_TABLE[u.level]) {
    u.level++;
    if (u.heroDef) thoranLevelUp(u);
    else {
      u.maxHp += 130; u.hp = Math.min(u.maxHp, u.hp + 130);
      u.maxMana += 40; u.mana = Math.min(u.maxMana, u.mana + 40);
      u.atk += 8;
    }
  }
}

// which lane is this spot in? null for jungle
function laneAt(x, z) {
  var best = null, bd = 8;
  for (var i = 0; i < LANES.length; i++) {
    var d = distToLane(x, z, LANES[i]);
    if (d < bd) { bd = d; best = LANES[i].id; }
  }
  return best;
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
  // per lane: the inner tower is protected until the outer one falls
  ['b', 'r'].forEach(function (team) {
    LANES.forEach(function (lane) {
      var list = G.towers.filter(function (t) { return t.team === team && t.laneId === lane.id && t.tier < 2; });
      if (list.length < 2) return;
      list.sort(function (a, b) { return Math.abs(a.t) - Math.abs(b.t); }); // outer first
      list[1].invuln = list[0].alive;
    });
    // the base tower opens once one whole lane is cleared
    var opened = false;
    LANES.forEach(function (lane) {
      var own = G.towers.filter(function (t) { return t.team === team && t.laneId === lane.id && t.tier < 2; });
      if (own.length === 2 && !own[0].alive && !own[1].alive) opened = true;
    });
    var base = G.towers.filter(function (t) { return t.team === team && t.tier === 2; })[0];
    if (base) base.invuln = !opened;
  });
  G.towers.forEach(function (t) {
    if (!t.mesh) return;
    t.mesh.userData.shield.visible = t.invuln && t.alive;
    t.mesh.userData.head.visible = t.alive;
  });
}

function onTowerDown(t) {
  refreshInvuln();
  if (t.tier === 2) {
    setTimeout(function () { endMatch(t.team !== 'b'); }, 700);
  } else if (t.team === 'b') {
    showBanner('سقط برجك', '#ff8b7a');
  } else {
    showBanner('سقط برج الخصم', '#9fe0ff');
  }
}

function spawnTowers() {
  // two towers per lane per side plus one base tower per side
  LANES.forEach(function (lane) {
    [['b', 0.38, 0], ['b', 0.235, 1], ['r', 0.62, 0], ['r', 0.765, 1]].forEach(function (spec) {
      var team = spec[0], t = spec[1], tier = spec[2];
      var pt = lanePoint(lane, t);
      var m = towerMesh(team);
      m.position.set(pt.x, 0, pt.z);
      var u = addUnit({ team: team, kind: 'tower', x: pt.x, z: pt.z, hp: 2000, atk: 60, range: 9.2, aspd: 0.85, radius: 2.45, mesh: m, name: 'برج' });
      u.tier = tier; u.t = t; u.laneId = lane.id;
    });
  });
  ['b', 'r'].forEach(function (team) {
    var z = team === 'b' ? CFG.baseTowerZ : -CFG.baseTowerZ;
    var bx = team === 'b' ? -6 : 6;
    var m = towerMesh(team);
    m.position.set(bx, 0, z);
    var u = addUnit({ team: team, kind: 'tower', x: bx, z: z, hp: 2600, atk: 70, range: 10, aspd: 0.9, radius: 1.9, mesh: m, name: 'برج القاعدة' });
    u.tier = 2; u.t = 0; u.laneId = 'base';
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
  var alive = G.units.filter(function (u) { return u.alive && u.kind === 'minion'; }).length;
  if (alive > 44) return;
  LANES.forEach(function (lane) {
    ['b', 'r'].forEach(function (team) {
      var start = lanePoint(lane, team === 'b' ? 0 : 1);
      var dir = team === 'b' ? 1 : -1;
      for (var i = 0; i < 3; i++) {
        var ranged = i === 2;
        var off = (i - 1) * 1.2;
        var m = minionMesh(team, ranged);
        var u = addUnit({
          team: team, kind: 'minion', x: start.x + off * dir + rnd(-0.2, 0.2), z: start.z + rnd(-0.6, 0.6),
          hp: ranged ? 175 : 235, atk: ranged ? 24 : 19, range: ranged ? 6.2 : 1.9,
          aspd: ranged ? 0.8 : 1.0, speed: 3.4, radius: 0.42, mesh: m, ranged: ranged
        });
        u.lane = lane;
        u.dir = dir;
        u.wp = team === 'b' ? 1 : lane.pts.length - 2;
        u.laneX = off;
        u.mesh.rotation.y = team === 'b' ? Math.PI : 0;
      }
    });
  });
}

function followLane(u, dt, speed) {
  var pts = u.lane.pts;
  if (u.wp < 0) u.wp = 0;
  if (u.wp >= pts.length) u.wp = pts.length - 1;
  var wp = pts[u.wp];
  var dx = wp[0] - u.pos.x, dz = wp[1] - u.pos.z;
  var d = Math.sqrt(dx * dx + dz * dz);
  if (d < 3.2) {
    u.wp += u.dir;
    if (u.wp < 0 || u.wp >= pts.length) { u.wp = Math.max(0, Math.min(pts.length - 1, u.wp)); }
    return false;
  }
  moveUnit(u, dx / d, dz / d, speed, dt);
  u.mesh.rotation.y = Math.atan2(dx, dz);
  return true;
}

function updateMinion(u, dt) {
  if (!u.alive) return;
  u.atkCd -= dt;
  if (u.slowT > 0) u.slowT -= dt;
  var t = u.target;
  if (t && (!t.alive || dist2(u, t) > 100)) t = u.target = null;
  if (!t) t = u.target = nearestEnemy(u, 8.5);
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
  } else if (u.lane) {
    followLane(u, dt, u.speed * (u.slowT > 0 ? 0.6 : 1));
  }
}

// ------------------------------------------------------------------ movement
function moveUnit(u, dx, dz, speed, dt) {
  var nx = u.pos.x + dx * speed * dt;
  var nz = u.pos.z + dz * speed * dt;
  if (nx > 44) nx = 44; if (nx < -44) nx = -44;
  if (nz > 58) nz = 58; if (nz < -58) nz = -58;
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
  if (u.heroDef) return thoranCast(u, idx);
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

function fountain(u, dt) {
  var bz = u.team === 'b' ? CFG.blueBaseZ : CFG.redBaseZ;
  if (Math.abs(u.pos.z - bz) < 15 && Math.abs(u.pos.x) < 16) {
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.2 * dt);
    u.mana = Math.min(u.maxMana, u.mana + u.maxMana * 0.2 * dt);
  }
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
  if (window.__AUTO) { updateBotHero(u, dt); return; }
  u.cds = u.cds || [0, 0, 0];
  for (var i = 0; i < 3; i++) if (u.cds[i] > 0) u.cds[i] = Math.max(0, u.cds[i] - dt);
  if (u.slowT > 0) u.slowT -= dt;
  if (!u.alive) {
    if (G.time >= u.respawnAt) respawnHero(u);
    return;
  }
  u.hp = Math.min(u.maxHp, u.hp + 5.5 * dt);
  u.mana = Math.min(u.maxMana, u.mana + 8 * dt);
  fountain(u, dt);
  u.atkCd -= dt;

  var mag = Math.sqrt(input.x * input.x + input.y * input.y);
  var slowK = u.slowT > 0 ? (1 - (u.slowAmt || 0.3)) : 1;
  if (mag > 0.12) {
    var nx = input.x / mag, ny = input.y / mag;
    var s = Math.min(1, mag) * u.speed * slowK;
    moveUnit(u, nx, ny, s, dt);
    u.facing = Math.atan2(nx, ny);
    u.moving = true;
  } else {
    u.moving = false;
  }

  var t = heroTarget(u, u.range + 0.9);
  G.playerTarget = t;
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
  u.swingT = 0.2;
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
  if (u.lane) u.wp = u.team === 'b' ? 1 : u.lane.pts.length - 2;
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
  fountain(u, dt);
  u.atkCd -= dt;
  u.aiTimer -= dt;

  var hpR = u.hp / u.maxHp;
  if (hpR < 0.3) u.retreating = true;
  if (hpR > 0.62) u.retreating = false;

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
      moveUnit(u, mx, mz, u.speed * (u.slowT > 0 ? (1 - (u.slowAmt || 0.3)) : 1), dt);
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
    return;
  }

  // no target: push the assigned lane, and hit the tower once it is in reach
  var tw = null, bd = 1e9;
  for (var k = 0; k < G.towers.length; k++) {
    var tt = G.towers[k];
    if (!tt.alive || tt.invuln || tt.team === u.team) continue;
    if (tt.laneId !== u.laneId && tt.tier !== 2) continue;
    var dd = dist2(u, tt);
    if (dd < bd) { bd = dd; tw = tt; }
  }
  if (tw && bd < 160) {
    var dx2 = tw.pos.x - u.pos.x, dz2 = tw.pos.z - u.pos.z;
    var dl = Math.sqrt(dx2 * dx2 + dz2 * dz2) || 1;
    var reach2 = u.range + tw.radius + u.radius;
    if (dl > reach2 * 0.9) moveUnit(u, dx2 / dl, dz2 / dl, u.speed, dt);
    else if (u.atkCd <= 0) basicAttack(u, tw);
    u.facing = Math.atan2(dx2, dz2);
    u.mesh.rotation.y = u.facing;
    return;
  }
  if (u.lane) followLane(u, dt, u.speed);
}

// ------------------------------------------------------------------ projectiles / fx
function wallBlocks(p) {
  for (var i = 0; i < G.walls.length; i++) {
    var w = G.walls[i];
    if (w.team === p.team) continue;
    var rx = p.mesh.position.x - w.x, rz = p.mesh.position.z - w.z;
    var along = rx * w.dx + rz * w.dz;
    var side = Math.abs(rx * w.dz - rz * w.dx);
    if (along > -0.6 && along < 0.9 && side < w.half && p.mesh.position.y < 2.6) {
      w.hp -= p.dmg;
      burst(p.mesh.position.x, p.mesh.position.y, p.mesh.position.z, 0x9fe0ff, 6);
      return true;
    }
  }
  return false;
}

function updateProjectiles(dt) {
  for (var i = G.projectiles.length - 1; i >= 0; i--) {
    var p = G.projectiles[i];
    p.life -= dt;
    if (wallBlocks(p)) { scene.remove(p.mesh); G.projectiles.splice(i, 1); continue; }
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
      f.mesh.material.opacity = (f.hot ? 1 : 0.85) * Math.pow(f.life / f.max, 0.7);
      if (f.slide) {
        f.mesh.position.x += f.slide.x * f.slide.speed * dt;
        f.mesh.position.z += f.slide.z * f.slide.speed * dt;
      }
    } else if (f.follow) {
      f.mesh.position.x = f.follow.pos.x; f.mesh.position.z = f.follow.pos.z;
      f.mesh.material.opacity = 0.75 * (f.life / f.max);
    }
  }
}

// ------------------------------------------------------------------ camera
var camLook = new V3(0, 1.4, 0);
function updateCamera(dt) {
  if (window.__top) {
    camera.position.set(0, window.__top, 0.02);
    camera.lookAt(0, 0, 0);
    return;
  }
  var p = G.player;
  if (!p) return;
  var target = tmpV.set(p.pos.x * 0.86, 10.9, p.pos.z + 7.4);
  if (!p.alive) target.set(p.pos.x * 0.9, 15, p.pos.z + 7);
  camera.position.lerp(target, 1 - Math.exp(-7 * dt));
  sun.position.set(p.pos.x - 22, 34, p.pos.z + 16);
  sun.target.position.set(p.pos.x, 0, p.pos.z);
  sun.target.updateMatrixWorld();
  camLook.lerp(tmpV2.set(p.pos.x, 1.5, p.pos.z - 4.6), 1 - Math.exp(-8 * dt));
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
  e.preventDefault(); attackHeld = true; atkBtn.classList.add('used');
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
    e.preventDefault(); el.classList.add('used');
    if (G.state === 'play' && G.player && G.player.alive) {
      if (!heroAbility(G.player, n - 1)) {
        if (G.player.cds[n - 1] > 0) A.tone(140, 110, 0.06, 'square', 0.06);
        else if (!G.player.skills[n - 1]) showBanner('افتح المهارة أولًا', '#ffb0a0');
      }
    }
  });
  var plus = el.querySelector('.plus');
  if (plus) plus.addEventListener('pointerdown', function (e) {
    e.preventDefault(); e.stopPropagation();
    if (G.state === 'play' && G.player) upgradeSkill(G.player, n - 1);
  });
});

window.addEventListener('resize', function () {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});
window.addEventListener('contextmenu', function (e) { e.preventDefault(); });


// ------------------------------------------------------------------ THORAN (tank)
// Baseline: THORAN's own max health is the yardstick for his numbers.
//   L1 max HP 1400. Guardian Strike 180 = 12.9% of his bar.
//   Wall 500 = 36% of his bar. Ult shield 600 = 43% of his bar.
var THORAN = {
  id: 'thoran', name: 'ثوران', role: 'درع',
  hp: 1400, mana: 340, atk: 58, range: 2.95, aspd: 1.0, speed: 4.5, radius: 0.72,
  hpPerLevel: 150, manaPerLevel: 38, atkPerLevel: 7,
  skills: [
    { name: 'ضربة الحارس', max: 6, cd: [6, 6, 5.5, 5.5, 5, 5], mana: [30, 32, 34, 36, 38, 40], reqLevel: 1 },
    { name: 'جدار العزيمة', max: 5, cd: [10, 9.5, 9, 8.5, 8], mana: [40, 44, 48, 52, 56], reqLevel: 1 },
    { name: 'حصن الأبطال', max: 4, cd: [40, 38, 36, 34], mana: [80, 90, 100, 110], reqLevel: 4 }
  ]
};
// Guardian Strike per skill level
var GS = [
  { dmg: 180, slow: 0.30, wave2: 0 },
  { dmg: 200, slow: 0.30, wave2: 0 },
  { dmg: 220, slow: 0.35, wave2: 0 },
  { dmg: 245, slow: 0.35, wave2: 1 },
  { dmg: 270, slow: 0.30, wave2: 1 },
  { dmg: 300, slow: 0.40, wave2: 1, range: 1.15 }
];
// Wall of Resolve per skill level
var WR = [
  { hp: 500, dur: 3.0, width: 1.0, dr: 0, label: '' },
  { hp: 600, dur: 3.0, width: 1.0, dr: 0, label: '' },
  { hp: 700, dur: 3.0, width: 1.1, dr: 0, label: '' },
  { hp: 800, dur: 3.0, width: 1.1, dr: 0.08, label: '' },
  { hp: 950, dur: 3.5, width: 1.1, dr: 0.12, label: '' }
];
// Fortress of Heroes per skill level
var FH = [
  { self: 600, ally: 300, dmg: 250, dur: 3.0, slow: 0.30 },
  { self: 700, ally: 350, dmg: 280, dur: 3.0, slow: 0.30 },
  { self: 800, ally: 400, dmg: 320, dur: 4.5, slow: 0.30 },
  { self: 950, ally: 475, dmg: 360, dur: 5.0, slow: 0.40 }
];

// levels 1..15; 15 skill points, one per level
var XP_TABLE = [0, 100, 250, 440, 670, 930, 1220, 1540, 1900, 2280, 2700, 3150, 3630, 4140, 4680];
var MAX_LEVEL = 15, MAX_POINTS = 15;  // one point per hero level

function thoranInit(u) {
  u.heroDef = THORAN;
  u.maxHp = THORAN.hp; u.hp = THORAN.hp;
  u.maxMana = THORAN.mana; u.mana = THORAN.mana;
  u.atk = THORAN.atk; u.range = THORAN.range; u.aspd = THORAN.aspd; u.speed = THORAN.speed; u.radius = THORAN.radius;
  u.skills = [0, 0, 0];
  u.points = 1; u.pointsSpent = 0;
  u.resolve = 0; u.resolveCd = 0;
  u.shield = 0; u.shieldT = 0;
  u.cdMax = [6, 10, 40];
  u.cds = [0, 0, 0];
}

function thoranLevelUp(u) {
  u.maxHp += THORAN.hpPerLevel; u.hp = Math.min(u.maxHp, u.hp + THORAN.hpPerLevel);
  u.maxMana += THORAN.manaPerLevel; u.mana = Math.min(u.maxMana, u.mana + THORAN.manaPerLevel);
  u.atk += THORAN.atkPerLevel;
  if (u.level <= MAX_POINTS) u.points++;
  if (u.isPlayer) { showBanner('المستوى ' + u.level, '#9fe0ff'); A.cast(); }
}

function canUpgrade(u, idx) {
  if (!u.heroDef) return false;
  var def = THORAN.skills[idx];
  if (u.points <= 0) return false;
  if (u.level < def.reqLevel) return false;
  return u.skills[idx] < def.max;
}
function upgradeSkill(u, idx) {
  if (!canUpgrade(u, idx)) return false;
  u.skills[idx]++;
  u.points--;
  var def = THORAN.skills[idx];
  u.cdMax[idx] = def.cd[u.skills[idx] - 1];
  if (u.isPlayer) {
    showBanner(def.name + ' ' + u.skills[idx], '#ffe08a');
    A.cast();
  }
  return true;
}

// ---------------- THORAN abilities
function thoranCast(u, idx) {
  if (!u.alive) return false;
  var lvl = u.skills[idx];
  if (!lvl) return false;                      // locked until a point is spent
  if (u.cds[idx] > 0) return false;
  var def = THORAN.skills[idx];
  var cost = def.mana[lvl - 1];
  if (u.mana < cost) return false;
  u.mana -= cost;
  u.cds[idx] = def.cd[lvl - 1];
  u.cdMax[idx] = def.cd[lvl - 1];

  if (idx === 0) {
    var g = GS[lvl - 1];
    var rng = 7.5 * (g.range || 1);
    var dirx = Math.sin(u.facing), dirz = Math.cos(u.facing);
    slamWave(u, dirx, dirz, rng, g.dmg, g.slow, 0);
    if (g.wave2) setTimeout(function () {
      if (u.alive && G.state === 'play') slamWave(u, dirx, dirz, rng * 1.05, Math.round(g.dmg * 0.6), g.slow * 0.8, 0.18);
    }, 260);
    A.heavy();
  } else if (idx === 1) {
    var w = WR[lvl - 1];
    makeWall(u, w);
    A.cast();
  } else {
    var f = FH[lvl - 1];
    makeZone(u, f);
    A.storm();
  }
  return true;
}

function slamWave(u, dx, dz, range, dmg, slow, delay) {
  var sx = u.pos.x + dx * 1.2, sz = u.pos.z + dz * 1.2;
  // visual: a widening arc of sand and force
  var m = new THREE.Mesh(new THREE.RingGeometry(0.55, 2.1, 20, 1, -1.05, 2.1),
    new THREE.MeshBasicMaterial({ color: 0xfff4cf, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = -u.facing + Math.PI / 2;
  m.position.set(sx, 1.0, sz);
  scene.add(m);
  G.fx.push({ mesh: m, life: 0.5, max: 0.5, grow: 3.6, flat: true, slide: { x: dx, z: dz, speed: 16 }, hot: true });
  var core = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.55, 16, 1, -1.05, 2.1),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false }));
  core.rotation.x = -Math.PI / 2; core.rotation.z = m.rotation.z;
  core.position.set(sx, 1.05, sz);
  scene.add(core);
  G.fx.push({ mesh: core, life: 0.32, max: 0.32, grow: 3.2, flat: true, slide: { x: dx, z: dz, speed: 16 } });
  for (var bi = 0; bi < 10; bi++) {
    var bx = sx + dx * (2 + Math.random() * range * 0.8) + rnd(-1.4, 1.4);
    var bz = sz + dz * (2 + Math.random() * range * 0.8) + rnd(-1.4, 1.4);
    burst(bx, 0.35, bz, 0xffe6a8, 2);
  }

  for (var i = 0; i < G.units.length; i++) {
    var o = G.units[i];
    if (!o.alive || !isEnemy(u, o) || o.kind === 'tower') continue;
    var ox = o.pos.x - u.pos.x, oz = o.pos.z - u.pos.z;
    var along = ox * dx + oz * dz;
    if (along < -0.5 || along > range) continue;
    var side = Math.abs(ox * dz - oz * dx);
    if (side > 2.6) continue;
    damage(o, dmg, u);
    o.slowT = Math.max(o.slowT || 0, 1.5);
    o.slowAmt = slow;
    // small knockback
    var kb = 1.1;
    o.pos.x += dx * kb; o.pos.z += dz * kb;
    o.mesh.position.set(o.pos.x, 0, o.pos.z);
  }
}

function makeWall(u, w) {
  var dirx = Math.sin(u.facing), dirz = Math.cos(u.facing);
  var cx = u.pos.x + dirx * 2.6, cz = u.pos.z + dirz * 2.6;
  var width = 6 * w.width;
  var grp = new THREE.Group();
  var panel = new THREE.Mesh(new THREE.BoxGeometry(width, 2.5, 0.3),
    new THREE.MeshLambertMaterial({ color: u.team === 'b' ? 0x2f8fd6 : 0xd8442c, transparent: true, opacity: 0.45 }));
  panel.position.y = 1.25;
  grp.add(panel);
  var edge = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, 0.42),
    new THREE.MeshBasicMaterial({ color: u.team === 'b' ? 0x9fe0ff : 0xffb0a0, transparent: true, opacity: 0.95 }));
  edge.position.y = 2.5;
  grp.add(edge);
  var base = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, 0.6),
    new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.8 }));
  base.position.y = 0.08;
  grp.add(base);
  grp.position.set(cx, 0, cz);
  grp.rotation.y = u.facing;
  scene.add(grp);
  var bar = makeBar(width * 0.8);
  bar.position.set(cx, 3.0, cz);
  bar.visible = true;
  scene.add(bar);
  G.walls.push({
    team: u.team, x: cx, z: cz, dx: dirx, dz: dirz, width: width, half: width / 2,
    hp: w.hp, maxHp: w.hp, until: G.time + w.dur, dr: w.dr, grp: grp, bar: bar, owner: u
  });
}

function makeZone(u, f) {
  var grp = new THREE.Group();
  var ring = new THREE.Mesh(new THREE.RingGeometry(5.3, 6.0, 28),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.09;
  grp.add(ring);
  var band = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 6.0, 0.55, 28, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  band.position.y = 0.28;
  grp.add(band);
  var dome = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 6.0, 3.2, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x9fe0ff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  dome.position.y = 1.6;
  grp.add(dome);
  grp.position.set(u.pos.x, 0, u.pos.z);
  scene.add(grp);
  G.zones.push({ team: u.team, x: u.pos.x, z: u.pos.z, r: 6, until: G.time + f.dur, dmg: f.dmg, slow: f.slow, grp: grp, owner: u });
  // shield the hero and nearby allies right away
  G.heroes.forEach(function (h) {
    if (!h.alive || h.team !== u.team) return;
    var dx = h.pos.x - u.pos.x, dz = h.pos.z - u.pos.z;
    if (dx * dx + dz * dz > 64) return;
    var amt = h === u ? f.self : f.ally;
    h.shield = Math.max(h.shield || 0, amt);
    h.shieldT = Math.max(h.shieldT || 0, f.dur);
  });
}

function updateWalls(dt) {
  for (var i = G.walls.length - 1; i >= 0; i--) {
    var w = G.walls[i];
    var dead = G.time > w.until || w.hp <= 0;
    if (dead) {
      if (w.grp.parent) scene.remove(w.grp);
      if (w.bar.parent) scene.remove(w.bar);
      ringFx(w.x, w.z, 0.6, 3.2, 0x9fe0ff, 0.4);
      G.walls.splice(i, 1);
      continue;
    }
    var r = Math.max(0, w.hp / w.maxHp);
    var bw = w.bar.userData.w;
    w.bar.userData.fill.scale.x = Math.max(0.001, r);
    w.bar.userData.fill.position.x = -(bw * (1 - r)) / 2;
    w.bar.quaternion.copy(camera.quaternion);
    // fade out as it runs out of time
    var left = w.until - G.time;
    w.grp.children[0].material.opacity = 0.45 * Math.min(1, left / 0.6);
  }
}

function updateZones(dt) {
  for (var i = G.zones.length - 1; i >= 0; i--) {
    var z = G.zones[i];
    if (G.time < z.until) {
      z.grp.children[0].rotation.y += dt * 0.6;
      continue;
    }
    // zone ends: burst and slow
    for (var j = 0; j < G.units.length; j++) {
      var o = G.units[j];
      if (!o.alive || !isEnemy(z.owner, o) || o.kind === 'tower') continue;
      var dx = o.pos.x - z.x, dz = o.pos.z - z.z;
      if (dx * dx + dz * dz < z.r * z.r) { damage(o, z.dmg, z.owner); o.slowT = Math.max(o.slowT || 0, 2); o.slowAmt = z.slow; }
    }
    ringFx(z.x, z.z, 2, 7, 0xffd27a, 0.5);
    burst(z.x, 1.2, z.z, 0xffd27a, 22);
    A.towerDown();
    if (z.grp.parent) scene.remove(z.grp);
    G.zones.splice(i, 1);
  }
}

// ------------------------------------------------------------------ HUD
var H = {
  kB: document.getElementById('kB'), kR: document.getElementById('kR'),
  clock: document.getElementById('clock'), kK: document.getElementById('kK'),
  kD: document.getElementById('kD'), kA: document.getElementById('kA'),
  goldV: document.getElementById('goldV'), banner: document.getElementById('banner'),
  map: document.getElementById('map'), dbg: document.getElementById('dbg')
};
var mapCtx = H.map.getContext('2d');
var mapWrap = document.getElementById('mapWrap');
if (mapWrap) {
  mapWrap.addEventListener('pointerdown', function (e) {
    e.preventDefault(); e.stopPropagation();
    mapWrap.classList.toggle('big');
  });
}
var sysHelp = document.getElementById('sysHelp');
if (sysHelp) {
  sysHelp.addEventListener('pointerdown', function (e) {
    e.preventDefault(); e.stopPropagation();
    var h = document.getElementById('hint');
    if (h) { h.style.opacity = '1'; setTimeout(function () { h.style.opacity = '.35'; }, 3200); }
  });
}
var sysSound = document.getElementById('sysSound');
if (sysSound) {
  sysSound.addEventListener('pointerdown', function (e) {
    e.preventDefault(); e.stopPropagation();
    if (typeof A !== 'undefined') { A.muted = !A.muted; sysSound.textContent = A.muted ? '🔇' : '🔊'; }
  });
}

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

var pipsEl = document.getElementById('pips');
var pipEls = [];
if (pipsEl) { for (var pi = 0; pi < 10; pi++) { var d = document.createElement('i'); pipsEl.appendChild(d); pipEls.push(d); } }

var hudTick = 0;
function updateHud(dt) {
  var p = G.player; if (!p) return;
  drawPlate(p);
  hudTick -= dt;
  if (hudTick <= 0) {
    hudTick = 0.12;
    H.goldV.textContent = p.gold;
    H.kK.textContent = p.kills; H.kD.textContent = p.deaths; H.kA.textContent = p.assists || 0;
    H.kB.textContent = G.kills.b; H.kR.textContent = G.kills.r;
    var s = Math.floor(G.time);
    H.clock.textContent = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
    for (var i = 0; i < 3; i++) {
      var el = document.getElementById('s' + (i + 1));
      var cd = p.cds ? p.cds[i] : 0;
      var sk = p.skills ? p.skills[i] : 1;
      var def = THORAN.skills[i];
      var maxCd = p.cdMax ? p.cdMax[i] : def.cd[0];
      var cost = def.mana[Math.max(0, sk - 1)];
      var cdEl = el.querySelector('.cd'), cdT = el.querySelector('.cdT');
      if (cd > 0) {
        el.classList.add('cooling');
        cdEl.style.height = Math.min(100, (cd / maxCd) * 100) + '%';
        cdT.textContent = cd > 1 ? Math.ceil(cd) : cd.toFixed(1);
      } else {
        el.classList.remove('cooling');
        cdEl.style.height = '0%';
      }
      var lvEl = el.querySelector('.lv');
      if (lvEl) lvEl.textContent = sk > 0 ? sk : (p.level < def.reqLevel ? def.reqLevel + '+' : '');
      el.classList.toggle('req', sk === 0 && p.level < def.reqLevel);
      el.classList.toggle('locked', sk === 0);
      var plus = el.querySelector('.plus');
      if (plus) plus.style.display = canUpgrade(p, i) ? 'grid' : 'none';
      if (p.mana < cost) el.classList.add('nomana'); else el.classList.remove('nomana');
      if (cd <= 0 && p.mana >= cost && sk > 0) el.classList.add('ready'); else el.classList.remove('ready');
    }
    var ptsEl = document.getElementById('pts');
    if (ptsEl) {
      if (p.points > 0) { ptsEl.style.display = 'block'; ptsEl.textContent = 'نقاط المهارة: ' + p.points; }
      else ptsEl.style.display = 'none';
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
  mapTick -= dt; if (mapTick > 0) return; mapTick = 0.12;
  var w = 168, h = 132, c = mapCtx;
  c.clearRect(0, 0, w, h);
  function mx(x) { return 84 + (x / 46) * 74; }
  function my(z) { return 66 - (z / 62) * 56; }
  if (paintedTex.image) {
    // the painted map itself, dimmed so the dots stay readable
    c.drawImage(paintedTex.image, mx(-46.5), my(62), (93 / 46) * 74, (124 / 62) * 56);
    c.fillStyle = 'rgba(6,14,20,.34)'; c.fillRect(0, 0, w, h);
  } else {
    c.fillStyle = 'rgba(8,12,18,.55)'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(206,184,124,.8)'; c.lineWidth = 5; c.lineCap = 'round';
    LANES.forEach(function (lane) {
      c.beginPath();
      lane.pts.forEach(function (pt, i) { if (i === 0) c.moveTo(mx(pt[0]), my(pt[1])); else c.lineTo(mx(pt[0]), my(pt[1])); });
      c.stroke();
    });
  }
  for (var i = 0; i < G.towers.length; i++) {
    var t = G.towers[i];
    if (!t.alive) continue;
    c.fillStyle = t.team === 'b' ? (t.invuln ? 'rgba(99,200,255,.35)' : '#63c8ff') : (t.invuln ? 'rgba(255,127,102,.35)' : '#ff7f66');
    var s2 = t.tier === 2 ? 4 : 3;
    c.fillRect(mx(t.pos.x) - s2 / 2, my(t.pos.z) - s2 / 2, s2, s2);
  }
  if (G.player && G.player.alive) {
    c.fillStyle = '#ffe08a';
    c.beginPath(); c.arc(mx(G.player.pos.x), my(G.player.pos.z), 3, 0, 6.29); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 1; c.stroke();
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
  G.walls.forEach(function (w) { if (w.grp.parent) scene.remove(w.grp); if (w.bar.parent) scene.remove(w.bar); });
  G.zones.forEach(function (z) { if (z.grp.parent) scene.remove(z.grp); });
  G.projectiles.forEach(function (p) { if (p.mesh.parent) scene.remove(p.mesh); });
  G.units = []; G.heroes = []; G.towers = []; G.fx = []; G.projectiles = []; G.monsters = []; G.walls = []; G.zones = [];
  G.kills = { b: 0, r: 0 }; G.time = 0; G.wave = 0; G.nextWave = CFG.waveStart; G.over = false;
  G.player = null;
  input.x = 0; input.y = 0; attackHeld = false;
  deadEl.style.display = 'none';
}

function spawnHeroes() {
  var p = addUnit({
    team: 'b', kind: 'hero', x: 0, z: 58, hp: THORAN.hp, mana: THORAN.mana, atk: THORAN.atk, range: THORAN.range,
    aspd: THORAN.aspd, speed: THORAN.speed, radius: THORAN.radius, mesh: heroMesh('b', true), isPlayer: true
  });
  p.cds = [0, 0, 0]; p.gold = 0; p.xp = 0; p.level = 1;
  thoranInit(p);
  p.laneId = 'mid';
  if (window.__AUTO) { p.lane = LANES[0]; p.laneId = 'mid'; p.dir = 1; p.wp = 1; }
  G.player = p;
  var setup = [
    ['b', 'mid', 2.2, 54], ['b', 'top', -3.2, 55],
    ['r', 'mid', -2.2, -54], ['r', 'top', 3.2, -55], ['r', 'bot', -3.2, -55]
  ];
  setup.forEach(function (cfg) {
    var lane = LANES.filter(function (l) { return l.id === cfg[1]; })[0];
    var u = addUnit({
      team: cfg[0], kind: 'hero', x: cfg[2], z: cfg[3], hp: 1180, mana: 300, atk: 56,
      range: 2.7, aspd: 1.05, speed: 4.6, radius: 0.62, mesh: heroMesh(cfg[0], false), bot: true
    });
    u.cds = [0, 0, 0];
    u.lane = lane; u.laneId = cfg[1];
    u.dir = cfg[0] === 'b' ? 1 : -1;
    u.wp = cfg[0] === 'b' ? 1 : lane.pts.length - 2;
  });
  G.heroes.forEach(function (u) {
    u.bar.visible = true;
    u.facing = u.team === 'b' ? Math.PI : 0;
    u.mesh.rotation.y = u.facing;
  });
}

function startMatch() {
  A.init();
  if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume();
  clearMatch();
  spawnTowers();
  spawnJungle();
  spawnHeroes();
  G.state = 'play';
  document.getElementById('start').classList.add('hide');
  document.getElementById('end').classList.add('hide');
  document.getElementById('load').classList.add('hide');
  camera.position.set(0, 10.9, 65.4);
  camLook.set(0, 1.3, 54.6);
  G.nextWave = CFG.waveStart;
  G.lastT = performance.now();
  showBanner('اختر مهارتك الأولى', '#ffe08a');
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
    else if (u.kind === 'monster') updateMonster(u, dt);
    else if (u.kind === 'hero') {
      if (u.hitT > 0) u.hitT -= dt;
      if (u.isPlayer) updatePlayerHero(u, dt); else updateBotHero(u, dt);
    }
    if (u.bar) {
      if (window.__clean) { u.bar.visible = false; }
      var hurt = u.hp / u.maxHp < (u.kind === 'tower' ? 0.999 : 0.45);
      var showBar = u.alive && !u.isPlayer && (u === G.playerTarget || hurt);
      u.bar.visible = showBar;
      if (showBar) setBar(u);
    }
    if (u.mesh) {
      if (u.kind === 'tower' && u.mesh.userData.body && G.player) {
        var near = dist2(u, G.player) < 81;
        var want = near ? 0.72 : 1;
        var tm = u.mesh.userData.body.material;
        if (Math.abs(tm.opacity - want) > 0.02) tm.opacity += (want - tm.opacity) * Math.min(1, dt * 8);
      }
      var bob = 0;
      if (u.kind === 'hero' && u.alive) bob = Math.abs(Math.sin(G.time * 7 + u.pos.x)) * 0.05;
      u.mesh.position.y = bob + (u.hitT > 0 ? Math.sin(u.hitT * 40) * 0.06 : 0);
      if (u.kind === 'hero') {
        if (u.shield > 0 && !u.shieldMesh) {
          u.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 10),
            new THREE.MeshBasicMaterial({ color: 0x9fe0ff, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
          u.shieldMesh.position.y = 1.1;
          u.mesh.add(u.shieldMesh);
        }
        if (u.shieldMesh) {
          u.shieldMesh.visible = u.shield > 0 && u.alive;
          if (u.shieldMesh.visible) {
            var k = 0.85 + Math.min(0.5, u.shield / Math.max(1, u.maxHp)) * 0.6;
            u.shieldMesh.scale.set(k, k, k);
          }
        }
      }
      var wp = u.mesh.userData.weapon;
      if (wp) {
        if (u.swingT > 0) {
          u.swingT -= dt;
          var kk = Math.max(0, u.swingT / 0.2);
          var sw = Math.sin(kk * Math.PI);
          wp.rotation.z = -0.25 - sw * 1.5;
          wp.rotation.x = -0.15 - sw * 0.7;
        } else {
          wp.rotation.z += (-0.25 - wp.rotation.z) * Math.min(1, dt * 12);
          wp.rotation.x += (-0.15 - wp.rotation.x) * Math.min(1, dt * 12);
        }
      }
    }
  }
  for (var q = G.units.length - 1; q >= 0; q--) {
    var dq = G.units[q];
    if (dq.removeAt && G.time > dq.removeAt) {
      if (dq.bar && dq.bar.parent) scene.remove(dq.bar);
      if (dq.mesh && dq.mesh.parent) scene.remove(dq.mesh);
      G.units.splice(q, 1);
    }
  }
  updateWalls(dt);
  updateZones(dt);
  for (var hh = 0; hh < G.heroes.length; hh++) {
    var hv = G.heroes[hh];
    if (hv.shieldT > 0) { hv.shieldT -= dt; if (hv.shieldT <= 0) hv.shield = 0; }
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
  updateProps(dt);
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
spawnJungle();
spawnHeroes();
G.state = 'idle';
document.getElementById('load').classList.add('hide');
if (window.location.search.indexOf('debug') >= 0) {
  H.dbg.style.display = 'block'; window.__G = G; window.__renderer = renderer; window.__scene = scene; window.__camera = camera;
  window.__ff = function (sec) { var n = Math.round(sec / 0.033); for (var i = 0; i < n; i++) step(0.033); return G.time; };
  window.__snap = function () { for (var i = 0; i < 60; i++) updateCamera(0.06); };
  window.__input = input;
  window.__up = function (i) { return upgradeSkill(G.player, i); };
  window.__xp = function (n) { addXp(G.player, n); return G.player.level; };
  window.__cast = function (i) { return heroAbility(G.player, i); };
}

})();
