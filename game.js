/* 刚醒来的丛林小路
 * Classic script. The page provides window.THREE and
 * window.GAME = { title, rules, slots, assets }.
 * Characters are built in code. Slot files are original reference plates.
 *
 * window.__gameState() -> phase, stage, score, encounters, hero, next, fps
 * window.__autoplay(state) drives wake -> stand -> walk -> log
 * window.__renderSlots(size) draws code-built character close-ups
 */
(function () {
  'use strict';

  var GAME = window.GAME || {};
  var canvas = document.getElementById('game');
  var parentWindow = window.parent && window.parent !== window ? window.parent : null;

  function post(message) {
    if (!parentWindow) return;
    message.source = 'dsh-game-studio';
    try { parentWindow.postMessage(message, '*'); } catch (err) { /* host gone */ }
  }
  function reportError(text) { post({ type: 'error', message: String(text).slice(0, 300) }); }
  window.addEventListener('error', function (event) { reportError(event.message || event.error || 'error'); });
  window.addEventListener('unhandledrejection', function (event) {
    var reason = event.reason;
    reportError((reason && reason.message) || reason || 'unhandled rejection');
  });

  var DEFAULTS = {
    look: 'smooth-stylized',
    walkSpeed: 2.35,
    runSpeed: 4.85,
    eyeHeight: 1.64,
    lieHeight: 0.46,
    liePitch: 1.12,
    fov: 60,
    rise: 1.65,
    pathLength: 28,
    logZ: 22.6,
    logReach: 2.25,
    offPath: 5.5,
    encounterRadius: 3.25,
    seed: 11,
    intro: { approachLine: 1.55, monkey: 2.4, close: 4.15, startle: 6.05, leap: 6.4, prompt: 7.2 },
    palette: {
      skyTop: '#3aa0e6', skyMid: '#7ecbf2', skyHorizon: '#e7f6ff', fog: '#d4eef8',
      leaf: '#2f8a34', leafDeep: '#1d6428', trunkPale: '#f3eee4', trunkBrown: '#8a5a32',
      path: '#e4c99a', pathEdge: '#c9a97a', ground: '#6d9846', sun: '#fff1d2', accent: '#e09a2a'
    },
    lines: {
      heavy: '……头好沉。光太亮了。',
      coming: '有什么过来了。',
      monkey: '猴子……？',
      fled: '吓跑了。',
      where: '这里是哪儿？一个人都没有。',
      softLegs: '腿还发软。先沿着这条路走看看。',
      thick: '林子太密了，还是沿路走。',
      log: '倒木挡住了去路。'
    },
    encounters: []
  };

  function merge(fallback, value) {
    if (Array.isArray(fallback)) return Array.isArray(value) ? value : fallback.slice();
    if (typeof fallback === 'number') return typeof value === 'number' && isFinite(value) ? value : fallback;
    if (typeof fallback === 'string') return typeof value === 'string' && value ? value : fallback;
    if (typeof fallback === 'boolean') return typeof value === 'boolean' ? value : fallback;
    var out = {};
    var src = value && typeof value === 'object' ? value : {};
    for (var key in fallback) out[key] = merge(fallback[key], src[key]);
    return out;
  }

  var R = merge(DEFAULTS, GAME.rules || {});
  if (!R.encounters.length) {
    R.encounters = [
      { id: 'bird', kind: 'bird', z: 6.6, x: -1.85, y: 2.55, yaw: 1.15, radius: 3.9, line: '从没见过喙这么长的鸟。' },
      { id: 'hopper', kind: 'hopper', z: 9.5, x: 1.45, y: 0, yaw: 2.7, radius: 3.15, line: '这虫子也太大了。' },
      { id: 'rodent', kind: 'rodent', z: 12.6, x: -0.95, y: 0, yaw: 2.4, radius: 3.2, line: '沙地上还卧着一只斑纹的大家伙。' },
      { id: 'tortoise', kind: 'tortoise', z: 15.5, x: 0.35, y: 0, yaw: 2.2, radius: 3.05, line: '路中间趴着一只大龟。' },
      { id: 'striped', kind: 'striped', z: 17.9, x: 1.7, y: 3.15, yaw: -1.35, radius: 3.85, line: '那条纹，不太像普通的松鼠。' },
      { id: 'monkey-tree', kind: 'monkey', z: 20.1, x: -2.15, y: 2.7, yaw: 2.05, radius: 4.05, line: '它还蹲在树上，看着这边。' }
    ];
  }

  function fail(message) {
    var note = document.createElement('div');
    note.textContent = message;
    note.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;color:#173024;font:16px sans-serif;text-align:center;background:#d7f1ff';
    document.body.appendChild(note);
    reportError(message);
    window.__gameState = function () { return { phase: 'error', stage: 'error', score: 0, renderer: 'none' }; };
    window.__autoplay = function () {};
    window.__renderSlots = function () { return {}; };
  }

  var THREE = window.THREE;
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'game';
    document.body.appendChild(canvas);
  }
  var renderer;
  try {
    if (!THREE) throw new Error('缺少 three.js');
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (error) {
    fail('画面创建失败。请使用支持 WebGL 的现代浏览器。');
    return;
  }
  renderer.setPixelRatio(Math.min(1.6, window.devicePixelRatio || 1));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(R.palette.fog, 1);

  var scene = new THREE.Scene();
  scene.fog = new THREE.Fog(R.palette.fog, 20, 56);
  var camera = new THREE.PerspectiveCamera(R.fov, 1, 0.06, 320);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function round2(v) { return Math.round(v * 100) / 100; }
  function dampAngle(a, b, k) {
    var d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    return a + d * k;
  }
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var rng = mulberry32(Math.round(R.seed) * 2654435761);
  function hash2(x, z) {
    var n = Math.sin(x * 127.1 + z * 311.7 + R.seed * 17.2) * 43758.5453;
    return n - Math.floor(n);
  }
  function pathX(z) {
    return Math.sin(z * 0.15) * 1.1 + Math.sin(z * 0.05) * 0.45;
  }
  function texOf(canvas2d) {
    var tex = new THREE.CanvasTexture(canvas2d);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }
  function paintBanana() {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 280;
    var g = c.getContext('2d');
    g.translate(256, 140);
    var grd = g.createLinearGradient(-240, 0, 230, 0);
    grd.addColorStop(0, '#1c6428');
    grd.addColorStop(0.42, '#3d9a3e');
    grd.addColorStop(1, '#226b2e');
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(-240, 0);
    g.bezierCurveTo(-90, -128, 70, -96, 236, -4);
    g.bezierCurveTo(90, 88, -70, 128, -240, 0);
    g.fill();
    g.strokeStyle = 'rgba(210, 228, 110, 0.9)';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(-220, 0); g.quadraticCurveTo(20, -6, 214, -2); g.stroke();
    g.strokeStyle = 'rgba(18, 70, 28, 0.38)';
    g.lineWidth = 1.6;
    for (var i = -6; i <= 6; i++) {
      if (!i) continue;
      g.beginPath();
      g.moveTo(i * 22, 0);
      g.lineTo(i * 30 + (i > 0 ? 16 : -16), i < 0 ? -46 : 46);
      g.stroke();
    }
    return texOf(c);
  }
  function paintPalm() {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 168;
    var g = c.getContext('2d');
    g.translate(250, 84);
    g.strokeStyle = '#1d5c28';
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(-220, 4); g.quadraticCurveTo(0, -8, 210, 0); g.stroke();
    for (var i = -8; i <= 8; i++) {
      if (!i) continue;
      var len = 78 - Math.abs(i) * 3.2;
      g.save();
      g.translate(i * 24, 0);
      g.rotate(i < 0 ? -0.72 : 0.72);
      g.fillStyle = i % 2 ? '#2c8632' : '#43a246';
      g.beginPath();
      g.ellipse(len * 0.42, 0, len * 0.5, 8, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    return texOf(c);
  }
  function paintGlow() {
    var c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    var g = c.getContext('2d');
    var grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.45, 'rgba(255,255,255,0.28)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    return texOf(c);
  }
  function paintBlob() {
    var c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    var g = c.getContext('2d');
    var grd = g.createRadialGradient(32, 32, 4, 32, 32, 31);
    grd.addColorStop(0, 'rgba(50,36,24,0.42)');
    grd.addColorStop(1, 'rgba(50,36,24,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    return texOf(c);
  }
  function paintRay() {
    var c = document.createElement('canvas');
    c.width = 64; c.height = 256;
    var g = c.getContext('2d');
    var v = g.createLinearGradient(0, 0, 0, 256);
    v.addColorStop(0, 'rgba(255,255,255,0)');
    v.addColorStop(0.18, 'rgba(232,246,255,0.95)');
    v.addColorStop(0.7, 'rgba(255,255,255,0.28)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 64, 256);
    g.globalCompositeOperation = 'destination-in';
    var h = g.createLinearGradient(0, 0, 64, 0);
    h.addColorStop(0, 'rgba(0,0,0,0)');
    h.addColorStop(0.5, 'rgba(0,0,0,1)');
    h.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = h;
    g.fillRect(0, 0, 64, 256);
    return texOf(c);
  }
  function bentPlane(w, h, bend, seg) {
    var geo = new THREE.PlaneGeometry(w, h, seg, 2);
    var p = geo.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i);
      p.setZ(i, -bend * (x * x) / (w * w));
    }
    geo.computeVertexNormals();
    return geo;
  }

  var bananaTex = paintBanana();
  var palmTex = paintPalm();
  var glowTex = paintGlow();
  var blobTex = paintBlob();
  var rayTex = paintRay();
  var bananaGeo = bentPlane(2.7, 1.35, 0.62, 8);
  var palmGeo = bentPlane(2.55, 0.72, 0.9, 7);

  var leafMat = new THREE.MeshLambertMaterial({ map: bananaTex, color: '#ffffff', side: THREE.DoubleSide, alphaTest: 0.42, emissive: '#14381c', emissiveIntensity: 0.28 });
  var leafShade = leafMat.clone();
  leafShade.color.set('#a9c89a');
  var palmMat = new THREE.MeshLambertMaterial({ map: palmTex, color: '#ffffff', side: THREE.DoubleSide, alphaTest: 0.35, emissive: '#14381c', emissiveIntensity: 0.22 });
  var paleMat = new THREE.MeshLambertMaterial({ color: R.palette.trunkPale });
  var brownMat = new THREE.MeshLambertMaterial({ color: R.palette.trunkBrown });
  var stalkMat = new THREE.MeshLambertMaterial({ color: '#3c7a34' });
  var vineMat = new THREE.MeshLambertMaterial({ color: '#2c6a34' });
  var rockMat = new THREE.MeshLambertMaterial({ color: '#b7a58c' });
  var logMat = new THREE.MeshLambertMaterial({ color: '#a7845c' });
  var logEnd = new THREE.MeshLambertMaterial({ color: '#e6d3a4' });
  var mossMat = new THREE.MeshLambertMaterial({ color: '#4f8a3e' });
  var creamMat = new THREE.MeshLambertMaterial({ color: '#f4efe4' });
  var wingMat = new THREE.MeshLambertMaterial({ color: '#355e38' });
  var beakMat = new THREE.MeshLambertMaterial({ color: '#e09a2a' });
  var hopperMat = new THREE.MeshLambertMaterial({ color: '#6f9a38' });
  var hopperDeep = new THREE.MeshLambertMaterial({ color: '#3e6a28' });
  var shellMat = new THREE.MeshLambertMaterial({ color: '#5f8a42' });
  var shellDark = new THREE.MeshLambertMaterial({ color: '#3c5e30' });
  var skinMat = new THREE.MeshLambertMaterial({ color: '#cbb892' });
  var rodentMat = new THREE.MeshLambertMaterial({ color: '#e2c392' });
  var spotMat = new THREE.MeshLambertMaterial({ color: '#5a4330' });
  var stripeLight = new THREE.MeshLambertMaterial({ color: '#f2e2c4' });
  var stripeDark = new THREE.MeshLambertMaterial({ color: '#4a3224' });
  var furMat = new THREE.MeshLambertMaterial({ color: '#1c1c1c' });
  var faceMat = new THREE.MeshLambertMaterial({ color: '#a39f78', emissive: '#3e3c28', emissiveIntensity: 0.12 });
  var bellyMat = new THREE.MeshLambertMaterial({ color: '#d9d3c0' });
  var earMat = new THREE.MeshLambertMaterial({ color: '#c6b89a' });
  var scleraMat = new THREE.MeshBasicMaterial({ color: '#f7f4ee' });
  var irisMat = new THREE.MeshBasicMaterial({ color: '#8a5a28' });
  var pupilMat = new THREE.MeshBasicMaterial({ color: '#1a120e' });
  var shineMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  var blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
  var debrisMat = new THREE.MeshLambertMaterial({ map: bananaTex, color: '#c47a32', side: THREE.DoubleSide, alphaTest: 0.45 });
  var debrisMat2 = debrisMat.clone();
  debrisMat2.color.set('#8a9a32');
  var rayMat = new THREE.MeshBasicMaterial({
    map: rayTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, fog: false, opacity: 0.62
  });

  function buildSky() {
    var geo = new THREE.SphereGeometry(190, 28, 18);
    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    var top = new THREE.Color(R.palette.skyTop);
    var mid = new THREE.Color(R.palette.skyMid);
    var hor = new THREE.Color(R.palette.skyHorizon);
    var tmp = new THREE.Color();
    for (var i = 0; i < pos.count; i++) {
      var y = pos.getY(i) / 190;
      var h = clamp((y + 0.05) / 0.85, 0, 1);
      tmp.copy(hor).lerp(mid, smooth(Math.min(1, h * 1.35)));
      tmp.lerp(top, smooth(clamp((h - 0.28) / 0.72, 0, 1)));
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    var mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    mesh.renderOrder = -2;
    scene.add(mesh);
  }

  function buildGround() {
    var geo = new THREE.PlaneGeometry(96, 84, 42, 32);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    var base = new THREE.Color(R.palette.ground);
    var dark = new THREE.Color('#5f873c');
    var lite = new THREE.Color('#9bc86a');
    var sand = new THREE.Color(R.palette.pathEdge);
    var tmp = new THREE.Color();
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i);
      var z = pos.getZ(i) + 16;
      var n = hash2(x * 0.17, z * 0.17);
      tmp.copy(base).lerp(n > 0.55 ? lite : dark, Math.abs(n - 0.45));
      var lat = Math.abs(x - pathX(z));
      var flatten = lat < 3.6 ? 1 - lat / 3.6 : 0;
      if (flatten) tmp.lerp(sand, flatten * 0.45);
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
      pos.setY(i, (n - 0.5) * 0.22 * (1 - flatten));
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    var mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.position.z = 16;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  function buildPath() {
    var seg = 64;
    var positions = [];
    var colors = [];
    var indices = [];
    var center = new THREE.Color('#e7c27a');
    var edge = new THREE.Color('#c99658');
    var outer = new THREE.Color('#a67d48');
    var layout = [[-3.2, outer], [-1.75, edge], [0, center], [1.75, edge], [3.2, outer]];
    for (var i = 0; i <= seg; i++) {
      var z = (i / seg) * R.pathLength;
      var x = pathX(z);
      var tx = pathX(Math.min(R.pathLength, z + 0.3)) - pathX(Math.max(0, z - 0.3));
      var tz = 0.6;
      var mag = Math.hypot(tx, tz) || 1;
      var px = -tz / mag;
      var pz = tx / mag;
      for (var k = 0; k < layout.length; k++) {
        var w = layout[k][0];
        var col = layout[k][1];
        positions.push(x + px * w, 0.05, z + pz * w);
        colors.push(col.r, col.g, col.b);
      }
    }
    var row = layout.length;
    for (var s = 0; s < seg; s++) {
      for (var c = 0; c < row - 1; c++) {
        var a = s * row + c;
        var b = a + 1;
        var d = a + row;
        var e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    var mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  var solids = [];
  var live = [];

  function makeTrunkGeo(h, r0, r1, flare) {
    var pts = [];
    var n = 7;
    for (var i = 0; i <= n; i++) {
      var t = i / n;
      var r = r0 + (r1 - r0) * Math.pow(t, 0.82);
      if (t < 0.18) r += flare * Math.pow(1 - t / 0.18, 1.3);
      pts.push(new THREE.Vector2(Math.max(0.045, r), t * h));
    }
    return new THREE.LatheGeometry(pts, 9);
  }

  function addVine(x, y, z, len) {
    var pts = [];
    for (var i = 0; i <= 5; i++) {
      var t = i / 5;
      pts.push(new THREE.Vector3(x + Math.sin(t * 3.1 + x) * 0.12, y - t * len, z + Math.cos(t * 2.4 + z) * 0.1));
    }
    var geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.022, 4, false);
    var mesh = new THREE.Mesh(geo, vineMat);
    scene.add(mesh);
  }

  function addTree(x, z, kind, height) {
    var pale = kind === 'pale';
    var geo = makeTrunkGeo(height, pale ? 0.32 : 0.26, pale ? 0.11 : 0.09, pale ? 0.62 : 0.3);
    var mat = (pale ? paleMat : brownMat).clone();
    mat.color.offsetHSL(0, (rng() - 0.5) * 0.03, (rng() - 0.5) * 0.04);
    var trunk = new THREE.Mesh(geo, mat);
    trunk.position.set(x, 0, z);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    scene.add(trunk);
    solids.push({ x: x, z: z, r: pale ? 0.58 : 0.42 });
    var crown = new THREE.Group();
    crown.position.set(x, height - 0.15, z);
    var n = pale ? 7 : 6;
    for (var i = 0; i < n; i++) {
      var leaf = new THREE.Mesh(pale ? palmGeo : bananaGeo, pale ? palmMat : (i % 2 ? leafShade : leafMat));
      leaf.rotation.y = (i / n) * Math.PI * 2 + rng() * 0.25;
      leaf.rotation.z = (pale ? -0.58 : -0.95) - rng() * 0.28;
      leaf.rotation.x = (rng() - 0.5) * 0.25;
      leaf.castShadow = i % 2 === 0;
      crown.add(leaf);
    }
    scene.add(crown);
    if (rng() < 0.42) addVine(x + (rng() - 0.5) * 0.25, height * (0.55 + rng() * 0.2), z, 1.2 + rng() * 1.6);
  }

  function addBanana(x, z, scale) {
    var g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    var stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 1.35, 6), stalkMat);
    stalk.position.y = 0.68;
    stalk.castShadow = true;
    g.add(stalk);
    for (var i = 0; i < 6; i++) {
      var leaf = new THREE.Mesh(bananaGeo, i % 2 ? leafShade : leafMat);
      leaf.position.y = 1.2;
      leaf.rotation.y = (i / 6) * Math.PI * 2 + 0.15;
      leaf.rotation.z = -1.05 + (i % 2) * 0.2;
      leaf.castShadow = true;
      g.add(leaf);
    }
    scene.add(g);
    solids.push({ x: x, z: z, r: 0.26 * scale });
  }

  function buildForest() {
    var z = 2.2;
    while (z < R.pathLength - 0.4) {
      z += 1.35 + rng() * 1.15;
      for (var side = -1; side <= 1; side += 2) {
        var lat = 2.35 + rng() * 3.4;
        addTree(pathX(z) + side * lat, z + (rng() - 0.5) * 0.4, rng() < 0.62 ? 'pale' : 'brown', 7.2 + rng() * 6.4);
      }
    }
    addTree(-2.15, 1.7, 'pale', 11.5);
    addTree(2.55, 0.6, 'brown', 9.2);
    addTree(pathX(13) + 0.4, 13.2, 'pale', 13.4);
    addTree(pathX(18) - 2.6, 18.1, 'pale', 12.2);
    for (var i = 0; i < 9; i++) {
      var zz = 3 + rng() * (R.pathLength - 4);
      var sd = rng() < 0.5 ? -1 : 1;
      addBanana(pathX(zz) + sd * (1.7 + rng() * 2.3), zz, 0.85 + rng() * 0.75);
    }
    addBanana(-2.55, 2.4, 1.28);
    addBanana(2.7, 2.8, 1.32);
    addBanana(-2.9, 4.6, 1.05);
  }

  var wakeFrame = null;
  var wakeLift = 0;
  function addWakeFrame() {
    wakeFrame = new THREE.Group();
    wakeFrame.position.set(pathX(0.35), 0, 0.35);
    var anchor = wakeFrame;
    var specs = [
      { p: [-1.15, 1.85, -0.05], r: [0.7, 0.35, 0.55], s: 1.55 },
      { p: [-1.45, 2.45, 0.45], r: [0.35, 0.9, 1.05], s: 1.35 },
      { p: [1.25, 1.65, 0.1], r: [0.65, -0.45, -0.85], s: 1.7 },
      { p: [1.5, 2.55, -0.2], r: [0.25, -0.15, -1.15], s: 1.35 },
      { p: [-1.55, 3.05, -0.35], r: [0.9, 0.7, 0.4], s: 1.35 },
      { p: [1.65, 3.2, -0.2], r: [0.75, -0.6, -0.35], s: 1.25 },
      { p: [-0.85, 2.9, 0.7], r: [0.45, 1.0, 0.35], s: 1.2 },
      { p: [0.15, 2.15, 0.85], r: [0.2, 0.2, 0.4], s: 1.15 }
    ];
    for (var i = 0; i < specs.length; i++) {
      var sp = specs[i];
      var leaf = new THREE.Mesh(bananaGeo, i % 2 ? leafShade : leafMat);
      leaf.position.set(sp.p[0], sp.p[1], sp.p[2]);
      leaf.rotation.set(sp.r[0], sp.r[1], sp.r[2]);
      leaf.scale.setScalar(sp.s);
      leaf.castShadow = true;
      anchor.add(leaf);
    }
    var fronds = new THREE.Group();
    fronds.position.set(0.95, 2.7, -0.25);
    for (var f = 0; f < 6; f++) {
      var palm = new THREE.Mesh(palmGeo, palmMat);
      palm.rotation.y = f * 0.55;
      palm.rotation.z = -0.85 + f * 0.08;
      palm.rotation.x = 0.2;
      fronds.add(palm);
    }
    anchor.add(fronds);
    var trunk = new THREE.Mesh(makeTrunkGeo(6.4, 0.2, 0.08, 0.18), paleMat);
    trunk.position.set(1.45, 0, 0.05);
    trunk.rotation.z = 0.32;
    trunk.rotation.x = -0.22;
    trunk.castShadow = true;
    anchor.add(trunk);
    var watcher = makeBird({ beak: 0.14, small: true });
    watcher.position.set(0.55, 3.25, -0.45);
    watcher.rotation.y = -0.6;
    anchor.add(watcher);
    scene.add(anchor);
  }

  function addGrass() {
    var geo = new THREE.ConeGeometry(0.075, 0.58, 4);
    geo.translate(0, 0.29, 0);
    var count = 190;
    var mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), count);
    mesh.receiveShadow = true;
    var dummy = new THREE.Object3D();
    var col = new THREE.Color();
    for (var i = 0; i < count; i++) {
      var z = rng() * R.pathLength;
      var lat = rng() < 0.62 ? (1.45 + rng() * 1.15) : (2.5 + rng() * 4.2);
      var side = rng() < 0.5 ? -1 : 1;
      dummy.position.set(pathX(z) + side * lat, 0, z);
      dummy.rotation.set((rng() - 0.5) * 0.25, rng() * 6.2, (rng() - 0.5) * 0.4);
      var s = 0.65 + rng() * 1.35;
      dummy.scale.set(s, 0.55 + rng() * 1.7, s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.28 + rng() * 0.05, 0.62, 0.28 + rng() * 0.1);
      mesh.setColorAt(i, col);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    scene.add(mesh);
  }

  function addDebris() {
    var geo = new THREE.PlaneGeometry(0.26, 0.12);
    for (var i = 0; i < 36; i++) {
      var z = rng() * (R.logZ + 1);
      var m = new THREE.Mesh(geo, i % 3 ? debrisMat : debrisMat2);
      m.position.set(pathX(z) + (rng() - 0.5) * 2.6, 0.06, z);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = rng() * 6.2;
      m.receiveShadow = true;
      scene.add(m);
    }
  }

  function addRocks() {
    var geo = new THREE.DodecahedronGeometry(0.16, 0);
    for (var i = 0; i < 12; i++) {
      var z = 1 + rng() * (R.pathLength - 2);
      var m = new THREE.Mesh(geo, rockMat);
      m.position.set(pathX(z) + (rng() < 0.5 ? -1 : 1) * (1.4 + rng() * 1.8), 0.06, z);
      m.scale.set(0.7 + rng() * 0.8, 0.35 + rng() * 0.25, 0.6 + rng());
      m.rotation.y = rng() * 6;
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
    }
  }

  function addRays() {
    var group = new THREE.Group();
    for (var i = 0; i < 6; i++) {
      var plane = new THREE.Mesh(new THREE.PlaneGeometry(1.35 + (i % 3) * 0.45, 20), rayMat);
      var z = 4 + i * 3.1;
      plane.position.set(pathX(z) + (i - 2.5) * 0.7, 8.2, z);
      plane.lookAt(pathX(2), 1.5, 1.2);
      plane.rotateZ((i - 2) * 0.08);
      group.add(plane);
    }
    scene.add(group);
  }

  function addMotes() {
    var base = [];
    for (var i = 0; i < 42; i++) {
      var z = 1.5 + rng() * (R.logZ + 2);
      base.push(pathX(z) + (rng() - 0.5) * 3.2, 0.6 + rng() * 4.8, z);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(base.slice(), 3));
    var pts = new THREE.Points(geo, new THREE.PointsMaterial({
      map: glowTex, color: '#fff4cc', size: 0.14, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, opacity: 0.8, fog: true
    }));
    scene.add(pts);
    live.push(function (t) {
      var arr = geo.attributes.position.array;
      for (var i = 0; i < 42; i++) {
        arr[i * 3] = base[i * 3] + Math.sin(t * 0.45 + i) * 0.16;
        arr[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.7 + i * 1.2) * 0.18;
        arr[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 0.33 + i) * 0.1;
      }
      geo.attributes.position.needsUpdate = true;
    });
  }

  function addBlob(parent, scale) {
    var m = new THREE.Mesh(new THREE.CircleGeometry(0.42 * scale, 16), blobMat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.025;
    parent.add(m);
  }

  function makeBird(opts) {
    opts = opts || {};
    var beakLen = opts.beak == null ? 0.55 : opts.beak;
    var root = new THREE.Group();
    var rig = new THREE.Group();
    root.add(rig);
    var body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 10), creamMat);
    body.scale.set(1.05, 0.8, 1.4);
    body.position.y = 0.22;
    body.castShadow = true;
    rig.add(body);
    var wing = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), wingMat);
    wing.scale.set(0.4, 1.05, 1.25);
    wing.position.set(0, 0.24, -0.02);
    rig.add(wing);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), creamMat);
    head.position.set(0, 0.34, 0.2);
    rig.add(head);
    var beak = new THREE.Mesh(new THREE.ConeGeometry(0.038, beakLen, 8), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.33, 0.26 + beakLen * 0.42);
    rig.add(beak);
    var lower = new THREE.Mesh(new THREE.ConeGeometry(0.02, beakLen * 0.55, 6), beakMat);
    lower.rotation.x = Math.PI / 2 + 0.28;
    lower.position.set(0, 0.3, 0.28 + beakLen * 0.32);
    rig.add(lower);
    var eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), pupilMat);
    eye.position.set(0.055, 0.36, 0.27);
    rig.add(eye);
    var eye2 = eye.clone();
    eye2.position.x = -0.055;
    rig.add(eye2);
    var tail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 5), wingMat);
    tail.rotation.x = -1.2;
    tail.position.set(0, 0.26, -0.22);
    rig.add(tail);
    var phase = opts.phase || rng() * 4;
    root.userData.tick = function (t) {
      rig.position.y = Math.sin(t * 1.6 + phase) * 0.015;
      head.rotation.z = Math.sin(t * 0.9 + phase) * 0.08;
    };
    if (opts.small) root.scale.setScalar(0.5);
    return root;
  }

  function makeHopper() {
    var root = new THREE.Group();
    var rig = new THREE.Group();
    root.add(rig);
    var body = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.46, 4, 8), hopperMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.32, 0);
    body.castShadow = true;
    rig.add(body);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), hopperMat);
    head.position.set(0, 0.36, 0.3);
    rig.add(head);
    var eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), pupilMat);
    eye.position.set(0.045, 0.4, 0.38);
    rig.add(eye);
    var eye2 = eye.clone();
    eye2.position.x = -0.045;
    rig.add(eye2);
    for (var s = -1; s <= 1; s += 2) {
      var ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.48, 4), stalkMat);
      ant.position.set(s * 0.04, 0.58, 0.32);
      ant.rotation.z = s * 0.35;
      ant.rotation.x = -0.4;
      rig.add(ant);
      var femur = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.34, 3, 6), hopperDeep);
      femur.position.set(s * 0.12, 0.36, -0.02);
      femur.rotation.z = s * -1.05;
      femur.rotation.x = 0.45;
      femur.castShadow = true;
      rig.add(femur);
      var tibia = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.36, 3, 6), hopperDeep);
      tibia.position.set(s * 0.28, 0.12, -0.08);
      tibia.rotation.z = s * 0.35;
      tibia.rotation.x = -0.9;
      rig.add(tibia);
    }
    addBlob(root, 0.85);
    var phase = rng() * 3;
    root.userData.tick = function (t) {
      var hop = (t * 0.62 + phase) % 2.5;
      rig.position.y = hop < 0.3 ? Math.sin((hop / 0.3) * Math.PI) * 0.42 : 0;
    };
    return root;
  }

  function makeTortoise() {
    var root = new THREE.Group();
    var rig = new THREE.Group();
    root.add(rig);
    var shell = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), shellMat);
    shell.scale.set(1.15, 0.58, 1.4);
    shell.position.y = 0.34;
    shell.castShadow = true;
    rig.add(shell);
    var scute = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), shellDark);
    scute.scale.set(1.1, 0.45, 0.9);
    scute.position.set(0, 0.5, 0.05);
    rig.add(scute);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), skinMat);
    head.scale.set(1, 0.82, 1.25);
    head.position.set(0, 0.24, 0.52);
    rig.add(head);
    var eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), pupilMat);
    eye.position.set(0.06, 0.28, 0.62);
    rig.add(eye);
    var eye2 = eye.clone();
    eye2.position.x = -0.06;
    rig.add(eye2);
    var feet = [[-0.24, 0.2], [0.24, 0.2], [-0.26, -0.22], [0.26, -0.22]];
    for (var i = 0; i < feet.length; i++) {
      var leg = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), skinMat);
      leg.scale.set(1, 0.55, 1.15);
      leg.position.set(feet[i][0], 0.08, feet[i][1]);
      rig.add(leg);
    }
    addBlob(root, 1.2);
    root.userData.tick = function (t) {
      head.position.z = 0.52 + Math.sin(t * 0.7) * 0.035;
    };
    return root;
  }

  function makeRodent() {
    var root = new THREE.Group();
    var rig = new THREE.Group();
    root.add(rig);
    var body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), rodentMat);
    body.scale.set(0.9, 0.52, 1.35);
    body.position.set(0, 0.24, 0);
    body.castShadow = true;
    rig.add(body);
    var spots = [[0.12, 0.36, 0.12], [-0.18, 0.32, -0.02], [0.02, 0.34, -0.28], [0.2, 0.28, -0.18], [-0.08, 0.38, 0.22]];
    for (var i = 0; i < spots.length; i++) {
      var s = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), spotMat);
      s.scale.y = 0.45;
      s.position.set(spots[i][0], spots[i][1], spots[i][2]);
      rig.add(s);
    }
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), rodentMat);
    head.position.set(0, 0.26, 0.5);
    rig.add(head);
    var ear = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), rodentMat);
    ear.position.set(0.09, 0.4, 0.46);
    rig.add(ear);
    var ear2 = ear.clone();
    ear2.position.x = -0.09;
    rig.add(ear2);
    var eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), pupilMat);
    eye.position.set(0.07, 0.3, 0.64);
    rig.add(eye);
    var eye2 = eye.clone();
    eye2.position.x = -0.07;
    rig.add(eye2);
    var nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), pupilMat);
    nose.position.set(0, 0.24, 0.68);
    rig.add(nose);
    addBlob(root, 1.15);
    root.userData.tick = function (t) {
      rig.rotation.z = Math.sin(t * 0.6) * 0.03;
    };
    return root;
  }

  function makeStriped() {
    var root = new THREE.Group();
    var rig = new THREE.Group();
    root.add(rig);
    var tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.42, 3, 6), stripeLight);
    tail.position.set(0.08, -0.26, 0);
    tail.rotation.z = 0.7;
    rig.add(tail);
    var colors = [stripeLight, stripeDark, stripeLight, stripeDark, stripeLight, stripeDark];
    for (var i = 0; i < colors.length; i++) {
      var seg = new THREE.Mesh(new THREE.SphereGeometry(0.135 - i * 0.008, 10, 8), colors[i]);
      seg.scale.set(0.86, 0.7, 0.78);
      seg.position.y = -0.52 - i * 0.155;
      seg.castShadow = true;
      rig.add(seg);
    }
    var headY = -0.52 - colors.length * 0.155;
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), stripeDark);
    head.position.y = headY;
    rig.add(head);
    var eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), shineMat);
    eye.position.set(0.045, headY + 0.02, 0.09);
    rig.add(eye);
    var eye2 = eye.clone();
    eye2.position.x = -0.045;
    rig.add(eye2);
    var ear = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), stripeLight);
    ear.position.set(0.1, headY + 0.08, 0);
    rig.add(ear);
    var earB = ear.clone();
    earB.position.x = -0.1;
    rig.add(earB);
    root.userData.tick = function (t) {
      rig.rotation.z = Math.sin(t * 0.85) * 0.07;
    };
    return root;
  }

  function limb(radius, length, mat) {
    var pivot = new THREE.Group();
    var mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 3, 7), mat);
    mesh.position.y = -(length * 0.5 + radius);
    mesh.castShadow = true;
    pivot.add(mesh);
    var hand = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.2, 8, 6), mat);
    hand.position.y = -(length + radius * 2);
    pivot.add(hand);
    return pivot;
  }

  function makeMonkey(pose) {
    var root = new THREE.Group();
    var rig = new THREE.Group();
    root.add(rig);
    var body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 14), furMat);
    body.scale.set(0.92, 1.05, 0.78);
    body.position.y = 0.5;
    body.castShadow = true;
    rig.add(body);
    var belly = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 10), bellyMat);
    belly.scale.set(0.9, 1.15, 0.55);
    belly.position.set(0, 0.46, 0.18);
    rig.add(belly);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 16), furMat);
    head.position.y = 0.96;
    head.castShadow = true;
    rig.add(head);
    var face = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 12), faceMat);
    face.scale.set(1.02, 0.96, 0.72);
    face.position.set(0, 0.9, 0.14);
    rig.add(face);
    var nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), pupilMat);
    nose.scale.set(1.1, 0.7, 0.8);
    nose.position.set(0, 0.84, 0.3);
    rig.add(nose);
    var mouth = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.007, 4, 10, Math.PI * 0.85), pupilMat);
    mouth.rotation.z = Math.PI;
    mouth.position.set(0, 0.76, 0.29);
    rig.add(mouth);
    var eyes = new THREE.Group();
    eyes.position.set(0, 0.98, 0.28);
    rig.add(eyes);
    function eyeAt(x) {
      var g = new THREE.Group();
      g.position.x = x;
      var white = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), scleraMat);
      var iris = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), irisMat);
      iris.position.z = 0.045;
      var pupil = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), pupilMat);
      pupil.position.z = 0.068;
      var shine = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), shineMat);
      shine.position.set(-0.016, 0.02, 0.078);
      g.add(white, iris, pupil, shine);
      return g;
    }
    eyes.add(eyeAt(-0.1), eyeAt(0.1));
    var earL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), furMat);
    earL.position.set(-0.32, 0.94, 0);
    rig.add(earL);
    var earLin = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), earMat);
    earLin.position.set(-0.34, 0.94, 0.04);
    rig.add(earLin);
    var earR = earL.clone();
    earR.position.x = 0.32;
    rig.add(earR);
    var earRin = earLin.clone();
    earRin.position.x = 0.34;
    rig.add(earRin);
    var armL = limb(0.055, 0.34, furMat);
    armL.position.set(-0.3, 0.64, 0.04);
    rig.add(armL);
    var armR = limb(0.065, 0.26, furMat);
    armR.position.set(0.3, 0.58, 0.02);
    rig.add(armR);
    var legL = limb(0.08, 0.18, furMat);
    legL.position.set(-0.14, 0.28, 0.02);
    rig.add(legL);
    var legR = limb(0.08, 0.18, furMat);
    legR.position.set(0.14, 0.28, 0.02);
    rig.add(legR);
    root.userData.eyes = eyes;
    root.userData.arm = armL;
    root.userData.head = head;
    if (pose === 'sit') {
      armL.rotation.z = -0.4;
      armR.rotation.z = 0.45;
      rig.rotation.x = 0.38;
      rig.position.y = 0.02;
      root.userData.tick = function (t) {
        eyes.scale.y = (t % 3.4) < 0.1 ? 0.12 : 1;
        rig.rotation.y = Math.sin(t * 0.4) * 0.1;
      };
    } else {
      rig.position.y = -0.96;
      armL.rotation.z = -2.45;
      armL.rotation.x = -0.25;
      armR.rotation.z = 0.35;
      root.scale.setScalar(1.16);
    }
    return root;
  }

  function makeLog() {
    var g = new THREE.Group();
    var wood = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.48, 5.6, 12), logMat);
    wood.rotation.z = Math.PI / 2;
    wood.castShadow = true;
    wood.receiveShadow = true;
    g.add(wood);
    for (var s = -1; s <= 1; s += 2) {
      var end = new THREE.Mesh(new THREE.CircleGeometry(s < 0 ? 0.4 : 0.48, 12), logEnd);
      end.rotation.y = s * Math.PI / 2;
      end.position.x = s * 2.8;
      g.add(end);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(s < 0 ? 0.28 : 0.32, 0.03, 6, 12), brownMat);
      ring.rotation.y = s * Math.PI / 2;
      ring.position.x = s * 2.78;
      g.add(ring);
    }
    for (var i = 0; i < 4; i++) {
      var moss = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mossMat);
      moss.scale.set(1.5, 0.32, 0.85);
      moss.position.set(-1.5 + i * 0.95, 0.3, i % 2 ? 0.1 : -0.08);
      g.add(moss);
    }
    var stub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.38, 5), brownMat);
    stub.position.set(0.3, 0.38, 0.05);
    stub.rotation.z = 0.5;
    g.add(stub);
    return g;
  }

  function placeLog() {
    var z = R.logZ;
    var x = pathX(z);
    var log = makeLog();
    log.position.set(x, 0.28, z);
    var tx = pathX(z + 0.45) - pathX(z - 0.45);
    var tangent = new THREE.Vector3(tx, 0, 0.9).normalize();
    var perp = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    log.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), perp);
    scene.add(log);
  }

  var encounters = [];
  function placeEncounter(def) {
    var group = def.kind === 'monkey' ? makeMonkey('sit') : (
      def.kind === 'bird' ? makeBird({}) :
      def.kind === 'hopper' ? makeHopper() :
      def.kind === 'tortoise' ? makeTortoise() :
      def.kind === 'striped' ? makeStriped() :
      makeRodent()
    );
    var x = pathX(def.z) + (def.x || 0);
    var y = def.y || 0;
    group.position.set(x, y, def.z);
    if (def.yaw != null) group.rotation.y = def.yaw;
    if (def.kind === 'monkey') group.scale.setScalar(0.72);
    if (def.kind === 'bird') group.scale.setScalar(1.35);
    if (def.kind === 'bird' || def.kind === 'monkey' || def.kind === 'striped') {
      var branch = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, def.kind === 'striped' ? 2.5 : 2.2, 6), brownMat);
      branch.rotation.z = Math.PI / 2;
      branch.position.set(x, y + (def.kind === 'striped' ? 0.02 : 0), def.z);
      branch.castShadow = true;
      scene.add(branch);
    }
    if (!def.y || def.y < 0.5) solids.push({ x: x, z: def.z, r: def.kind === 'tortoise' ? 0.62 : 0.38 });
    scene.add(group);
    if (group.userData.tick) {
      var tick = group.userData.tick;
      live.push(function (t) { tick(t); });
    }
    encounters.push({ def: def, group: group, met: false });
  }

  function addScenery() {
    for (var i = 0; i < 3; i++) {
      var z = 5.5 + i * 5.2;
      var side = i % 2 ? 1 : -1;
      var y = 4.4 + (i % 2);
      var x = pathX(z) + side * (2.6 + i * 0.15);
      var bird = makeBird({ beak: 0.12, small: true, phase: i });
      bird.position.set(x, y, z);
      bird.rotation.y = side > 0 ? -1.4 : 1.4;
      scene.add(bird);
      if (bird.userData.tick) {
        live.push((function (fn) {
          return function (t) { fn(t); };
        })(bird.userData.tick));
      }
      var branch = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.4, 5), brownMat);
      branch.rotation.z = Math.PI / 2;
      branch.position.set(x, y, z);
      scene.add(branch);
    }
    var matA = new THREE.MeshBasicMaterial({ color: '#f0d48a', side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
    var matB = new THREE.MeshBasicMaterial({ color: '#f7f7f2', side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
    for (var b = 0; b < 4; b++) {
      (function (i) {
        var z = 4.2 + i * 4.4;
        var g = new THREE.Group();
        var base = new THREE.Vector3(pathX(z) + (i % 2 ? 0.9 : -0.8), 1.25 + (i % 3) * 0.35, z);
        g.position.copy(base);
        var wl = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.12), i % 2 ? matA : matB);
        var wr = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.12), i % 2 ? matA : matB);
        wl.position.x = -0.09;
        wr.position.x = 0.09;
        g.add(wl, wr);
        scene.add(g);
        live.push(function (t) {
          wl.rotation.y = Math.sin(t * 16 + i) * 0.85;
          wr.rotation.y = -Math.sin(t * 16 + i) * 0.85;
          g.position.x = base.x + Math.sin(t * 0.8 + i) * 0.55;
          g.position.y = base.y + Math.sin(t * 1.3 + i) * 0.22;
          g.position.z = base.z + Math.cos(t * 0.55 + i) * 0.35;
        });
      })(b);
    }
  }

  var hemi = new THREE.HemisphereLight('#d5eeff', '#5f843c', 1.85);
  scene.add(hemi);
  scene.add(new THREE.AmbientLight('#fff4e4', 0.3));
  var sun = new THREE.DirectionalLight(R.palette.sun, 2.45);
  sun.position.set(-6, 24, 18);
  sun.target.position.set(0.5, 0, 11);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 6;
  sun.shadow.camera.far = 52;
  sun.shadow.camera.left = -18;
  sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 18;
  sun.shadow.camera.bottom = -18;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.045;
  scene.add(sun);
  scene.add(sun.target);
  var faceLight = new THREE.PointLight('#fff6ea', 0, 6.5, 2);
  camera.add(faceLight);

  buildSky();
  buildGround();
  buildPath();
  buildForest();
  addGrass();
  addDebris();
  addRocks();
  addRays();
  addMotes();
  for (var ei = 0; ei < R.encounters.length; ei++) placeEncounter(R.encounters[ei]);
  placeLog();
  addScenery();

  var player = { x: pathX(0.35), z: 0.35 };
  var yaw = 0;
  var pitch = R.liePitch;
  var mode = 'boot';
  var introT = 0;
  var riseT = 0;
  var started = false;
  var reachedLog = false;
  var moving = false;
  var runningNow = false;
  var bobPhase = 0;
  var prevSin = 0;
  var clock = 0;
  var playTime = 0;
  var stoodAt = 0;
  var saidSoft = false;
  var offSaid = 0;
  var chirpIn = 1.4;
  var flags = {};
  var fps = 60;
  var currentLine = '';
  var lineUntil = 0;
  var lineQueue = [];
  var monkey = makeMonkey('close');
  monkey.visible = false;
  scene.add(monkey);
  addWakeFrame();

  var pilot = { active: false, x: 0, z: 0, until: 0 };
  function pilotToward(x, z) {
    pilot.active = true;
    pilot.x = x;
    pilot.z = z;
    pilot.until = performance.now() + 220;
  }

  var keys = { f: false, b: false, l: false, r: false, shift: false };
  var joy = { id: null, dx: 0, dy: 0, ox: 0, oy: 0 };
  var lookPtr = { id: null, x: 0, y: 0 };

  function setMode(next) {
    mode = next;
    document.body.dataset.mode = next;
  }

  var audio = (function () {
    var ctx = null;
    var master = null;
    var muted = false;
    function ensure() {
      if (ctx) return true;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.75;
      master.connect(ctx.destination);
      var len = ctx.sampleRate * 2;
      var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buffer.getChannelData(0);
      var prev = 0;
      for (var i = 0; i < len; i++) {
        prev = prev * 0.985 + (Math.random() * 2 - 1) * 0.015;
        data[i] = prev * 3.2;
      }
      var src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      var filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 640;
      var g = ctx.createGain();
      g.gain.value = 0.16;
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start();
      return true;
    }
    function tone(freq, dur, type, gain, delay) {
      if (!ctx || muted) return;
      var t0 = ctx.currentTime + (delay || 0);
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.03);
    }
    function noise(dur, freq, gain) {
      if (!ctx || muted) return;
      var len = Math.floor(ctx.sampleRate * dur);
      var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buffer.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = ctx.createBufferSource();
      src.buffer = buffer;
      var f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = freq;
      var g = ctx.createGain();
      g.gain.value = gain;
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start();
    }
    return {
      start: function () {
        if (!ensure()) return;
        if (ctx.state === 'suspended') ctx.resume();
        master.gain.value = muted ? 0 : 0.75;
      },
      toggle: function () {
        muted = !muted;
        if (master) master.gain.value = muted ? 0 : 0.75;
        return muted;
      },
      get muted() { return muted; },
      chirp: function () {
        tone(900 + Math.random() * 700, 0.09, 'sine', 0.045);
        tone(1400 + Math.random() * 500, 0.07, 'sine', 0.03, 0.09);
      },
      monkey: function () {
        tone(480, 0.08, 'triangle', 0.05);
        tone(720, 0.07, 'triangle', 0.04, 0.09);
        tone(540, 0.1, 'sine', 0.035, 0.18);
      },
      yelp: function () {
        tone(880, 0.12, 'triangle', 0.07);
        tone(1320, 0.09, 'sine', 0.04, 0.05);
      },
      whoosh: function () { noise(0.18, 900, 0.08); },
      buzz: function () {
        tone(160, 0.22, 'sawtooth', 0.02);
        tone(172, 0.2, 'square', 0.012, 0.02);
      },
      step: function () { noise(0.045, 180, 0.2); }
    };
  })();

  function say(text, seconds) {
    seconds = seconds || 3.8;
    if (currentLine && performance.now() < lineUntil) {
      lineQueue.push({ text: text, seconds: seconds });
      return;
    }
    showLine(text, seconds);
  }
  function showLine(text, seconds) {
    currentLine = text;
    lineUntil = performance.now() + seconds * 1000;
    thought.textContent = text;
    thought.classList.add('show');
  }
  function clearLines() {
    lineQueue = [];
    currentLine = '';
    lineUntil = 0;
    thought.classList.remove('show');
  }
  function updateLines() {
    if (!currentLine || performance.now() < lineUntil) return;
    if (lineQueue.length) {
      var next = lineQueue.shift();
      showLine(next.text, next.seconds);
    } else {
      currentLine = '';
      thought.classList.remove('show');
    }
  }

  function begin() {
    if (started) return;
    if (mode !== 'title' && mode !== 'boot') return;
    started = true;
    audio.start();
    hideBoot();
    clearLines();
    introT = 0;
    flags = {};
    monkey.visible = false;
    setMode('sky');
    say(R.lines.heavy, 3.2);
  }
  function skipIntro() {
    if (mode !== 'sky' && mode !== 'monkey') return;
    introT = 999;
    flags.prompt = true;
    monkey.visible = false;
    setMode('awaitStand');
    say(R.lines.fled, 4);
  }
  function stand() {
    if (mode !== 'awaitStand') return;
    audio.start();
    riseT = 0;
    saidSoft = false;
    setMode('standing');
  }
  function replay() {
    if (document.exitPointerLock) document.exitPointerLock();
    player.x = pathX(0.35);
    player.z = 0.35;
    yaw = 0;
    pitch = R.liePitch;
    reachedLog = false;
    moving = false;
    introT = 0;
    riseT = 0;
    started = false;
    stoodAt = 0;
    saidSoft = false;
    playTime = 0;
    flags = {};
    pilot.active = false;
    bobPhase = 0;
    wakeLift = 0;
    if (wakeFrame) wakeFrame.position.y = 0;
    encounters.forEach(function (e) { e.met = false; });
    monkey.visible = false;
    clearLines();
    document.body.classList.remove('hint-dim', 'locked');
    setMode('title');
  }
  function toggleMute() {
    audio.start();
    var muted = audio.toggle();
    muteBtn.textContent = muted ? '声音：关' : '声音：开';
  }
  function hideBoot() { boot.classList.add('open'); }

  function logBlocks(x, z) {
    return Math.abs(z - R.logZ) < 0.75 && Math.abs(x - pathX(R.logZ)) < 3.1;
  }
  function treeBlocks(x, z) {
    for (var i = 0; i < solids.length; i++) {
      var s = solids[i];
      var dx = x - s.x;
      var dz = z - s.z;
      if (dx * dx + dz * dz < s.r * s.r) return true;
    }
    return false;
  }
  function tryMove(dx, dz) {
    var nx = player.x + dx;
    var nz = player.z + dz;
    if (!logBlocks(nx, nz) && !treeBlocks(nx, nz)) { player.x = nx; player.z = nz; return; }
    if (!logBlocks(nx, player.z) && !treeBlocks(nx, player.z)) player.x = nx;
    if (!logBlocks(player.x, nz) && !treeBlocks(player.x, nz)) player.z = nz;
  }
  function resolveOutside() {
    var cx = pathX(player.z);
    var lat = player.x - cx;
    if (Math.abs(lat) > R.offPath) {
      player.x = cx + Math.sign(lat) * R.offPath;
      if (mode === 'play') {
        var now = performance.now();
        if (now - offSaid > 6500) { offSaid = now; say(R.lines.thick, 3.2); }
      }
    }
    if (player.z < -0.4) player.z = -0.4;
    if (player.z > R.pathLength - 0.4) player.z = R.pathLength - 0.4;
  }
  function meet(entry) {
    if (entry.met || mode !== 'play') return;
    entry.met = true;
    say(entry.def.line, 4.2);
    if (entry.def.kind === 'hopper') audio.buzz();
    else audio.chirp();
    metEl.classList.remove('pop');
    void metEl.offsetWidth;
    metEl.classList.add('pop');
  }
  function touchEncounters() {
    for (var i = 0; i < encounters.length; i++) {
      var e = encounters[i];
      if (e.met) continue;
      var dx = player.x - e.group.position.x;
      var dz = player.z - e.group.position.z;
      var rad = e.def.radius || R.encounterRadius;
      if (dx * dx + dz * dz < rad * rad) meet(e);
    }
  }
  function touchLog() {
    if (reachedLog) return;
    var dx = player.x - pathX(R.logZ);
    var dz = player.z - R.logZ;
    if (player.z < R.logZ + 0.3 && Math.hypot(dx, dz) < R.logReach) {
      reachedLog = true;
      say(R.lines.log, 5);
    }
  }
  function updatePlayer(dt) {
    if (mode !== 'play') { moving = false; return; }
    var forward = (keys.f ? 1 : 0) - (keys.b ? 1 : 0);
    var strafe = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
    var joyMag = Math.min(1, Math.hypot(joy.dx, joy.dy));
    if (joyMag > 0.12) { forward += -joy.dy; strafe += joy.dx; }
    var human = Math.hypot(forward, strafe) > 0.08;
    var running = keys.shift || joyMag > 0.82;
    if (!human && pilot.active && performance.now() < pilot.until) {
      var dx = pilot.x - player.x;
      var dz = pilot.z - player.z;
      if (Math.hypot(dx, dz) > 0.42) {
        yaw = dampAngle(yaw, Math.atan2(dx, dz), 1 - Math.exp(-6 * dt));
        forward = 1;
        strafe = 0;
        human = true;
        running = true;
      }
    }
    if (!human) {
      moving = false;
      runningNow = false;
    } else {
      var mag = Math.hypot(forward, strafe) || 1;
      forward /= mag;
      strafe /= mag;
      var speed = running ? R.runSpeed : R.walkSpeed;
      var sin = Math.sin(yaw);
      var cos = Math.cos(yaw);
      tryMove((sin * forward + cos * strafe) * speed * dt, (cos * forward - sin * strafe) * speed * dt);
      moving = true;
      runningNow = running;
      resolveOutside();
    }
    touchEncounters();
    touchLog();
  }

  function updateIntro(dt) {
    if (mode !== 'sky' && mode !== 'monkey') return;
    introT += dt;
    var I = R.intro;
    if (introT >= I.approachLine && !flags.approach) { flags.approach = true; say(R.lines.coming, 2.6); audio.monkey(); }
    if (introT >= I.monkey && mode === 'sky') setMode('monkey');
    if (introT >= I.close && !flags.close) { flags.close = true; say(R.lines.monkey, 2.8); }
    if (introT >= I.startle && !flags.startle) { flags.startle = true; audio.yelp(); }
    if (introT >= I.leap && !flags.leap) { flags.leap = true; audio.whoosh(); }
    if (introT >= I.prompt) {
      flags.prompt = true;
      monkey.visible = false;
      setMode('awaitStand');
      say(R.lines.fled, 4);
    }
  }

  var _dir = new THREE.Vector3();
  var _right = new THREE.Vector3();
  var _down = new THREE.Vector3();
  function placeMonkey(dist, side, down) {
    camera.updateMatrixWorld();
    camera.getWorldDirection(_dir);
    _right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    _down.set(0, -1, 0).applyQuaternion(camera.quaternion);
    monkey.position.copy(camera.position).addScaledVector(_dir, dist).addScaledVector(_right, side).addScaledVector(_down, down);
    monkey.quaternion.copy(camera.quaternion);
    monkey.rotateZ(Math.sin(introT * 0.7) * 0.045);
  }
  function updateMonkey() {
    if (mode !== 'monkey') return;
    var I = R.intro;
    if (introT < I.monkey) { monkey.visible = false; return; }
    monkey.visible = true;
    var k = smooth(clamp((introT - I.monkey) / Math.max(0.001, I.close - I.monkey), 0, 1));
    var dist = 2.75 - k * 1.5;
    var side = (1 - k) * 0.66;
    var down = 0.2 - k * 0.28;
    var holding = introT >= I.close && introT < I.startle;
    var startling = introT >= I.startle && introT < I.leap;
    var leaping = introT >= I.leap && introT < I.prompt;
    if (holding) { dist = 1.24; side = Math.sin(introT * 1.25) * 0.03; down = -0.08; }
    if (startling) { dist = 1.4; side = -0.1; down = -0.14; }
    if (leaping) {
      var u = smooth(clamp((introT - I.leap) / Math.max(0.001, I.prompt - I.leap), 0, 1));
      dist = 1.4 + u * 3.5;
      side = -0.1 - u * 1.55;
      down = -0.14 - u * 1.2;
    }
    placeMonkey(dist, side, down);
    if (startling) monkey.rotateZ(0.2);
    if (monkey.userData.eyes) monkey.userData.eyes.scale.y = (introT % 2.8) < 0.1 ? 0.1 : 1;
    if (monkey.userData.arm) monkey.userData.arm.rotation.z = -2.42 + Math.sin(introT * 1.6) * 0.06;
  }

  function applyCamera(dt) {
    if (mode === 'standing') {
      riseT += dt;
      var k = smooth(Math.min(1, riseT / R.rise));
      camera.position.set(player.x, R.lieHeight + (R.eyeHeight - R.lieHeight) * k, player.z);
      pitch = R.liePitch + (-0.16 - R.liePitch) * k;
      yaw = 0;
      if (k >= 1) {
        setMode('play');
        stoodAt = performance.now();
        saidSoft = false;
        say(R.lines.where, 4.2);
      }
    } else if (mode === 'play') {
      if (moving) bobPhase += dt * (runningNow ? 11.2 : 7.8);
      var s = Math.sin(bobPhase);
      var bob = moving ? s * (runningNow ? 0.05 : 0.03) : 0;
      if (moving && prevSin > 0 && s <= 0) audio.step();
      prevSin = s;
      camera.position.set(player.x, R.eyeHeight + bob, player.z);
      pitch = clamp(pitch, -1.2, 1.28);
    } else {
      var t = clock;
      camera.position.set(player.x, R.lieHeight + Math.sin(t * 0.5) * 0.012, player.z);
      pitch = R.liePitch + Math.sin(t * 0.32) * 0.012;
      yaw = Math.sin(t * 0.18) * 0.02;
    }
    camera.rotation.order = 'YXZ';
    camera.rotation.y = yaw + Math.PI;
    camera.rotation.x = pitch;
    camera.rotation.z = 0;
    faceLight.intensity = mode === 'monkey' ? 2.4 : 0;
  }

  function updateHud() {
    var n = 0;
    for (var i = 0; i < encounters.length; i++) if (encounters[i].met) n++;
    var metText = '遇见 ' + n;
    if (metEl.textContent !== metText) metEl.textContent = metText;
    var hint;
    if (reachedLog) hint = '倒木就在眼前';
    else {
      var d = Math.max(0, Math.round(R.logZ - player.z));
      hint = d < 4 ? '倒木就在前面' : '倒木 · 还有 ' + d + ' 米';
    }
    if (logEl.textContent !== hint) logEl.textContent = hint;
  }

  function nextGoal() {
    var best = null;
    for (var i = 0; i < encounters.length; i++) {
      var e = encounters[i];
      if (e.met) continue;
      if (!best || e.def.z < best.def.z) best = e;
    }
    if (best) return { id: best.def.id, x: pathX(best.def.z), z: best.def.z - 0.1 };
    if (!reachedLog) return { id: 'log', x: pathX(R.logZ - 1.45), z: R.logZ - 1.45 };
    return null;
  }

  var CSS = ''
    + ':root{color-scheme:dark;--cream:#f6edd8}'
    + 'html,body{background:#9fd0ee;font-family:"Songti SC","STSong","Noto Serif SC","Source Han Serif SC","WenQuanYi Micro Hei","PingFang SC","Microsoft YaHei",serif}'
    + '#vignette{position:fixed;inset:0;pointer-events:none;z-index:2;background:radial-gradient(ellipse at center,transparent 54%,rgba(0,0,0,.34) 100%)}'
    + '#boot{position:fixed;inset:0;background:#fff;z-index:50;display:grid;place-items:center;color:#6d7d74;letter-spacing:.28em;font-size:15px;transition:opacity 1.7s ease}'
    + '#boot.open{opacity:0;pointer-events:none}'
    + '#title{display:none;position:fixed;inset:0;z-index:12;align-items:flex-end;justify-content:center;padding:28px 16px max(28px,env(safe-area-inset-bottom));pointer-events:none;background:linear-gradient(180deg,#0000,#00000014 46%,#08121073)}'
    + 'body[data-mode=title] #title{display:flex}'
    + '.card{width:min(680px,100%);text-align:center;color:var(--cream);animation:rise 1.15s ease both}'
    + '@keyframes rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}'
    + '.kicker{margin:0 0 10px;letter-spacing:.42em;font-size:12px;opacity:.82}'
    + 'h1{margin:0;font-weight:600;font-size:clamp(34px,6.4vw,62px);letter-spacing:.08em;line-height:1.15;text-shadow:0 8px 28px rgba(0,0,0,.35)}'
    + '.sub{margin:14px auto 22px;max-width:28em;font-size:15px;line-height:1.7;opacity:.92}'
    + 'button{font-family:"PingFang SC","Microsoft YaHei","WenQuanYi Micro Hei","Noto Sans SC",sans-serif;color:var(--cream);background:#10241c9e;border:1px solid rgba(246,237,216,.45);border-radius:999px;padding:12px 28px;font-size:16px;letter-spacing:.14em;cursor:pointer;pointer-events:auto}'
    + 'button:hover{background:#10241cd1}'
    + '.controls{margin:16px 0 0;font-size:13px;letter-spacing:.08em;opacity:.84}'
    + '.hint-touch,body.touch .hint-desktop{display:none}'
    + 'body.touch .hint-touch{display:inline}'
    + '#thought{position:fixed;left:50%;bottom:18%;transform:translateX(-50%);z-index:6;margin:0;max-width:min(680px,calc(100% - 32px));text-align:center;color:#fffaf0;font-size:clamp(18px,3vw,26px);letter-spacing:.06em;text-shadow:0 2px 10px rgba(0,0,0,.55);opacity:0;transition:opacity .45s ease;pointer-events:none}'
    + '#thought.show{opacity:1}'
    + '#stand{display:none;position:fixed;left:50%;bottom:max(28px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:8;flex-direction:column;align-items:center;gap:8px;color:var(--cream);text-shadow:0 2px 8px rgba(0,0,0,.45);pointer-events:none}'
    + 'body[data-mode=awaitStand] #stand{display:flex;animation:pulse 1.8s ease-in-out infinite}'
    + '@keyframes pulse{50%{transform:translateX(-50%) translateY(-4px)}}'
    + '#stand p{margin:0;letter-spacing:.18em;font-size:13px;opacity:.85}'
    + '#skip,#topbar{position:fixed;z-index:9}'
    + '#skip{display:none;top:max(14px,env(safe-area-inset-top));left:14px;padding:8px 14px;font-size:13px;letter-spacing:.12em;background:#00000040}'
    + 'body[data-mode=sky] #skip,body[data-mode=monkey] #skip{display:inline-flex}'
    + '#topbar{top:max(14px,env(safe-area-inset-top));right:14px;display:none;gap:8px}'
    + 'body[data-mode=sky] #topbar,body[data-mode=monkey] #topbar,body[data-mode=awaitStand] #topbar,body[data-mode=standing] #topbar,body[data-mode=play] #topbar{display:flex}'
    + '#topbar button{padding:8px 12px;font-size:13px;letter-spacing:.08em;background:#00000055}'
    + '#replay{display:none}'
    + 'body[data-mode=play] #replay{display:inline-flex}'
    + '#hints{display:none;position:fixed;left:50%;bottom:max(16px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:5;margin:0;color:#fff8ecd1;font-size:13px;letter-spacing:.08em;text-shadow:0 2px 8px rgba(0,0,0,.45);pointer-events:none;white-space:nowrap}'
    + 'body[data-mode=play] #hints{display:block}'
    + 'body.hint-dim #hints{opacity:.35}'
    + '#goals{display:none;position:fixed;z-index:8;top:max(16px,env(safe-area-inset-top));left:max(16px,env(safe-area-inset-left));color:#f6edd8;text-shadow:0 2px 10px rgba(0,0,0,.5);letter-spacing:.14em;pointer-events:none;font-size:14px;line-height:1.6}'
    + 'body[data-mode=play] #goals{display:flex;flex-direction:column}'
    + '#goals .met{font-size:16px}'
    + '#goals .met.pop{animation:pop .35s ease}'
    + '@keyframes pop{50%{transform:translateY(-2px) scale(1.06)}}'
    + '#reticle{position:fixed;left:50%;top:50%;width:5px;height:5px;margin:-2px 0 0 -2px;border-radius:50%;background:#fffaf0c0;box-shadow:0 0 0 1px #00000040;z-index:4;pointer-events:none;opacity:0}'
    + 'body[data-mode=play] #reticle{opacity:.8}'
    + '#joy{display:none;position:fixed;z-index:7;left:max(18px,env(safe-area-inset-left));bottom:max(22px,env(safe-area-inset-bottom));width:128px;height:128px;border-radius:50%;background:#ffffff1f;border:1px solid rgba(255,255,255,.32);touch-action:none}'
    + 'body.touch[data-mode=play] #joy{display:block}'
    + '#knob{position:absolute;left:40px;top:40px;width:48px;height:48px;border-radius:50%;background:#fff8ece0}'
    + 'body.locked,body.locked *{cursor:none}'
    + 'body.touch #hints{bottom:max(18px,env(safe-area-inset-bottom))}'
    + '@media (max-width:720px){#hints{font-size:12px;letter-spacing:.04em}h1{letter-spacing:.04em}}';

  var style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  document.documentElement.lang = 'zh-CN';

  var vignette = el('div', 'vignette');
  var boot = el('div', null, '正在睁开眼睛……');
  boot.id = 'boot';
  var title = el('div');
  title.id = 'title';
  title.innerHTML = '<div class="card"><p class="kicker">白昼 · 潮湿 · 没有人应声</p><h1>刚醒来的丛林小路</h1><p class="sub">坠机之后的白昼，一条没有脚印的沙土路。</p><button id="enter" type="button">点击进入</button><p class="controls hint-desktop">空格站起 · WASD 移动 · 鼠标视角</p><p class="controls hint-touch">点击站起 · 左侧摇杆移动 · 右侧滑动环顾</p></div>';
  var thought = el('p');
  thought.id = 'thought';
  var standBox = el('div');
  standBox.id = 'stand';
  standBox.innerHTML = '<button id="stand-btn" type="button">站起来</button><p>空格 · 点击</p>';
  var skipBtn = el('button', null, '跳过');
  skipBtn.id = 'skip';
  skipBtn.type = 'button';
  var topbar = el('div');
  topbar.id = 'topbar';
  var replayBtn = el('button', null, '重看开场');
  replayBtn.id = 'replay';
  replayBtn.type = 'button';
  var muteBtn = el('button', null, '声音：开');
  muteBtn.id = 'mute';
  muteBtn.type = 'button';
  topbar.appendChild(replayBtn);
  topbar.appendChild(muteBtn);
  var hints = el('p');
  hints.id = 'hints';
  hints.innerHTML = '<span class="hint-desktop">WASD 移动 · 鼠标环顾 · Shift 奔跑 · R 重看</span><span class="hint-touch">左侧摇杆移动 · 右侧滑动环顾</span>';
  var goals = el('div');
  goals.id = 'goals';
  var metEl = el('div', 'met', '遇见 0');
  var logEl = el('div', null, '倒木 · 还有 22 米');
  goals.appendChild(metEl);
  goals.appendChild(logEl);
  var reticle = el('div');
  reticle.id = 'reticle';
  var joyEl = el('div');
  joyEl.id = 'joy';
  var knob = el('div');
  knob.id = 'knob';
  joyEl.appendChild(knob);
  var enterBtn = document.getElementById('enter');
  var standBtn = document.getElementById('stand-btn');

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    document.body.appendChild(node);
    return node;
  }

  function bindPress(node, fn) {
    node.addEventListener('pointerdown', function (e) {
      e.stopPropagation();
      e.preventDefault();
      audio.start();
      node.blur();
      fn();
    });
  }
  bindPress(enterBtn, begin);
  bindPress(skipBtn, skipIntro);
  bindPress(replayBtn, replay);
  bindPress(muteBtn, toggleMute);
  bindPress(standBtn, stand);
  boot.addEventListener('pointerdown', function () { begin(); });

  if (window.matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
  window.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'touch') document.body.classList.add('touch');
  }, true);

  window.addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest('button, #joy')) return;
    var touch = document.body.classList.contains('touch') || e.pointerType === 'touch';
    if (mode === 'boot' || mode === 'title') { begin(); return; }
    if (mode === 'awaitStand') { stand(); return; }
    if (mode !== 'play') return;
    if (touch) {
      lookPtr.id = e.pointerId;
      lookPtr.x = e.clientX;
      lookPtr.y = e.clientY;
      return;
    }
    var lock = canvas.requestPointerLock();
    if (lock && lock.catch) lock.catch(function () {});
  });

  function moveJoy(e) {
    var dx = e.clientX - joy.ox;
    var dy = e.clientY - joy.oy;
    var max = 42;
    var m = Math.hypot(dx, dy) || 1;
    var k = Math.min(max, m);
    dx = dx / m * k;
    dy = dy / m * k;
    knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    joy.dx = dx / max;
    joy.dy = dy / max;
  }
  joyEl.addEventListener('pointerdown', function (e) {
    e.stopPropagation();
    e.preventDefault();
    joy.id = e.pointerId;
    var rect = joyEl.getBoundingClientRect();
    joy.ox = rect.left + rect.width / 2;
    joy.oy = rect.top + rect.height / 2;
    joyEl.setPointerCapture(e.pointerId);
    moveJoy(e);
  });
  window.addEventListener('pointermove', function (e) {
    if (e.pointerId === joy.id) { moveJoy(e); return; }
    if (e.pointerId !== lookPtr.id || mode !== 'play') return;
    yaw += (e.clientX - lookPtr.x) * 0.0052;
    pitch = clamp(pitch - (e.clientY - lookPtr.y) * 0.0042, -1.2, 1.28);
    lookPtr.x = e.clientX;
    lookPtr.y = e.clientY;
  });
  function endPtr(e) {
    if (e.pointerId === joy.id) {
      joy.id = null; joy.dx = 0; joy.dy = 0;
      knob.style.transform = 'translate(0px,0px)';
    }
    if (e.pointerId === lookPtr.id) lookPtr.id = null;
  }
  window.addEventListener('pointerup', endPtr);
  window.addEventListener('pointercancel', endPtr);
  document.addEventListener('mousemove', function (e) {
    if (document.pointerLockElement !== canvas || mode !== 'play') return;
    yaw += e.movementX * 0.0022;
    pitch = clamp(pitch - e.movementY * 0.0018, -1.2, 1.28);
  });
  document.addEventListener('pointerlockchange', function () {
    document.body.classList.toggle('locked', document.pointerLockElement === canvas);
  });
  window.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  var keyMap = { KeyW: 'f', KeyS: 'b', KeyA: 'l', KeyD: 'r', ArrowUp: 'f', ArrowDown: 'b', ArrowLeft: 'l', ArrowRight: 'r' };
  window.addEventListener('keydown', function (e) {
    audio.start();
    if (keyMap[e.code]) { keys[keyMap[e.code]] = true; e.preventDefault(); }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.shift = true;
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (mode === 'boot' || mode === 'title') begin();
      else if (mode === 'awaitStand') stand();
    }
    if (e.code === 'KeyR' && mode !== 'boot' && mode !== 'title') replay();
    if (e.code === 'KeyM') toggleMute();
  });
  window.addEventListener('keyup', function (e) {
    if (keyMap[e.code]) keys[keyMap[e.code]] = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.shift = false;
  });
  window.addEventListener('blur', function () {
    keys.f = keys.b = keys.l = keys.r = keys.shift = false;
  });

  function resize() {
    camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', resize);
  resize();
  setMode('boot');
  setTimeout(function () { boot.classList.add('open'); }, 650);
  setTimeout(function () { if (mode === 'boot') setMode('title'); }, 1500);

  function applyShot() {
    var shot = new URLSearchParams(location.search).get('shot');
    if (!shot || shot === 'wake' || shot === 'title') return;
    started = true;
    hideBoot();
    if (shot === 'monkey') {
      setMode('monkey');
      introT = R.intro.close + 0.45;
      flags.approach = true;
      flags.close = true;
      say(R.lines.monkey, 12);
      return;
    }
    monkey.visible = false;
    introT = 999;
    pitch = -0.16;
    wakeLift = 1;
    if (wakeFrame) wakeFrame.position.y = 3.1;
    setMode('play');
    if (shot === 'walk') {
      player.z = 4.6;
      player.x = pathX(player.z);
      yaw = -0.55;
      pitch = 0.18;
      return;
    }
    if (shot === 'log') {
      encounters.forEach(function (e) { e.met = true; });
      player.z = R.logZ - 4.2;
      player.x = pathX(player.z);
      yaw = 0;
      say(R.lines.log, 8);
      return;
    }
    say(R.lines.where, 6);
  }
  applyShot();

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    clock += dt;
    if (dt > 0) fps = lerp(fps, 1 / dt, 0.05);
    if (mode === 'play') {
      playTime += dt;
      if (playTime > 8) document.body.classList.add('hint-dim');
      if (stoodAt && !saidSoft && performance.now() - stoodAt > 4300) {
        saidSoft = true;
        say(R.lines.softLegs, 4);
      }
    }
    chirpIn -= dt;
    if (chirpIn <= 0) {
      chirpIn = 3 + Math.random() * 4;
      if (mode === 'play' || mode === 'title' || mode === 'sky') audio.chirp();
    }
    rayMat.opacity = 0.34 + Math.sin(clock * 0.55) * 0.05;
    var wantLift = (mode === 'play' || mode === 'standing') ? 1 : 0;
    wakeLift += (wantLift - wakeLift) * (1 - Math.exp(-4 * dt));
    if (wakeFrame) wakeFrame.position.y = wakeLift * 3.1;
    try {
      updateIntro(dt);
      updatePlayer(dt);
      applyCamera(dt);
      updateMonkey();
      for (var i = 0; i < live.length; i++) live[i](clock, dt);
      updateLines();
      updateHud();
      renderer.render(scene, camera);
    } catch (error) {
      reportError(error && error.message || error);
      throw error;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function stageName() {
    if (reachedLog && mode === 'play') return 'arrived';
    return mode;
  }
  function phaseName() {
    if (mode === 'boot' || mode === 'title') return 'title';
    if (mode === 'standing' || mode === 'play') return reachedLog ? 'won' : 'playing';
    return mode;
  }

  window.__gameState = function () {
    var goal = nextGoal();
    var met = 0;
    var animals = [];
    var pickups = [];
    for (var i = 0; i < encounters.length; i++) {
      var e = encounters[i];
      if (e.met) met++;
      animals.push({
        id: e.def.id, kind: e.def.kind, met: e.met,
        x: round2(e.group.position.x), y: round2(e.group.position.z)
      });
      if (!e.met) pickups.push({ x: round2(e.group.position.x), y: round2(e.group.position.z) });
    }
    if (!reachedLog) pickups.push({ x: round2(pathX(R.logZ)), y: round2(R.logZ) });
    return {
      phase: phaseName(),
      stage: stageName(),
      score: met,
      encounters: met,
      encounterTotal: encounters.length,
      met: animals.filter(function (a) { return a.met; }).map(function (a) { return a.id; }),
      animals: animals,
      reachedLog: reachedLog,
      distance: round2(Math.max(0, player.z - 0.35)),
      progress: round2(clamp(player.z / R.logZ, 0, 1)),
      caption: currentLine,
      muted: audio.muted,
      introTime: round2(introT),
      hero: { x: round2(player.x), y: round2(player.z), z: round2(player.z) },
      next: goal ? { id: goal.id, x: round2(goal.x), y: round2(goal.z), z: round2(goal.z) } : null,
      pickups: pickups,
      enemies: [],
      look: { yaw: round2(yaw), pitch: round2(pitch) },
      fps: Math.round(fps),
      heroOnScreen: true,
      renderer: 'webgl',
      world: { w: 40, h: R.pathLength, length: R.logZ, size: R.pathLength }
    };
  };

  window.__autoplay = function (state) {
    state = state || window.__gameState();
    if (state.stage === 'boot' || state.stage === 'title') { begin(); return; }
    if (state.stage === 'sky' || state.stage === 'monkey') {
      if ((state.introTime || 0) > R.intro.prompt + 2) skipIntro();
      return;
    }
    if (state.stage === 'awaitStand') { stand(); return; }
    if (state.stage === 'standing') return;
    if ((state.stage === 'play' || state.stage === 'arrived') && !state.reachedLog && state.next) {
      pilotToward(state.next.x, state.next.z != null ? state.next.z : state.next.y);
    }
  };

  var slotCache = null;
  function pixelsToURL(buf, size) {
    var c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    var ctx = c.getContext('2d');
    var img = ctx.createImageData(size, size);
    var row = size * 4;
    for (var y = 0; y < size; y++) img.data.set(buf.subarray((size - 1 - y) * row, (size - y) * row), y * row);
    ctx.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }
  function slotModel(slot) {
    if (slot === 'monkey') return makeMonkey('close');
    if (slot === 'bird') return makeBird({});
    if (slot === 'hopper') return makeHopper();
    if (slot === 'tortoise') return makeTortoise();
    if (slot === 'striped') return makeStriped();
    if (slot === 'rodent') return makeRodent();
    return null;
  }
  window.__renderSlots = function (size) {
    size = size || 256;
    if (slotCache && slotCache.size === size) return slotCache.out;
    var names = ['monkey', 'bird', 'hopper', 'tortoise', 'striped', 'rodent'];
    var prev = renderer.getRenderTarget();
    var prevColor = renderer.getClearColor(new THREE.Color());
    var prevAlpha = renderer.getClearAlpha();
    var rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true });
    var out = {};
    try {
      names.forEach(function (slot) {
        if (!GAME.slots || !GAME.slots[slot]) return;
        var model = slotModel(slot);
        if (!model) return;
        var stage = new THREE.Scene();
        stage.add(new THREE.HemisphereLight('#d7ecff', '#6a5340', 2.2));
        var key = new THREE.DirectionalLight('#fff0dc', 2.6);
        key.position.set(-3, 4, 3);
        stage.add(key);
        stage.add(model);
        var box = new THREE.Box3().setFromObject(model);
        var center = box.getCenter(new THREE.Vector3());
        var extent = box.getSize(new THREE.Vector3());
        var cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
        var dist = Math.max(extent.x, extent.y, extent.z) / (2 * Math.tan((15 * Math.PI) / 180)) * 1.28;
        cam.position.copy(center).add(new THREE.Vector3(0.55, 0.42, 1.15).normalize().multiplyScalar(dist));
        cam.lookAt(center);
        renderer.setRenderTarget(rt);
        renderer.setClearColor(0x000000, 0);
        renderer.clear(true, true, true);
        renderer.render(stage, cam);
        var buf = new Uint8Array(size * size * 4);
        renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf);
        out[slot] = pixelsToURL(buf, size);
      });
    } catch (error) {
      reportError('character renders failed: ' + (error && error.message || error));
    } finally {
      renderer.setRenderTarget(prev);
      renderer.setClearColor(prevColor, prevAlpha);
      rt.dispose();
    }
    slotCache = { size: size, out: out };
    return out;
  };
  setTimeout(function () {
    if (!parentWindow) return;
    try { post({ type: 'renders', renders: window.__renderSlots(256) }); } catch (error) {
      reportError('character renders failed: ' + (error && error.message || error));
    }
  }, 500);
})();
