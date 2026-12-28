/* Drachenlicht – Kugelphysik auf der echten Fusion-Geometrie.
   Einheiten: mm, s, g. Achsen wie in Fusion: x rechts, y vom Brett weg, z zum Spieler.
   Läuft unverändert im Browser und in Node (Schuss-Analyse). */
(function (root) {
'use strict';
const R = 7, MASS = 11.28, G = 9810, DT = 1 / 4000;

// ---------- Geometrie ----------
function parseGeo(ab) {
  const n = new Uint32Array(ab, 0, 1)[0];
  const M = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, n)));
  let o = 4 + n, io = o + M.reduce((s, m) => s + m[2] * 6, 0);
  return M.map(m => {
    const nv = m[2], nt = m[3];
    const q = new Uint16Array(ab.slice(o, o + nv * 6)); o += nv * 6;
    const p = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) { p[3*i] = q[i]/50; p[3*i+1] = q[nv+i]/50 - 200; p[3*i+2] = q[2*nv+i]/50 - 600; }
    const ix = new Uint16Array(ab.slice(io, io + nt * 6)); io += nt * 6;
    return { path: m[0], name: m[1], color: m[4], pos: p, idx: ix };
  });
}
// Werkstoffe: [Stoßzahl, Reibung]
const MAT = { brett: [0.6, 0.136], druck: [0.73, 0.1], duenn: [0.45, 0.136], gummi: [0.72, 0.5], metall: [0.5, 0.15] };
function matOf(b) {
  if (b.name.startsWith('SlingPoller')) return 'gummi';
  if (b.path.startsWith('Brett')) return 'brett';
  if (b.name.startsWith('Solenoid')) return 'metall';
  return 'druck';
}
function collides(b) {
  return !/^(Kasten|Kugel:)/.test(b.path) && !/^(FingerR|shotarm|Leaf|Kugel|Krone|Baum 2 Krone)/.test(b.name) && !(b.path.startsWith('Ballstop') && b.name === 'Körper2');
}

// ---------- Umbau ----------
function prisma(name, poly, y0, y1, color) {
  const n=poly.length, pos=[], idx=[]; for (const y of [y0,y1]) for (const [x,z] of poly) pos.push(x,y,z);
  const a=poly.reduce((s,p,i)=>{const q=poly[(i+1)%n];return s+p[0]*q[1]-q[0]*p[1];},0)>0, t=(i,j,k)=>a?idx.push(i,j,k):idx.push(i,k,j);
  for (let i=1;i<n-1;i++) { t(0,i,i+1); t(n,n+i+1,n+i); } for (let i=0;i<n;i++) { const j=(i+1)%n; t(i,n+i,n+j); t(i,n+j,j); }
  return { path:'Umbau', name, color, pos:new Float32Array(pos), idx:Uint16Array.from(idx) };
}
// Bogenstück: verlängert eine Bahnwand ab p mit Startwinkel w0 (zur z-Achse, + nach rechts) bis w1; Wandstärke d auf der Seite s
function bogen(name, p, w0, w1, rad, gerade, d, s, y0, y1, color) {
  const g=Math.PI/180, n=8, L=[]; let x=p[0], z=p[1], w=w0*g; const st=(w1-w0)*g/n, len=Math.abs(rad*st);
  L.push([x,z,w]); for (let i=0;i<n;i++) { x+=Math.sin(w+st/2)*len; z+=Math.cos(w+st/2)*len; w+=st; L.push([x,z,w]); }
  if (gerade>0) { x+=Math.sin(w)*gerade; z+=Math.cos(w)*gerade; L.push([x,z,w]); }
  const out=[]; for (let i=0;i+1<L.length;i++) { const [ax,az,aw]=L[i], [bx,bz,bw]=L[i+1]; out.push(prisma(name, [[ax,az],[bx,bz],[bx-s*Math.cos(bw)*d,bz+s*Math.sin(bw)*d],[ax-s*Math.cos(aw)*d,az+s*Math.sin(aw)*d]], y0, y1, color)); }
  return { teile:out, ende:L[L.length-1], linie:L };
}
// konvexes Prisma aus einem Netz ausschneiden (Dreiecke werden an den Ebenen geteilt)
function schneide(b, poly, y0, y1) {
  const n=poly.length, ar=poly.reduce((s,p,i)=>{const q=poly[(i+1)%n];return s+p[0]*q[1]-q[0]*p[1];},0)>0?1:-1;
  const E=poly.map((p,i)=>{const q=poly[(i+1)%n],dx=q[0]-p[0],dz=q[1]-p[1],l=Math.hypot(dx,dz);return v=>ar*(-(v[0]-p[0])*dz+(v[2]-p[1])*dx)/l;}); E.push(v=>v[1]-y0, v=>y1-v[1]);
  const pos=[], put=T=>{for(let i=1;i+1<T.length;i++)pos.push(...T[0],...T[i],...T[i+1]);}, p=b.pos;
  for (let i=0;i<b.idx.length;i+=3) { let T=[0,1,2].map(k=>{const v=b.idx[i+k]*3;return [p[v],p[v+1],p[v+2]];});
    if (E.some(f=>T.every(v=>f(v)<=0))) { put(T); continue; }
    for (const f of E) { const inn=[], aus=[]; for (let k=0;k<T.length;k++) { const a=T[k], c=T[(k+1)%T.length], fa=f(a), fc=f(c); (fa>=0?inn:aus).push(a); if (fa*fc<0) { const t=fa/(fa-fc), m=a.map((q,j)=>q+(c[j]-q)*t); inn.push(m); aus.push(m); } } if (aus.length>2) put(aus); T=inn; if (T.length<3) break; } }
  const nt=pos.length/9, idx=nt*3<65536?new Uint16Array(nt*3):new Uint32Array(nt*3); for (let i=0;i<idx.length;i++) idx[i]=i; return { ...b, pos:new Float32Array(pos), idx };
}
const STEIN=[90,90,90], BLAU=[73,128,255], BRAUN=[129,83,45];
const UMBAU = { wL:36, rL:60, gL:2, wR:36, rR:50, gR:0, nase:[313.5,-288], stumpf:1.2, fase:9 };
// Tempel mit eingebautem Spinner (in Python aus dem Fusion-Netz geschnitten)
function parseTor(ab) { const n=new Uint32Array(ab,0,1)[0], h=JSON.parse(new TextDecoder().decode(new Uint8Array(ab,4,n))); let o=4+n; const t={};
  for (const [k,nv,ni] of h.teile) { const pos=new Float32Array(ab.slice(o,o+nv*12)); o+=nv*12; const idx=new Uint32Array(ab.slice(o,o+ni*12)); o+=ni*12; t[k]={ path:'Tempel:1', name:k, color:STEIN, pos, idx }; } return { teile:t, lage:h.lage }; }
function umbau(bodies, u) {
  u = Object.assign({}, UMBAU, u); const hp = Object.assign({}, HP), neu = []; let B = bodies.slice();
  if (u.tor) { for (const k of ['dr1','dr2']) delete hp[k]; hp.c2=[255.4,-329.6]; const t=u.tor.teile, neuT=(b,q)=>({ path:b.path, name:b.name, color:b.color, pos:q.pos, idx:q.idx });
    const wie={ 'TempleBottom (1)':t.tempel, Mittellauf:t.Mittellauf, TempleBottom:t.TempleBottom, Bottom:t.Bottom, LUL1:t.LUL1, LUR2:t.LUR2, 'Körper12':t['Körper12'], 'Körper14':t['Körper14'], 'Körper55':t['Körper55'], 'Körper85':t['Körper85'], 'Körper61':t['Körper61'], 'Körper53':t['Körper53'], 'Körper47':t['Körper47'], 'Tempel Sims':t['Tempel Sims'] }; B=B.filter(b=>b.name!=='BahnhalterFingerlauf').map(b=>wie[b.name]?neuT(b,wie[b.name]):b); neu.push({ path:'Umbau', name:'Schrauben', color:[190,195,200], pos:t.Schrauben.pos, idx:t.Schrauben.idx }, { path:'Umbau', name:'Huelsen', color:[232,232,228], pos:t.Huelsen.pos, idx:t.Huelsen.idx }); }
  else if (u.wL) { const b=bogen('Auslauf links', [130.35,-193.0], 15.2, u.wL, u.rL, u.gL, 3, 1, 10, 26, STEIN); neu.push(...b.teile); const [x,z,w]=b.ende, q=u.pL||0.4, v=u.vL===undefined?1.5:u.vL; hp.tempL=[x+Math.sin(w)*v-Math.cos(w)*(4.7+q), z+Math.cos(w)*v+Math.sin(w)*(4.7+q)]; u.tempL=hp.tempL; }
  if (u.wR) { const b=bogen('Auslauf rechts', [327.5,-262.9], -19.5, -u.wR, u.rR, u.gR, 3, -1, 10, 23.6, BLAU); neu.push(...b.teile); u.endeR=b.ende; }
  // Nase an der Trennwand Ball-Stop / Orbit, ersetzt den Gummipoller davor
  if (u.nase) { delete hp.en; const [x,z]=u.nase, k=u.stumpf; neu.push(prisma('Nase Ball-Stop', [[x-k,z],[x+k,z],[319.4,-302.5],[313.6,-302.5]], 10, 24.05, BLAU)); }
  // Anschrägung an der Stirn der Rampenwand (Bahn-Seite)
  if (u.fase) { const [ax,az]=[286.3,-293.6], cz=-293.6-u.fase, cx=288.45+0.167*u.fase; B=B.map(b=>b.name==='Mittellauf'?schneide(b,[[ax,-292.9],[ax,az],[cx,cz],[295,cz],[295,-292.9]],9.9,40):b);
    const l=Math.hypot(cx-ax,cz-az), nx=(cz-az)/l*0.7, nz=-(cx-ax)/l*0.7; neu.push(prisma('Schräge Rampenwand', [[ax,az],[cx,cz],[cx+nx,cz+nz],[ax+nx,az+nz]], 10, 26, BRAUN)); }
  // Leitnase an der Ecke der Tempelrampe, ersetzt den Gummipoller davor
  if (u.leit) { delete hp.c1; const [x,z]=u.leit; neu.push(prisma('Nase Tempelrampe', [[x-.5,z-1.2],[x+.7,z+1],[242.3,-356.4],[238.6,-362.4],[234.3,-363.2]], 10, 24, BRAUN)); }
  if (u.c2===null) delete hp.c2; else if (u.c2) hp.c2=u.c2;
  if (u.lippe) { const [x,z]=u.lippe; neu.push(prisma('Lippe Tempelrampe', [[x-.6,z-.6],[255.6,-336.2],[257.2,-333.7],[x+.6,z+1.2]], 10, 24, BRAUN)); }
  return { bodies:B.concat(neu), hp, neu, u, spin:u.tor&&u.tor.lage };
}
class World {
  constructor(bodies, fix, hp, spin) {
    this.spin = spin || null;
    this.hp = hp || HP; this.bands = hp ? makeBands(hp) : BANDS;
    const P = [], mats = [], own = []; this.bodies = bodies;
    bodies.forEach((b, bi) => {
      if (!collides(b)) return;
      const m = b.name==='Mittellauf' ? MAT.duenn : MAT[matOf(b)]; // die Rampenhauben sind dünnwandig und federn weniger zurück
      for (let i = 0; i < b.idx.length; i += 3) {
        const a = b.idx[i]*3, c = b.idx[i+1]*3, d = b.idx[i+2]*3, p = b.pos;
        if (Math.max(p[a+1], p[c+1], p[d+1]) < -62) continue;
        P.push(p[a],p[a+1],p[a+2],p[c],p[c+1],p[c+2],p[d],p[d+1],p[d+2]); mats.push(m); own.push(bi);
      }
    });
    this.schiene = new Set(); bodies.forEach((b, i) => { if (/^Körper(12|14|55|85)$/.test(b.name)) this.schiene.add(i); }); this.trim = bodies.findIndex(b => b.name==='Mittellauf'); /* am echten Flipper klemmt unter der großen Bahn nichts */ this.dev = bodies.findIndex(b => b.name==='MBDrehDevider'); this.T = new Float64Array(P); this.mats = mats; this.own = own; this.nt = mats.length;
    // grobes Raster (8 mm), feine Zellen (4 mm) werden beim ersten Besuch gefüllt
    this.o = [92, -70, -505]; this.cs = 8; this.nc = [34, 26, 72];
    this.coarse = new Map(); const cs = this.cs, o = this.o, nc = this.nc;
    for (let t = 0; t < this.nt; t++) {
      const lo = [], hi = [];
      for (let k = 0; k < 3; k++) {
        const a = P[9*t+k], b = P[9*t+3+k], c = P[9*t+6+k];
        lo[k] = Math.max(0, Math.floor((Math.min(a,b,c) - o[k]) / cs)); hi[k] = Math.min(nc[k]-1, Math.floor((Math.max(a,b,c) - o[k]) / cs));
      }
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
        const key = x + nc[0]*(y + nc[1]*z); let l = this.coarse.get(key); if (!l) this.coarse.set(key, l = []); l.push(t);
      }
    }
    this.fine = new Array(68*52*144); this.cp = [0,0,0]; this.stamp = new Int32Array(this.nt); this.st = 0;
  }
  closest(t, px, py, pz) { // nächster Punkt auf Dreieck t -> this.cp, Rückgabe Abstand²
    const T = this.T, i = t*9, ax=T[i],ay=T[i+1],az=T[i+2],bx=T[i+3],by=T[i+4],bz=T[i+5],cx=T[i+6],cy=T[i+7],cz=T[i+8];
    const abx=bx-ax,aby=by-ay,abz=bz-az,acx=cx-ax,acy=cy-ay,acz=cz-az,apx=px-ax,apy=py-ay,apz=pz-az;
    const d1=abx*apx+aby*apy+abz*apz,d2=acx*apx+acy*apy+acz*apz; let x,y,z;
    const bpx=px-bx,bpy=py-by,bpz=pz-bz,d3=abx*bpx+aby*bpy+abz*bpz,d4=acx*bpx+acy*bpy+acz*bpz;
    const cpx=px-cx,cpy=py-cy,cpz=pz-cz,d5=abx*cpx+aby*cpy+abz*cpz,d6=acx*cpx+acy*cpy+acz*cpz;
    const vc=d1*d4-d3*d2,vb=d5*d2-d1*d6,va=d3*d6-d5*d4;
    if (d1<=0&&d2<=0){x=ax;y=ay;z=az;} else if (d3>=0&&d4<=d3){x=bx;y=by;z=bz;}
    else if (vc<=0&&d1>=0&&d3<=0){const v=d1/(d1-d3);x=ax+v*abx;y=ay+v*aby;z=az+v*abz;}
    else if (d6>=0&&d5<=d6){x=cx;y=cy;z=cz;}
    else if (vb<=0&&d2>=0&&d6<=0){const w=d2/(d2-d6);x=ax+w*acx;y=ay+w*acy;z=az+w*acz;}
    else if (va<=0&&d4-d3>=0&&d5-d6>=0){const w=(d4-d3)/((d4-d3)+(d5-d6));x=bx+w*(cx-bx);y=by+w*(cy-by);z=bz+w*(cz-bz);}
    else {const s=1/(va+vb+vc),v=vb*s,w=vc*s;x=ax+abx*v+acx*w;y=ay+aby*v+acy*w;z=az+abz*v+acz*w;}
    const c=this.cp;c[0]=x;c[1]=y;c[2]=z;return (px-x)**2+(py-y)**2+(pz-z)**2;
  }
  near(x, y, z) {
    const o = this.o, i = Math.floor((x-o[0])/4), j = Math.floor((y-o[1])/4), k = Math.floor((z-o[2])/4);
    if (i<0||j<0||k<0||i>=68||j>=52||k>=144) return [];
    const key = i + 68*(j + 52*k); let l = this.fine[key]; if (l) return l;
    const cx=o[0]+4*i+2, cy=o[1]+4*j+2, cz=o[2]+4*k+2, rr=R+0.3+3.4642, out=[]; const st=++this.st, nc=this.nc;
    for (let a=Math.max(0,Math.floor((cx-rr-o[0])/8));a<=Math.min(nc[0]-1,Math.floor((cx+rr-o[0])/8));a++)
    for (let b=Math.max(0,Math.floor((cy-rr-o[1])/8));b<=Math.min(nc[1]-1,Math.floor((cy+rr-o[1])/8));b++)
    for (let c=Math.max(0,Math.floor((cz-rr-o[2])/8));c<=Math.min(nc[2]-1,Math.floor((cz+rr-o[2])/8));c++) {
      const L=this.coarse.get(a+nc[0]*(b+nc[1]*c)); if(!L) continue;
      for (const t of L) if (this.stamp[t]!==st) { this.stamp[t]=st; if (this.closest(t,cx,cy,cz)<rr*rr) out.push(t); }
    }
    return this.fine[key]=Int32Array.from(out);
  }
}

// ---------- Flipper ----------
// aus Fusion: Drehachse, Spitze (Ruhelage), Radien, Höhe
const FL = [
  { id:'L',  key:'left',  body:'FingerR (1)',         px:171.43, pz:-30.38,  tx:193.32, tz:-16.13,  r1:4.69, r2:1.87, g1:4.09, g2:1.27, yc:19.3, y0:10.8, y1:24.3, dir:+1, sr:1 },
  { id:'R',  key:'right', body:'FingerR (1) (2)',     px:248.57, pz:-30.38,  tx:226.68, tz:-16.13,  r1:4.69, r2:1.87, g1:4.09, g2:1.27, yc:19.3, y0:10.8, y1:24.3, dir:-1, sr:1 },
  { id:'O',  key:'left',  body:'FingerR (1) (1)',     px:174.04, pz:-323.63, tx:187.86, tz:-301.47, r1:4.69, r2:1.87, g1:4.09, g2:1.27, yc:19.2, y0:10.7, y1:24.2, dir:+1 },
  { id:'T',  key:'right', body:'FingerR (1) (1) (1)', px:146.67, pz:-291.58, tx:132.22, tz:-284.24, r1:4.69, r2:2.94, g1:3.69, g2:1.94, yc:60.0, y0:50.5, y1:64.0, dir:-1 },
];
const SCHNUR = 0.9; // Radius der Gummischnur: 1,8 mm dick (Video 9.12.2026). Die zwei unteren Flipper sind dicker (sr:1), siehe flGummi
class Flipper {
  constructor(d, S) { Object.assign(this, d); this.S = S; this.h = Math.hypot(d.tx-d.px, d.tz-d.pz); this.cad = Math.atan2(-(d.tz-d.pz), d.tx-d.px); this.a = 0; this.w = 0; this.on = false; }
  get rest() { return this.cad + (this.sr ? this.dir*this.S.ruhe : this.id==='O' ? this.S.ruheO : 0)*Math.PI/180; }
  get ang() { return this.rest + this.dir*this.a; }
  step(dt) {
    const S = this.S, max = S.hub*Math.PI/180, I = S.traeg;
    const M = this.on ? S.moment : -S.feder;
    this.w += M/I*dt; this.a += this.w*dt;
    if (this.a > max) { this.a = max; if (this.w > 0) this.w = -0.15*this.w*(this.w>8); }
    if (this.a < 0) { this.a = 0; if (this.w < 0) this.w = -0.15*this.w*(this.w<-8); }
  }
  // waagrechter Abstand zum Umriss mit den Radien r1 (Achse) und r2 (Spitze); Normale nach out
  umriss(x, z, r1, r2, out) {
    const c=Math.cos(this.ang), s=Math.sin(this.ang), dx=x-this.px, dz=-(z-this.pz);
    if (dx*dx+dz*dz > (this.h+20)**2) return 99;
    const u=dx*c+dz*s, v=-dx*s+dz*c, av=Math.abs(v), sg=v<0?-1:1;
    const b=(r1-r2)/this.h, a=Math.sqrt(1-b*b), k=-b*av+a*u; let d,nu,nv;
    if (k<0){const l=Math.hypot(u,v)||1e-9;d=l-r1;nu=u/l;nv=v/l;}
    else if (k>a*this.h){const l=Math.hypot(u-this.h,v)||1e-9;d=l-r2;nu=(u-this.h)/l;nv=v/l;}
    else {d=av*a+u*b-r1;nu=b;nv=a*sg;}
    out[0]=nu*c-nv*s; out[1]=0; out[2]=-(nu*s+nv*c); return d;
  }
  // Finger aus Kunststoff
  hit(x, y, z, out) {
    const d=this.umriss(x,z,this.r1,this.r2,out); if (d>=99) return 99;
    const dy = y>this.y1 ? y-this.y1 : y<this.y0 ? y-this.y0 : 0; if (dy===0) return d;
    if (d>0) { const l=Math.hypot(d,dy); out[0]*=d/l; out[2]*=d/l; out[1]=dy/l; return l; }
    out[0]=out[2]=0; out[1]=Math.sign(dy); return Math.abs(dy);
  }
  // Gummiring in der Kerbe (runde Schnur)
  hitGummi(x, y, z, out) {
    const c=this.sr?this.S.flGummi/2:SCHNUR, d=this.umriss(x,z,this.g1+c,this.g2+c,out); if (d>=99||d<=0) return 99;
    const dy=y-this.yc, l=Math.hypot(d,dy); out[0]*=d/l; out[2]*=d/l; out[1]=dy/l; return l-c;
  }
  nah(x, y, z) { const o=[0,0,0]; return Math.min(this.hit(x,y,z,o), this.hitGummi(x,y,z,o)); }
}

// ---------- Spinner ----------
// Achse waagrecht über der Gasse; Winkel 0 = Flügel hängt nach unten, + = untere Kante schwingt in den Tempel hinein
class Spinner {
  constructor(l) { Object.assign(this, l); const g=l.phi*Math.PI/180; this.c=Math.cos(g); this.s=Math.sin(g); this.th=0; this.om=0; this.n=0; this.letzte=0; }
  step(dt, gy, gz, S) { const si=Math.sin(this.th), co=Math.cos(this.th), Y=si, Z=-co, fY=-this.c*gz; // Schwerkraft im Tor-System
    let M=this.unwucht*(Y*gy-Z*fY)-S.spinLuft*this.om*Math.abs(this.om); this.om+=M/this.I*dt;
    const b=S.spinReib/this.I*dt; this.om=Math.abs(this.om)<=b?0:this.om-Math.sign(this.om)*b;
    this.th+=this.om*dt; const k=Math.floor((this.th+Math.PI)/(2*Math.PI)); if (k!==this.letzte) { this.letzte=k; this.n++; return true; } return false; }
  // nächster Punkt des Flügels zur Kugelmitte; out = Normale (Fusion-Achsen), Rückgabe Abstand; this.arm = Hebel
  hit(x,y,z,out) { const dx=x-this.L[0], dz=z-this.L[2], X=dx*this.c-dz*this.s-this.x0, Y=-dx*this.s-dz*this.c, Z=y-this.L[1];
    if (Y*Y+Z*Z>420||X<-R||X>this.breite+R) return 99;
    const si=Math.sin(this.th), co=Math.cos(this.th), u=Y*si-Z*co, v=Y*co+Z*si, av=Math.abs(v), sg=v<0?-1:1;
    // untere Hälfte: Tropfen (2,7 an der Achse, 2,85 an der Schlagkante bei 8,95)
    const h=8.95, r1=2.7, r2=2.85, B=(r1-r2)/h, A=Math.sqrt(1-B*B), k=-B*av+A*u; let d,nu,nv;
    if (k<0) { const l=Math.hypot(u,v)||1e-9; d=l-r1; nu=u/l; nv=v/l; } else if (k>A*h) { const l=Math.hypot(u-h,v)||1e-9; d=l-r2; nu=(u-h)/l; nv=v/l; } else { d=av*A+u*B-r1; nu=B; nv=A*sg; }
    // obere Hälfte: Platte 2,4 dick bis 8,5 (Mitte 6,5, dort sitzt der Bogen zwischen den Hörnern)
    const top=Math.abs(X-this.breite/2)<5.5?6.5:8.5, qu=u<-top?u+top:u>0?u:0, qv=av>1.2?(av-1.2)*sg:0, l=Math.hypot(qu,qv); if (l>1e-9&&l<d) { d=l; nu=qu/l; nv=qv/l; }
    let nY=nu*si+nv*co, nZ=-nu*co+nv*si, nX=0; const pY=Y-nY*d, pZ=Z-nZ*d; this.arm=pY*nZ-pZ*nY; this.pY=pY; this.pZ=pZ;
    const ex=X<0?X:X>this.breite?X-this.breite:0; if (ex) { if (d<=0) { nX=Math.sign(ex); nY=nZ=0; d=Math.abs(ex); this.arm=0; } else { const q=Math.hypot(d,ex); nX=ex/q; nY*=d/q; nZ*=d/q; this.arm*=d/q; d=q; } }
    out[0]=nX*this.c-nY*this.s; out[1]=nZ; out[2]=-nX*this.s-nY*this.c; return d; }
}

// ---------- Slingshot-Gummis (im CAD nicht als Körper vorhanden) ----------
const POST = { L:[[157.31,-99.52],[168.85,-66.52],[161.93,-71.5],[153.53,-82.06]], R:[[263.41,-101.61],[251.91,-68.59],[265.73,-79.92],[265.73,-93.41]] };
// Gummis im Tempel (Annahme aus der Lage der Poller): links, Leitgummi zum Loch, Mitte rechts, rechts oben
const TP = { rot:[107.90,-337.54], gelb:[107.25,-299.40], blau:[107.97,-273.42], orange:[143.05,-252.15], lila:[151.80,-238.71], gruen:[147.55,-308.10], pink:[149.59,-335.39] };
// Poller auf dem Hauptfeld: in Fusion nur als Schraublöcher im Brett vorhanden (Ø 2,8, unbelegt), Höhe wie die Slingshot-Poller
const HP = { outL:[103.2,-126.7], wandL:[106.7,-175.1], tempL:[135.0,-187.7], inL:[127.0,-119.0], outR:[310.1,-138.0], rampL:[308.9,-202.2], rampR:[330.5,-206.9], orbR:[329.4,-250.6], inR:[292.8,-119.9],
  slL:[156.6,-110.7], slR:[263.7,-111.3], dr1:[157.4,-214.2], dr2:[158.8,-222.9], scoop:[183.4,-242.1], ch1:[257.7,-294.6], ch2:[255.3,-304.9], en:[314.5,-294.6], a1:[198.3,-360.8], a2:[195.7,-372.4], c1:[236.0,-358.6], c2:[254.3,-331.3] };
const KERBE = 2.7; // Kerbengrund der Poller
function makeBands(hp) {
  const B = [];
  for (const s of ['L','R']) for (let i=0;i<4;i++) B.push({ side:s, active:i===0, a:POST[s][i], b:POST[s][(i+1)%4], yc:19 });
  for (const [a,b] of [['rot','gelb'],['gelb','blau'],['blau','orange'],['orange','lila'],['pink','gruen']]) B.push({ side:'T', active:false, a:TP[a], b:TP[b], yc:58.7 });
  for (const k in hp) B.push({ side:'P', post:true, active:false, a:hp[k], b:hp[k], yc:19 });
  // verbundene Poller: über den Outlanes links und rechts, Dreieck hinter der Ausstoßrampe, eng stehende Paare
  for (const [a,b] of [['outL','wandL'],['wandL','tempL'],['outR','rampL'],['rampL','orbR'],['orbR','rampR'],['rampR','rampL'],['dr1','dr2'],['ch1','ch2'],['ch2','c2'],['a1','a2']]) if (hp[a]&&hp[b]) B.push({ side:'P', active:false, a:hp[a], b:hp[b], yc:19 });
  for (const s of B) { s.x0=Math.min(s.a[0],s.b[0])-12; s.x1=Math.max(s.a[0],s.b[0])+12; s.z0=Math.min(s.a[1],s.b[1])-12; s.z1=Math.max(s.a[1],s.b[1])+12; }
  return B;
}
const BANDS = makeBands(HP);

// Löcher, in denen in echt bündig ein Sensor bzw. der Stift sitzt: [x, z, Höhe]
const PLUGS = [[114,-93,10],[127.5,-401,10],[141,-107,10],[216,-410,10],[288,-390,10],[306.5,-404.5,10],[279.5,-106,10],[306,-93,10],[328.5,-27,10],[165.5,-85,10],[254.5,-85,10],[117,-433,49.7],[138,-437,49.7],[167.5,-358,51.66,.07,.01],[248.8,-464.3,32.56,.025,-.008],[309,-384,30.6],[157,-111,10],[264,-112,10],[330,-208,10]];
const DEFAULTS = {
  poller: true,       // Poller und Gummis auf dem Hauptfeld
  neigung: 3.1,       // Grad, Kastenboden in Fusion
  ruhe: 4,            // Grad: die unteren Finger liegen real 4° flacher als in Fusion (Video 9.12.2026)
  ruheO: 0,           // Grad: Drehung des oberen Fingers gegenüber Fusion (+ = Spitze höher)
  hub: 42,            // Grad Flipperhub (Annahme)
  moment: 3.0e7,      // Drehmoment g·mm²/s² (= 0,05 N·m)
  feder: 1.2e7,       // Rückstellung
  traeg: 2000,        // Trägheit Finger + Anker g·mm²
  slingKraft: 700,    // mm/s Zusatzgeschwindigkeit
  abschuss: 1700,     // mm/s (sauberes Fenster laut Simulation: 1300–2000)
  scoopKraft: 1500,   // mm/s
  ballstop: true, ballstopZeit: 1.0,
  rollreibung: 0.0036, lockZeit: 1.0,
  reibung: 1, prall: 1,
  spinReib: 6000,     // Achse im PTFE, g·mm²/s² (= 0,006 N·mm, Annahme)
  spinLuft: 0.35,     // Luftwiderstand, Annahme
  flGummi: 3.2,       // mm, Gummi der zwei unteren Flipper (fast doppelt so dick, Moritz 25.12.2026)
  gummiReib: 0.6,     // Reibung Kugel auf Gummi
  gummi: 0.55,        // Stoßzahl der Gummis
};
class Sim {
  constructor(world, opt) {
    this.W = world; this.S = Object.assign({}, DEFAULTS, opt); this.fl = FL.map(d => new Flipper(d, this.S)); this.spin = world.spin ? new Spinner(world.spin) : null; this.balls = []; this.t = 0; this.keys = { left:false, right:false };
    this.events = []; this.slingT = { L:-1, R:-1 }; this.stop = { up:false, t:0, h:0 }; this.n=[0,0,0]; this.cd=new Float64Array(64*6); this.ck=[];
  }
  addBall(x, y, z, vx=0, vy=0, vz=0) { const b={p:[x,y,z],v:[vx,vy,vz],w:[0,0,0],t0:this.t,slow:0,lane:null,scoop:0,gate:{},imp:0}; this.balls.push(b); return b; }
  newBall() { return this.addBall(328.6, 17.05, -23); }
  launch(f=1) { for (const b of this.balls) if (b.p[0]>318&&b.p[2]>-45&&b.p[1]<40) { b.v[2]=-this.S.abschuss*f; this.ev('launch',b); } }
  ev(type, b, x) { this.events.push({ type, t:this.t, b, x }); }
  step() {
    const dt=DT, S=this.S; this.t+=dt;
    this.fl.forEach(f => { f.on=!!this.keys[f.key] || !!this.keys[f.id]; f.step(dt); });
    // Ball-Stop fährt aus/ein
    const st=this.stop; st.h+=((st.up?1:0)-st.h)*Math.min(1,dt*120);
    if (st.up&&this.t>st.t) { st.up=false; }
    const g=S.neigung*Math.PI/180, gy=-G*Math.cos(g), gz=G*Math.sin(g);
    if (this.W.spin&&!this.spin) this.spin=new Spinner(this.W.spin); else if (!this.W.spin) this.spin=null;
    if (this.spin&&this.spin.step(dt,gy,gz,S)) this.ev('spin',null,this.spin.n);
    for (let i=this.balls.length-1;i>=0;i--) this.ball(this.balls[i],dt,gy,gz,i);
    if (this.balls.length>1) this.pairs();
  }
  solve(b, nx,ny,nz, e, mu, sx,sy,sz, invEff) { // Stoß mit Reibung; s = Geschwindigkeit der Gegenfläche
    const v=b.v,w=b.w, rx=-nx*R, ry=-ny*R, rz=-nz*R;
    let ux=v[0]+w[1]*rz-w[2]*ry-sx, uy=v[1]+w[2]*rx-w[0]*rz-sy, uz=v[2]+w[0]*ry-w[1]*rx-sz;
    const vn=ux*nx+uy*ny+uz*nz; if (vn>=0) return 0;
    const gu=e>.55, v0=gu?25:60, ee = vn<-v0 ? e*Math.min(1,(-vn-v0)/(gu?80:200))*(1-Math.min(0.35,-vn/12000)) : 0; // Gummi federt schon bei wenig Tempo
    const j=-(1+ee)*vn/(1/MASS+invEff);
    v[0]+=j/MASS*nx; v[1]+=j/MASS*ny; v[2]+=j/MASS*nz;
    ux-=vn*nx; uy-=vn*ny; uz-=vn*nz; const vt=Math.hypot(ux,uy,uz);
    if (vt>1e-6) { const jt=Math.min(mu*j, vt/(3.5/MASS)), k=-jt/vt, fx=ux*k, fy=uy*k, fz=uz*k; v[0]+=fx/MASS; v[1]+=fy/MASS; v[2]+=fz/MASS;
      const I=0.4*MASS*R*R; w[0]+=(ry*fz-rz*fy)/I; w[1]+=(rz*fx-rx*fz)/I; w[2]+=(rx*fy-ry*fx)/I; }
    return j;
  }
  ball(b, dt, gy, gz, bi) {
    const p=b.p, v=b.v, W=this.W, S=this.S;
    v[1]+=gy*dt; v[2]+=gz*dt; p[0]+=v[0]*dt; p[1]+=v[1]*dt; p[2]+=v[2]*dt;
    // statische Kontakte sammeln
    const L=W.near(p[0],p[1],p[2]), C=this.cd, K=this.ck; let n=0; K.length=0;
    const free=b.free>this.t; for (let q=0;q<L.length&&n<64;q++) { const t=L[q]; if (free&&W.own[t]===W.dev) continue; const d2=W.closest(t,p[0],p[1],p[2]); if (W.own[t]===W.trim&&W.cp[1]>20&&p[1]<19&&p[2]<-394) continue; if (d2<R*R&&d2>1e-8) { const d=Math.sqrt(d2), o=n*6, c=W.cp; C[o]=(p[0]-c[0])/d; C[o+1]=(p[1]-c[1])/d; C[o+2]=(p[2]-c[2])/d; C[o+3]=R-d; C[o+4]=t; K.push(n++); } }
    if (n>1) K.sort((a,c)=>C[c*6+3]-C[a*6+3]);
    let cx=0,cy=0,cz=0, touch=0, schiene=0;
    for (const k of K) { const o=k*6, nx=C[o],ny=C[o+1],nz=C[o+2], dep=C[o+3]-(cx*nx+cy*ny+cz*nz); if (dep<=1e-6) { C[o+3]=0; continue; }
      cx+=nx*dep; cy+=ny*dep; cz+=nz*dep; touch++; const m=W.mats[C[o+4]], wer=W.own[C[o+4]];
      // Runde Flächen sind im Netz kleine ebene Stücke. Läuft die Kugel schon auf demselben Teil, wird sie an der Kante verlustfrei umgelenkt.
      const v0=Math.hypot(v[0],v[1],v[2]), vn=v[0]*nx+v[1]*ny+v[2]*nz, bahn=W.schiene.has(wer), glatt=v0>(bahn?40:350)&&vn<-2-(bahn?0:2.6*Math.max(0,ny))&&b.kb===wer&&this.t-b.kt<(bahn?.05:.006)&&-vn<(bahn?.5:.2)*v0; // Drahtbahnen laufen am echten Flipper ohne Verlust
      if (bahn) schiene=1;
      const j=this.solve(b,nx,ny,nz,glatt?0:m[0]*S.prall,m[1]*S.reibung*(glatt?.3:1),0,0,0,0);
      if (glatt) { const q=Math.hypot(v[0],v[1],v[2]); if (q>1) { const k=Math.min(1.03,v0/q); v[0]*=k; v[1]*=k; v[2]*=k; } } b.kb=wer; b.kt=this.t; if (j>MASS*150) { b.imp=j/MASS; this.ev('hit',b,j/MASS); } }
    if (touch>1) for (const k of K) { const o=k*6; if (C[o+3]>0) this.solve(b,C[o],C[o+1],C[o+2],0,W.mats[C[o+4]][1]*S.reibung,0,0,0,0); }
    p[0]+=cx; p[1]+=cy; p[2]+=cz;
    for (const q of PLUGS) { const dx=p[0]-q[0], dz=p[2]-q[1], y0=q[2]+(q[3]||0)*dx+(q[4]||0)*dz, h=p[1]-y0; if (h<7&&h>2&&dx*dx+dz*dz<25) { p[1]=y0+7; this.solve(b,0,1,0,.3,.18,0,0,0,0); touch++; } }
    // Seitenwände Kasten (x=100/350) und Glas
    if (p[0]<107) { p[0]=107; this.solve(b,1,0,0,.45,.2,0,0,0,0); } if (p[0]>343) { p[0]=343; this.solve(b,-1,0,0,.45,.2,0,0,0,0); }
    const gl=38.35-0.1775*p[2]-R; /* Unterkante Glasnut aus Fusion */ if (p[1]>gl&&p[2]>-450) { p[1]=gl; this.solve(b,0,-.9846,-.1748,.5,.1,0,0,0,0); touch++; this.glass=(this.glass||0)+1; }
    if (p[2]>43) { p[2]=43; this.solve(b,0,0,-1,.4,.2,0,0,0,0); }
    // Flipper
    const nn=this.n;
    for (const f of this.fl) for (let gu=1;gu>=0;gu--) { const d=gu?f.hitGummi(p[0],p[1],p[2],nn):f.hit(p[0],p[1],p[2],nn); if (d<R) {
      const nx=nn[0],ny=nn[1],nz=nn[2], px=p[0]-nx*d-f.px, pz=p[2]-nz*d-f.pz, w=f.w*f.dir; // Drehung um +y: v=(w*pz, 0, -w*px)
      const arm=pz*nx-px*nz, inv=(f.a>0&&f.a<f.S.hub*Math.PI/180-1e-6||f.on)?arm*arm/S.traeg:0;
      const j=this.solve(b,nx,ny,nz,gu?S.gummi:.45*S.prall,(gu?S.gummiReib:.2)*S.reibung,w*pz,0,-w*px,inv);
      if (inv) f.w-=j*arm*f.dir/S.traeg;
      p[0]+=nx*(R-d);p[1]+=ny*(R-d);p[2]+=nz*(R-d); touch++; if (j>MASS*200) this.ev('flip',b,j/MASS); b.last=f.id; } }
    const sp=this.spin; if (sp&&p[1]<50) { const d=sp.hit(p[0],p[1],p[2],nn); if (d<R) { const nx=nn[0],ny=nn[1],nz=nn[2], w=sp.om, vY=-w*sp.pZ, vZ=w*sp.pY;
      const arm=sp.arm, j=this.solve(b,nx,ny,nz,.35*S.prall,.2*S.reibung,-vY*sp.s,vZ,-vY*sp.c,arm*arm/sp.I); sp.om-=j*arm/sp.I;
      const m=sp.I/(arm*arm+1), q=m/(m+MASS); const dep=R-d; p[0]+=nx*dep*q; p[1]+=ny*dep*q; p[2]+=nz*dep*q; if (Math.abs(arm)>.5) sp.th-=dep*(1-q)/arm; touch++; } }
    // Slingshot-Gummis
    const oben=p[1]>45; if (oben||p[1]<32) for (const s of W.bands) { if ((s.side==='T')!==oben||p[0]<s.x0||p[0]>s.x1||p[2]<s.z0||p[2]>s.z1||(s.side==='P'&&!S.poller)) continue; const ax=s.a[0],az=s.a[1],ex=s.b[0]-ax,ez=s.b[1]-az; let t=((p[0]-ax)*ex+(p[2]-az)*ez)/(ex*ex+ez*ez||1); t=t<0?0:t>1?1:t;
      const dx=p[0]-ax-ex*t, dz=p[2]-az-ez*t, l=Math.hypot(dx,dz)||1e-9, qx=dx/l, qz=dz/l;
      if (s.post) { const dy=p[1]>24?p[1]-24:0, h=Math.max(l-3,0), d=dy?Math.hypot(h,dy):l-3; if (d<R) { const nx=dy?qx*h/d:qx, nz=dy?qz*h/d:qz, ny=dy?dy/d:0; this.solve(b,nx,ny,nz,.45*S.prall,.2*S.reibung,0,0,0,0); p[0]+=nx*(R-d);p[1]+=ny*(R-d);p[2]+=nz*(R-d); touch++; } }
      const h=l-KERBE-SCHNUR, dy=p[1]-s.yc, q=Math.hypot(h,dy), d=q-SCHNUR;
      if (h>0&&d<R) { const nx=qx*h/q, nz=qz*h/q, ny=dy/q;
        const j=this.solve(b,nx,ny,nz,S.gummi,S.gummiReib*S.reibung,0,0,0,0); p[0]+=nx*(R-d);p[1]+=ny*(R-d);p[2]+=nz*(R-d); touch++;
        if (s.active&&t>.12&&t<.88&&j/MASS>220&&this.t>this.slingT[s.side]+.12&&S.slingKraft>0) { this.slingT[s.side]=this.t; v[0]+=nx*S.slingKraft; v[2]+=nz*S.slingKraft; this.ev('sling',b,s.side); } } }
    // Ball-Stop: Stift Ø 8 im Inner Loop
    const st=this.stop;
    if (S.ballstop) { if (b.lane==='E'&&p[0]<235&&p[2]<-380&&!st.up&&!b.held) { st.up=true; st.t=this.t+9; b.held=1; }
      if (st.up&&b.held===1&&Math.hypot(v[0],v[1],v[2])<60&&p[2]<-390&&p[0]<200) { b.held=2; st.t=this.t+S.ballstopZeit; this.ev('stop',b); }
      if (st.h<=.5&&p[1]<17.5) { const dx=p[0]-187.2,dz=p[2]+390.1,l=Math.hypot(dx,dz); if (l<4&&p[1]<17) { p[1]=17; this.solve(b,0,1,0,.3,.2,0,0,0,0); touch++; } }
      if (st.h>.5&&p[1]<24) { const dx=p[0]-187.2,dz=p[2]+390.1,l=Math.hypot(dx,dz); if (l<R+4&&l>1e-6) { this.solve(b,dx/l,0,dz/l,.3,.2,0,0,0,0); p[0]+=dx/l*(R+4-l); p[2]+=dz/l*(R+4-l); touch++; } } }
    // Rollreibung
    if (touch) { const sp=Math.hypot(v[0],v[1],v[2]); if (sp>1e-3) { const k=Math.max(0,1-(schiene?0:S.rollreibung)*G*dt/sp); v[0]*=k;v[1]*=k;v[2]*=k;b.w[0]*=k;b.w[1]*=k;b.w[2]*=k; } }
    b.touch=touch; this.track(b,dt,bi);
  }
  pairs() { for (let i=0;i<this.balls.length;i++) for (let k=0;k<i;k++) { const a=this.balls[i],c=this.balls[k],dx=a.p[0]-c.p[0],dy=a.p[1]-c.p[1],dz=a.p[2]-c.p[2],l=Math.hypot(dx,dy,dz); if (l<2*R&&l>1e-6) { const x=dx/l,y=dy/l,z=dz/l,h=(2*R-l)/2; a.p[0]+=x*h;a.p[1]+=y*h;a.p[2]+=z*h;c.p[0]-=x*h;c.p[1]-=y*h;c.p[2]-=z*h; const vn=(a.v[0]-c.v[0])*x+(a.v[1]-c.v[1])*y+(a.v[2]-c.v[2])*z; if (vn<0) { const q=-vn*.95; a.v[0]+=x*q;a.v[1]+=y*q;a.v[2]+=z*q;c.v[0]-=x*q;c.v[1]-=y*q;c.v[2]-=z*q; } } } }
  hitShot(b, id) { if (b.gate[id]&&this.t-b.gate[id]<1.2) return; b.gate[id]=this.t; this.ev('shot',b,id); }
  track(b, dt, bi) {
    const p=b.p,v=b.v,x=p[0],y=p[1],z=p[2], q=b.q||(b.q=[x,y,z]), px=q[0],pz=q[2];
    // Tore
    if (y<30) {
      if (z<-424&&z>-447&&(px-230)*(x-230)<=0&&px!==x) this.hitShot(b, x>px?'D':'N');       // Orbit oben
      if (z<-402&&z>-424&&(px-240)*(x-240)<=0&&px!==x) { this.hitShot(b, x<px?'E':'Er'); b.lane=x<px?'E':null; if (x<px) b.held=0; } // Inner Loop oben
      if (y<4&&x>143&&x<178&&z>-266&&z<-228) this.hitShot(b,'R');
    }
    if (x>205&&x<262&&z<-452) this.hitShot(b,'A');
    if (y>46&&x>165&&x<235&&z<-345&&z>-390) this.hitShot(b,'C');
    if (y>28&&x>278&&x<328&&z<-372&&z>-400) this.hitShot(b,'H');
    if (z>-60) b.lane=null;
    if (y<30&&pz<=-104&&z>-104) { if (x<122) this.ev('outlane',b,'L'); else if (x>298&&x<316) this.ev('outlane',b,'R'); }
    // Scoop: Spule wirft aus
    if (y<0&&x>120&&x<220&&z>-315&&z<-215) { if (Math.hypot(v[0],v[1],v[2])<40) b.scoop+=dt; if (b.scoop>.5&&x>150&&x<174&&z>-262&&z<-230) { b.scoop=0; v[1]=this.S.scoopKraft; this.ev('scoop',b); } }
    q[0]=x;q[1]=y;q[2]=z;
    // Ball-Lock im Tempel: Drehkreuz gibt die Kugel nach lockZeit frei
    if (y>32&&y<46&&x>112&&x<146&&z>-396&&z<-368&&Math.hypot(v[0],v[1],v[2])<60&&!(b.free>this.t)) { b.lock=(b.lock||0)+dt; if (b.lock>.3&&!b.locked) { b.locked=1; this.ev('lock',b); } if (b.lock>.3+this.S.lockZeit) { b.lock=0; b.locked=0; b.free=this.t+1.5; this.ev('lockfrei',b); } }
    // Drain / verloren / hängt
    if ((y<0&&z>-60)||y<-66||x<60||x>400||z<-520||y>220||!(y===y)) { this.balls.splice(bi,1); this.ev(y<0&&z>-60?'drain':'lost',b,[x,y,z]); return; }
    const inLane=x>318&&z>-60&&y<30, sp=Math.hypot(v[0],v[1],v[2]); b.slow = sp<12&&!inLane&&!(this.stop.up)&&!(this.keys.left||this.keys.right) ? b.slow+dt : 0;
    // Ein echter Flipper vibriert: einmal leicht wackeln, damit nur zählt, was wirklich festliegt
    if (b.slow>1&&!b.wackel) { b.wackel=1; this.z=(this.z*16807||48271)%2147483647; const w=this.z/2147483647*2*Math.PI; v[0]+=20*Math.cos(w); v[2]+=20*Math.sin(w); } else if (sp>100) b.wackel=0;
    if (b.slow>2.5) { b.slow=-1e9; this.ev('stuck',b,[x,y,z]); }
  }
}
// ---------- Auto-Spieler ----------
class Auto {
  constructor(sim, rnd) { this.s=sim; this.r=rnd||Math.random; this.until={}; this.aim={}; }
  step() { const S=this.s;
    for (const f of S.fl) { const id=f.id; if (this.aim[id]===undefined) this.aim[id]=.35+.75*this.r();
      if (this.until[id]>S.t) continue; S.keys[id]=false; if (this.until[id]>S.t-.12) continue;
      for (const b of S.balls) { const x=b.p[0]-f.px, z=-(b.p[2]-f.pz), c=Math.cos(f.rest), q=Math.sin(f.rest), u=x*c+z*q, v=(-x*q+z*c)*f.dir;
        if (b.p[1]>f.y0-3&&b.p[1]<f.y1+3&&v>0&&v<R+f.r1+9&&u<f.h+6&&u>this.aim[id]*f.h) { S.keys[id]=true; this.until[id]=S.t+.13; this.aim[id]=undefined; break; } } } }
}
const API = { MAT, parseTor, Spinner, umbau, bogen, prisma, UMBAU, schneide, SCHNUR, KERBE, TP, Auto, HP, R, MASS, DT, G, FL, BANDS, DEFAULTS, parseGeo, World, Sim, collides, matOf };
if (typeof module!=='undefined') module.exports=API; else root.Phys=API;
})(typeof window!=='undefined'?window:globalThis);
