import * as T from 'three';
import { OrbitControls } from './three/OrbitControls.js';
import { RoomEnvironment } from './three/RoomEnvironment.js';
const P = window.Phys, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const DE = new URLSearchParams(location.search).get('lang') === 'de', L = (en, de) => DE ? de : en;
if (DE) { document.documentElement.lang = 'de'; $('#wort').setAttribute('aria-label', 'Getroffene Buchstaben'); $('#bLaunch').textContent = 'Abschuss'; $('#bAuto').textContent = 'Auto-Spieler'; for (const [v, t] of [['spieler', 'Spieler'], ['oben', 'Oben'], ['kugel', 'Kugel']]) $(`[data-v=${v}]`).textContent = t; $('#load b').textContent = 'Der Flipper wird aufgebaut'; $('#loadp').textContent = 'Geometrie wird geladen'; }
const NAMES = { D:L('D · Left orbit', 'D · Orbit links'), R:'R · Scoop', A:L('A · Big loop', 'A · Große Bahn'), C:L('C · Temple ramp', 'C · Tempelrampe'), H:L('H · Violet lane', 'H · Violette Bahn'), E:'E · Inner Loop', Er:L('E · Loop reversed', 'E · Loop rückwärts'), N:L('N · Right orbit', 'N · Orbit rechts') };
const COL = { D:0xff9a4a, R:0xff5d73, A:0xffd84d, C:0xf5f0e0, H:0xb48cff, E:0x63e2d6, Er:0x3aa79e, N:0x7bd35f, '-':0x4d6a6c };

// ---------- Laden ----------
const bytes = Uint8Array.from(atob(window.GEO_B64), c => c.charCodeAt(0)); window.GEO_B64 = null;
const ab = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
const tb = Uint8Array.from(atob(window.TOR_B64), c => c.charCodeAt(0)); window.TOR_B64 = null;
const TOR = P.parseTor(await new Response(new Blob([tb]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
$('#loadp').textContent = L('Building collision mesh …', 'Kollisionsnetz aufbauen …'); await new Promise(r => setTimeout(r, 20));
const bodies = P.parseGeo(ab), U = P.umbau(bodies, { tor:TOR }), W1 = new P.World(U.bodies, false, U.hp, U.spin), W = W1;

// ---------- Szene ----------
const stage = $('#stage'), scene = new T.Scene(); scene.background = new T.Color(0x07060f); scene.fog = new T.Fog(0x07060f, 2600, 6000);
const R = new T.WebGLRenderer({ antialias:true }); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.12; stage.prepend(R.domElement);
const pm = new T.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .38;
scene.add(new T.HemisphereLight(0xbfe4ff, 0x2a2418, .5));
const sun = new T.DirectionalLight(0xfff0d8, 2.1); sun.position.set(20, 620, 90); sun.target.position.set(235, 0, -210); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .6;
Object.assign(sun.shadow.camera, { left:-330, right:330, top:330, bottom:-330, near:100, far:1200 }); scene.add(sun, sun.target);
for (const [c, i, x, y, z] of [[0xff8a3a, 9000, 145, 70, -75], [0xff8a3a, 9000, 290, 70, -75], [0x9a5cff, 9000, 190, 60, -225], [0x52d8ff, 9000, 215, 75, -350]]) { const l = new T.PointLight(c, i, 230, 2); l.position.set(x, y, z); scene.add(l); }

function normals(b, idx) { // geglättet bis 35°
  const n = idx.length / 3, F = new Float32Array(n * 3), p = b.pos, by = new Map();
  for (let i = 0; i < n; i++) { const a = idx[3*i]*3, c = idx[3*i+1]*3, d = idx[3*i+2]*3, ux = p[c]-p[a], uy = p[c+1]-p[a+1], uz = p[c+2]-p[a+2], vx = p[d]-p[a], vy = p[d+1]-p[a+1], vz = p[d+2]-p[a+2];
    F[3*i] = uy*vz-uz*vy; F[3*i+1] = uz*vx-ux*vz; F[3*i+2] = ux*vy-uy*vx; for (let k = 0; k < 3; k++) { const v = idx[3*i+k]; let l = by.get(v); if (!l) by.set(v, l = []); l.push(i); } }
  const pos = new Float32Array(n * 9), nor = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) { const fx = F[3*i], fy = F[3*i+1], fz = F[3*i+2], fl = Math.hypot(fx, fy, fz) || 1;
    for (let k = 0; k < 3; k++) { const v = idx[3*i+k]; let x = 0, y = 0, z = 0; for (const j of by.get(v)) { const gx = F[3*j], gy = F[3*j+1], gz = F[3*j+2], gl = Math.hypot(gx, gy, gz) || 1; if ((fx*gx+fy*gy+fz*gz) / (fl*gl) > .82) { x += gx; y += gy; z += gz; } }
      const l = Math.hypot(x, y, z) || 1, o = 9*i+3*k; nor[o] = x/l; nor[o+1] = y/l; nor[o+2] = z/l; pos[o] = p[3*v]; pos[o+1] = p[3*v+1]; pos[o+2] = p[3*v+2]; } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); return g;
}
const mat = (c, r = .62, m = 0) => new T.MeshStandardMaterial({ color:c, roughness:r, metalness:m });
const tex = new T.TextureLoader().load('spielfeld.jpg'); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
const boardMat = new T.MeshStandardMaterial({ map:tex, roughness:.62, envMapIntensity:.45 });
const stein = mat(0xa39d90, .85), cache = new Map();
function material(b) {
  if (b.path.startsWith('Tempel') && !b.name.startsWith('Sling') && !b.name.startsWith('MB')) return stein;
  if (/Stamm/.test(b.name)) return matC('#7a5636'); if (/Krone/.test(b.name)) return matC('#4fa85a', .5);
  if (b.name.startsWith('SlingPoller')) return matC('#e9e2cf', .4);
  if (b.name.startsWith('Solenoid') || b.name === 'Drachenschluessel') return matC('#c8c8c8', .3, .8);
  const [r, g, u] = b.color; if (r === 160 && g === 160) return matC('#6d7a7c', .6);
  return matC(`rgb(${r},${g},${u})`, .5);
}
function matC(c, r = .62, m = 0) { const k = c+r+m; if (!cache.has(k)) cache.set(k, mat(new T.Color(c), r, m)); return cache.get(k); }
const gummi = matC('#d8402c', .7);
function schlauch(pts, r = P.SCHNUR) { const cv = new T.CurvePath(); for (let i = 0; i < pts.length; i++) { const u = pts[i], v = pts[(i+1)%pts.length]; if (u.distanceTo(v) > .02) cv.add(new T.LineCurve3(u, v)); } const m = new T.Mesh(new T.TubeGeometry(cv, 110, r, 10, true), gummi); m.castShadow = true; return m; }
function fingerGummi(f, sr = f.sr ? P.DEFAULTS.flGummi/2 : P.SCHNUR) { // Ring in der Kerbe des Fingers, dreht sich mit
  const h = Math.hypot(f.tx-f.px, f.tz-f.pz), w = Math.atan2(-(f.tz-f.pz), f.tx-f.px), c = Math.cos(w), s = Math.sin(w), R1 = f.g1+sr, R2 = f.g2+sr, q = Math.acos((R1-R2)/h), pts = [];
  const add = (u0, r, a) => { const u = u0+r*Math.cos(a), v = r*Math.sin(a); pts.push(new T.Vector3(u*c-v*s, f.yc, -(u*s+v*c))); };
  for (let i = 0; i <= 10; i++) add(h, R2, -q+2*q*i/10); for (let i = 0; i <= 14; i++) add(0, R1, q+(2*Math.PI-2*q)*i/14); return schlauch(pts, sr); }
const nurIst = new T.Group(), nurUm = new T.Group(); scene.add(nurUm);
const teil = (g, m) => { const q = new T.Mesh(g, m); q.castShadow = q.receiveShadow = true; return q; };
const rund = b => { const k = new Map(), pos = [], idx = []; for (const i of b.idx) { const x = b.pos[3*i], y = b.pos[3*i+1], z = b.pos[3*i+2], s = `${Math.round(x*200)},${Math.round(y*200)},${Math.round(z*200)}`; let j = k.get(s); if (j === undefined) { k.set(s, j = pos.length/3); pos.push(x, y, z); } idx.push(j); } const o = []; for (let i = 0; i < idx.length; i += 3) if (idx[i] !== idx[i+1] && idx[i+1] !== idx[i+2] && idx[i] !== idx[i+2]) o.push(idx[i], idx[i+1], idx[i+2]); return normals({ pos }, o); };
const flach = b => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(b.pos, 3)); g.setIndex(new T.BufferAttribute(b.idx, 1)); const n = g.toNonIndexed(); n.computeVertexNormals(); return n; };
const neuMat = [], groups = new Map(), arrows = {}, finger = {}; let pin, kreuz, kasten = [], schienen = [];
function put(m, g) { let l = groups.get(m); if (!l) groups.set(m, l = []); l.push(g); }
for (const b of bodies) {
  if (b.path.startsWith('Kugel:') || /^(Leaf)/.test(b.name)) continue;
  if (b.path.startsWith('Brett')) { // Oberseite trägt das Artwork
    const top = [], rest = []; for (let i = 0; i < b.idx.length; i += 3) { const a = b.idx[i], c = b.idx[i+1], d = b.idx[i+2]; (Math.min(b.pos[3*a+1], b.pos[3*c+1], b.pos[3*d+1]) > 9.95 ? top : rest).push(a, c, d); }
    const g = normals(b, top), n = g.attributes.position.count, uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { uv[2*i] = (g.attributes.position.getX(i) - 100) / 250; uv[2*i+1] = 1 - (g.attributes.position.getZ(i) + 450) / 500; }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2)); put(boardMat, g); if (!b.name.startsWith('Licht')) put(matC('#f4f2ec'), normals(b, rest));
    const m = b.name.match(/^Licht Pfeil (.)/); if (m) { const id = m[1], a = arrows[id] || (arrows[id] = new T.MeshBasicMaterial({ color:COL[id], transparent:true, opacity:0, depthWrite:false, blending:T.AdditiveBlending })), e = new T.Mesh(g.clone(), a); e.position.y = .08; scene.add(e); }
    continue;
  }
  const g = normals(b, b.idx), f = P.FL.find(f => f.body === b.name);
  if (f) { g.translate(-f.px, 0, -f.pz); const m = new T.Mesh(g, material(b)); m.position.set(f.px, 0, f.pz); m.castShadow = m.receiveShadow = true; finger[f.id] = m; scene.add(m); m.add(m.userData.gu = fingerGummi(f)); m.userData.f = f; continue; }
  if (b.path.startsWith('Ballstop') && b.name === 'Körper2') { pin = new T.Mesh(g, matC('#ff9a4a')); pin.castShadow = true; scene.add(pin); continue; }
  if (b.name === 'MBDrehDevider') { g.translate(-128.39, 0, 356.01); kreuz = new T.Mesh(g, matC('#ff9a4a')); kreuz.position.set(128.39, 0, -356.01); scene.add(kreuz); continue; }
  if (b.path.startsWith('Kasten')) { const m = new T.Mesh(g, b.path.includes('Topper') ? matC('#1b2324') : material(b)); m.receiveShadow = true; m.userData.topper = b.path.includes('Topper'); kasten.push(m); scene.add(m); continue; }
  if (/^(TempleBottom( \(1\))?|Tempel Sims)$/.test(b.name)) { nurIst.add(teil(g, stein)); const c = U.bodies.find(q => q.name === b.name); nurUm.add(teil(normals(c, c.idx), stein)); continue; }
  if (b.name === 'BahnhalterFingerlauf') { nurIst.add(teil(g, material(b))); continue; }
  if (/^Körper(12|14|55|85)$/.test(b.name)) { const c = U.bodies.find(q => q.name === b.name), m = material(b); schienen.push(teil(g, m), teil(normals(c, c.idx), m)); nurIst.add(schienen.at(-2)); nurUm.add(schienen.at(-1)); continue; }
  if (/^Körper(47|53|61)$/.test(b.name)) { const c = U.bodies.find(q => q.name === b.name), m = material(b); nurIst.add(teil(g, m)); nurUm.add(teil(normals(c, c.idx), m)); continue; }
  if (/^(Mittellauf|Bottom|LUL1|LUR2)$/.test(b.name)) { nurIst.add(teil(g, material(b))); const c = U.bodies.find(q => q.name === b.name), m = material(b).clone(); m.userData = { n:b.name.startsWith('LU') ? 'Balken' : b.name, c:m.color.clone() }; neuMat.push(m); nurUm.add(teil(b.name === 'Mittellauf' ? rund(c) : normals(c, c.idx), m)); continue; }
  put(material(b), g);
}
// Neue Teile in der Farbe des Teils, an das sie angebaut sind; "Zeigen" lässt sie leuchten
for (const b of U.neu) { const m = b.name === 'Schrauben' ? mat(new T.Color(0xd9dde0), .3, .85) : mat(new T.Color(`rgb(${b.color})`), .5); m.userData = { n:b.name, c:m.color.clone() }; neuMat.push(m); nurUm.add(teil(flach(b), m)); }
// Spinner: Gruppe im Tor-System (X Achse, Y Schussrichtung, Z hoch)
const spinG = new T.Group(), rotor = new T.Group(); { const l = TOR.lage, w = l.phi*Math.PI/180, c = Math.cos(w), s = Math.sin(w), m = new T.Matrix4().makeBasis(new T.Vector3(c, 0, -s), new T.Vector3(-s, 0, -c), new T.Vector3(0, 1, 0)); m.setPosition(l.L[0]+c*l.x0, l.L[1], l.L[2]-s*l.x0); spinG.applyMatrix4(m);
  const t = (n, q) => { const b = TOR.teile[n]; return teil(normals(b, b.idx), q); }; rotor.add(t('fluegel', matC('#1fa7b8', .38)), t('stift', matC('#2b2f31', .4, .7)), t('achse', matC('#e8e4d8', .4))); spinG.add(rotor, t('buchsen', matC('#f6f4ee', .35))); nurUm.add(spinG); }
const statics = [];
for (const [m, l] of groups) { const n = l.reduce((s, g) => s + g.attributes.position.count, 0), g = new T.BufferGeometry(), uv = m === boardMat;
  for (const [k, s] of uv ? [['position', 3], ['normal', 3], ['uv', 2]] : [['position', 3], ['normal', 3]]) { const a = new Float32Array(n * s); let o = 0; for (const q of l) { a.set(q.attributes[k].array, o); o += q.attributes[k].array.length; } g.setAttribute(k, new T.BufferAttribute(a, s)); }
  const me = new T.Mesh(g, m); me.castShadow = m !== boardMat; me.receiveShadow = true; statics.push(me); scene.add(me); }
// Gummis
function ring(pts, r, y, ziel = scene) { const c = pts.reduce((s, p) => [s[0]+p[0]/pts.length, s[1]+p[1]/pts.length], [0, 0]); const q = [...pts].sort((a, b) => Math.atan2(a[1]-c[1], a[0]-c[0]) - Math.atan2(b[1]-c[1], b[0]-c[0])), out = [];
  for (let i = 0; i < q.length; i++) { const p = q[i], a = q[(i+q.length-1)%q.length], b = q[(i+1)%q.length], n = (u, v) => Math.atan2(-(v[0]-u[0]), v[1]-u[1]); let a0 = n(a, p), a1 = n(p, b); while (a1 < a0) a1 += 2*Math.PI; for (let k = 0; k <= 5; k++) { const w = a0+(a1-a0)*k/5; out.push(new T.Vector3(p[0]+r*Math.cos(w), y, p[1]+r*Math.sin(w))); } }
  ziel.add(schlauch(out)); }
ring(P.BANDS.filter(b => b.side === 'L').map(b => b.a), P.KERBE+P.SCHNUR, 19); ring(P.BANDS.filter(b => b.side === 'R').map(b => b.a), P.KERBE+P.SCHNUR, 19);
P.BANDS.filter(b => b.side === 'T').forEach((b, i) => ring([b.a, b.b], P.KERBE+P.SCHNUR, 58.7));
function deckel(x, z) { const g = new T.CircleGeometry(1.7, 24).rotateX(-Math.PI/2).translate(x, 10.03, z), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i)-100)/250, 1-(p.getZ(i)+450)/500); const m = new T.Mesh(g, boardMat); m.receiveShadow = true; nurUm.add(m); } // altes Loch eines versetzten Pollers
const pollerGeo = new T.LatheGeometry([[0,0],[3,0],[3,6.6],[2.7,7.2],[2.7,11],[3,11.6],[3,13.6],[2.6,14],[0,14]].map(q => new T.Vector2(...q)), 28), ringGeo = new T.TorusGeometry(P.KERBE+P.SCHNUR, P.SCHNUR, 10, 36);
for (const [welt, ziel] of [[W1, nurUm]]) { const hp = welt.hp, verbunden = new Set(welt.bands.filter(b => b.side === 'P' && !b.post).flatMap(b => [b.a, b.b].map(String)));
  for (const k in hp) { const [x, z] = hp[k], m = teil(pollerGeo, matC('#e9e2cf', .4)); m.position.set(x, 10, z); ziel.add(m); if (ziel === nurUm && String(hp[k]) !== String(P.HP[k])) deckel(...P.HP[k]); if (!verbunden.has(String(hp[k]))) { const g = teil(ringGeo, gummi); g.position.set(x, 19, z); g.rotation.x = Math.PI/2; ziel.add(g); } }
  welt.bands.filter(b => b.side === 'P' && !b.post).forEach(b => ring([b.a, b.b], P.KERBE+P.SCHNUR, 19, ziel)); }

const ballMat = new T.MeshStandardMaterial({ color:0xffffff, metalness:1, roughness:.08, envMapIntensity:3.2 }), ballGeo = new T.SphereGeometry(P.R, 40, 28), ballMeshes = [];
const TR = 420, trail = new T.Line(new T.BufferGeometry(), new T.LineBasicMaterial({ color:0x63e2d6, transparent:true, opacity:.75 })); trail.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(TR*3), 3)); trail.frustumCulled = false; scene.add(trail); let tn = 0;
const aim = new T.ArrowHelper(new T.Vector3(1, 0, 0), new T.Vector3(), 30, 0xff9a4a, 8, 6); aim.visible = false; scene.add(aim);
const mark = new T.Mesh(new T.TorusGeometry(13, 1.1, 10, 48), new T.MeshBasicMaterial({ color:0xff5d73 })); mark.rotation.x = Math.PI/2; mark.visible = false; scene.add(mark);

const set = { ...P.DEFAULTS };
function dicke() { for (const id of ['L', 'R']) { const m = finger[id], g = fingerGummi(m.userData.f, set.flGummi/2); m.remove(m.userData.gu); m.userData.gu.geometry.dispose(); m.add(m.userData.gu = g); } }
dicke();

// ---------- Spiel ----------
const sim = new P.Sim(W, set); sim.S.ballstop = set.ballstopZeit > 0; const auto = new P.Auto(sim); let autoOn = true, slow = 1, waitNew = 0, waitLaunch = 0, got = new Set(), flash = {}, party = 0, view = 'spieler', demo = null;
$('#wort').innerHTML = [...'DRACHEN'].map(c => `<b data-c="${c}">${c}</b>`).join('');
const drawWort = () => $$('#wort b').forEach(b => b.classList.toggle('on', got.has(b.dataset.c)));
let mt; function msg(t, ms = 2200) { const m = $('#msg'); m.textContent = t; m.classList.add('on'); clearTimeout(mt); mt = setTimeout(() => m.classList.remove('on'), ms); }
function press(b, v) { b.setAttribute('aria-pressed', v); }
function setAuto(v) { autoOn = v; press($('#bAuto'), v); for (const k of ['L','R','O','T']) sim.keys[k] = false; if (v && inLane()) waitLaunch = .4; }
const inLane = () => sim.balls.some(b => b.p[0] > 318 && b.p[2] > -45 && b.p[1] < 30);
function launch() { demo = null; if (!sim.balls.length) sim.newBall(); else if (!inLane()) { if (sim.balls.length < 4 && !autoOn) { sim.newBall(); msg(L('New ball is ready', 'Neue Kugel liegt bereit')); } return; } waitLaunch = 0; sim.launch(); }
function shake() { for (const b of sim.balls) if (b.p[2] < -50 || b.p[0] < 318) { b.v[0] += (Math.random()-.5)*260; b.v[2] -= 60+Math.random()*120; b.v[1] += 40; b.slow = 0; } }
sim.newBall(); waitLaunch = 1.2;
function events() { for (const e of sim.events) {
  if (e.type === 'shot') { const c = e.x[0]; flash[c] = 1.2; if (!demo) { msg(NAMES[e.x], 1300); if (!got.has(c)) { got.add(c); drawWort(); if (got.size === 7) { party = 3; msg(L('D-R-A-C-H-E-N complete!', 'D-R-A-C-H-E-N komplett!'), 3000); setTimeout(() => { got.clear(); drawWort(); }, 3000); } } } }
  else if (e.type === 'drain' || e.type === 'lost') { if (!sim.balls.length) waitNew = .7; if (e.type === 'lost') msg(L('Ball out of play at ', 'Kugel aus dem Spiel bei ')+`${e.x.map(v => Math.round(v)).join(' / ')}`, 3500); }
  else if (e.type === 'stuck') { msg(L('Ball is stuck. ', 'Kugel hängt. ') + (autoOn ? L('Giving it a nudge.', 'Ich rüttle kurz.') : L('Nudge with ↑.', 'Mit ↑ rütteln.')), 3200); mark.position.set(e.x[0], e.x[1]+1, e.x[2]); mark.visible = true; if (demo) e.b.slow = -1e9; else { e.b.slow = 0; if (autoOn) { e.b.haengt = (e.b.haengt||0)+1; if (e.b.haengt > 3) { sim.balls.splice(sim.balls.indexOf(e.b), 1); waitNew = .5; } else setTimeout(shake, 1200); } } }
  else if (e.type === 'lock') msg(L('Ball locked', 'Kugel im Ball-Lock'), 1300); else if (e.type === 'lockfrei') kreuzZiel += Math.PI/2; } sim.events.length = 0; }
let kreuzZiel = 0, spinZ = 0, spinT;

const K = { ArrowLeft:'left', KeyA:'left', ShiftLeft:'left', ArrowRight:'right', KeyD:'right', ShiftRight:'right' };
addEventListener('keydown', e => { if (/^(INPUT|SELECT)$/.test(e.target.tagName) && e.code.startsWith('Arrow')) return; const k = K[e.code]; if (k) { if (autoOn) setAuto(false); sim.keys[k] = true; e.preventDefault(); } else if (e.code === 'Space') { if (e.target.tagName === 'BUTTON') e.target.blur(); if (!e.repeat) { if (autoOn) setAuto(false); launch(); } e.preventDefault(); } else if (e.code === 'ArrowUp') { if (!e.repeat) shake(); e.preventDefault(); } });
addEventListener('keyup', e => { const k = K[e.code]; if (k) sim.keys[k] = false; if (e.code === 'Space') e.preventDefault(); }); addEventListener('blur', () => { sim.keys.left = sim.keys.right = false; });
$('#bLaunch').onclick = () => { if (autoOn) setAuto(false); launch(); }; $('#bAuto').onclick = () => setAuto(!autoOn);
const placing = false;

// ---------- Kamera ----------
const cam = new T.PerspectiveCamera(30, 1, 5, 4000), ctl = new OrbitControls(cam, R.domElement); ctl.enabled = false; ctl.enableDamping = true; ctl.maxPolarAngle = 1.5; ctl.addEventListener('start', () => {});
const goal = { p:new T.Vector3(), t:new T.Vector3() }, tgt = new T.Vector3(225, 10, -200); let first = true, focus = null;
const BOX = []; for (const x of [90, 360]) for (const [y, z] of [[45, 62], [10, 62], [10, -440], [112, -448]]) BOX.push(new T.Vector3(x, y, z));
function fit(dir, up) { // Abstand so, dass der Flipper ins Bild passt
  const w = stage.clientWidth, h = stage.clientHeight, c = new T.PerspectiveCamera(30, w/h, 5, 5000); c.up.copy(up); let t = new T.Vector3(225, 10, -200), d = 1100; const v = new T.Vector3(), topM = w < 700 ? .72 : .97, botM = w < 700 ? -.42 : -.8;
  for (let it = 0; it < 26; it++) { c.position.copy(t).addScaledVector(dir, d); c.lookAt(t); c.updateMatrixWorld(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const q of BOX) { v.copy(q).project(c); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const s = Math.max((x1-x0)/1.9, (y1-y0)/(topM-botM)); d *= 1+(s-1)*.7; const cy = (y0+y1)/2-(topM+botM)/2, cx = (x0+x1)/2, hh = Math.tan(Math.PI/12)*d, e = c.matrixWorld.elements; t.x += (e[0]*cx*w/h+e[4]*cy)*hh*.6; t.y += (e[1]*cx*w/h+e[5]*cy)*hh*.6; t.z += (e[2]*cx*w/h+e[6]*cy)*hh*.6; }
  return { p:c.position.clone(), t };
}
let V = {}; function layout() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; R.setPixelRatio(Math.min(devicePixelRatio, quality)); R.setSize(w, h, false); cam.aspect = w/h; cam.updateProjectionMatrix(); V = { spieler:fit(new T.Vector3(0, .83, .56).normalize(), new T.Vector3(0, 1, 0)), oben:fit(new T.Vector3(0, 1, .02).normalize(), new T.Vector3(0, 0, -1)) }; }
let quality = 2; new ResizeObserver(layout).observe(stage); layout();
const laub = v => { for (const m of schienen) m.visible = v; for (const m of statics) if ([matC('#7a5636'), matC('#4fa85a', .5), matC('rgb(129,67,252)', .5), matC('rgb(5,128,1)', .5)].includes(m.material)) m.visible = v; };
function setView(v) { for (const m of neuMat) m.color.copy(m.userData.c); view = v; focus = null; laub(true); $$('#views button').forEach(b => press(b, b.dataset.v === v)); ctl.enabled = v === 'frei' && !placing; if (v === 'frei') { ctl.target.copy(tgt); ctl.update(); } kasten.forEach(m => { if (m.userData.topper) m.visible = v !== 'oben'; }); }
$('#views').onclick = e => { const b = e.target.closest('button'); if (b) { mark.visible = false; setView(b.dataset.v); } };
function camera(dt) {
  if (view === 'frei' && !focus) { ctl.update(); return; }
  if (focus) { goal.p.set(...focus.p); goal.t.set(...focus.t); } else if (view === 'kugel' && sim.balls[0]) { const b = sim.balls[0].p; goal.t.set(b[0], b[1], b[2]-25); goal.p.set(b[0]*.75+225*.25, b[1]+135, b[2]+150); } else { const q = V[view] || V.spieler; goal.p.copy(q.p); goal.t.copy(q.t); }
  const k = first ? 1 : 1-Math.exp(-dt*(view === 'kugel' ? 6 : 4)); first = false; cam.position.lerp(goal.p, k); tgt.lerp(goal.t, k); cam.up.set(0, 1, 0); cam.lookAt(tgt);
}

// ---------- Zeiger: Flipper am Handy, Kugel setzen ----------
const ray = new T.Raycaster(), touch = new Map(); let drag = null;
const ndc = e => { const r = stage.getBoundingClientRect(); return new T.Vector2((e.clientX-r.left)/r.width*2-1, 1-(e.clientY-r.top)/r.height*2); };
R.domElement.addEventListener('pointerdown', e => {
  if (placing) { ray.setFromCamera(ndc(e), cam); const h = ray.intersectObjects(statics, false).find(h => h.point.z > -455 && h.point.y > 5); if (h) { drag = { o:h.point.clone().add(new T.Vector3(0, P.R+.3, 0)), v:new T.Vector3() }; aim.position.copy(drag.o); R.domElement.setPointerCapture(e.pointerId); } return; }
  if (view === 'frei') return; const s = e.clientX < stage.getBoundingClientRect().left+stage.clientWidth/2 ? 'left' : 'right'; if (autoOn && e.pointerType !== 'mouse') setAuto(false); if (e.pointerType !== 'mouse' || !autoOn) { sim.keys[s] = true; touch.set(e.pointerId, s); } });
R.domElement.addEventListener('pointermove', e => { if (!drag) return; ray.setFromCamera(ndc(e), cam); const q = new T.Vector3(); if (ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -drag.o.y), q)) { drag.v.subVectors(q, drag.o); const l = drag.v.length(); aim.visible = l > 6; if (l > 6) { aim.setDirection(drag.v.clone().normalize()); aim.setLength(l, 9, 6); msg(L((l*.015).toFixed(1), (l*.015).toFixed(1).replace('.', ','))+' m/s', 900); } } });
const up = e => { if (drag) { demo = null; mark.visible = false; const v = drag.v.length() > 6 ? drag.v.multiplyScalar(15) : new T.Vector3(); sim.balls.length = 0; tn = 0; sim.addBall(drag.o.x, drag.o.y, drag.o.z, v.x, 0, v.z); drag = null; aim.visible = false; return; } const s = touch.get(e.pointerId); if (s) { sim.keys[s] = false; touch.delete(e.pointerId); } };
R.domElement.addEventListener('pointerup', up); R.domElement.addEventListener('pointercancel', up);

// ---------- Schleife ----------
let last = 0, slowF = 0, frames = 0;
function advance(dt) {
  const n = Math.round(dt*slow/P.DT);
  for (let i = 0; i < n; i++) { if (autoOn && i%4 === 0) auto.step(); sim.step(); if (i%20 === 0 && sim.balls[0]) { const a = trail.geometry.attributes.position.array, p = sim.balls[0].p; if (tn < TR) { a.set(p, tn*3); tn++; } else { a.copyWithin(0, 3); a.set(p, (TR-1)*3); } } }
  events();
  if (autoOn && !demo && waitLaunch <= 0 && inLane()) waitLaunch = .7;
  if (!demo) { if (waitNew > 0 && (waitNew -= dt) <= 0) { mark.visible = false; tn = 0; sim.newBall(); if (autoOn) waitLaunch = .5; } if (waitLaunch > 0 && (waitLaunch -= dt) <= 0) sim.launch(); }
}
function draw(dt) {
  while (ballMeshes.length < sim.balls.length) { const m = new T.Mesh(ballGeo, ballMat); m.castShadow = true; scene.add(m); ballMeshes.push(m); }
  ballMeshes.forEach((m, i) => { const b = sim.balls[i]; m.visible = !!b; if (b) m.position.set(...b.p); });
  for (const f of sim.fl) finger[f.id].rotation.y = f.dir*f.a;
  if (sim.spin) { rotor.rotation.x = sim.spin.th; if (sim.spin.n !== spinZ) { spinZ = sim.spin.n; $('#spin b').textContent = spinZ; $('#spin').classList.add('on'); clearTimeout(spinT); spinT = setTimeout(() => $('#spin').classList.remove('on'), 900); } }
  pin.position.y = -6.8*(1-sim.stop.h); kreuz.rotation.y += (kreuzZiel-kreuz.rotation.y)*Math.min(1, dt*8); if (party > 0) party -= dt;
  const t = performance.now()/1000; for (const c in arrows) { flash[c] = Math.max(0, (flash[c]||0)-dt); arrows[c].opacity = party > 0 ? .5+.5*Math.sin(t*22+c.charCodeAt(0)) : flash[c] > 0 ? (Math.sin(t*38) > 0 ? .9 : .15) : got.has(c) ? .55 : .1+.1*Math.sin(t*3+c.charCodeAt(0)); }
  trail.geometry.setDrawRange(0, tn); trail.geometry.attributes.position.needsUpdate = true; if (mark.visible) mark.scale.setScalar(1+.12*Math.sin(t*5));
  camera(dt); R.render(scene, cam);
}
function loop(now) { requestAnimationFrame(loop); const dt = Math.min(.05, (now-last)/1000 || .016); last = now; if (window.HALT) return; advance(dt); draw(dt);
  if (++frames > 40) { slowF = slowF*.96+dt*.04; if (slowF > .03 && quality > 1) { quality = 1; layout(); slowF = .02; frames = 0; } else if (slowF > .034 && R.shadowMap.autoUpdate) { R.shadowMap.autoUpdate = false; frames = 0; } } }
$('#load').remove(); parent !== window && parent.postMessage('drachenlicht-bereit', '*'); window.DL = { look:(p,t)=>{ cam.position.set(...p); cam.up.set(0,1,0); cam.lookAt(...t); R.render(scene,cam); }, hide:()=>{ laub(false); }, focus:f => { focus = f; }, sim, advance, draw, T, scene, R, setView, setAuto, launch, cam }; requestAnimationFrame(loop);
