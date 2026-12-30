import * as THREE from 'three';

// smooth organic mesh from tapered capsules (surface nets over a distance field)
function skin(prims, cell, k, colorAt) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of prims) for (let i = 0; i < 3; i++) { const r = Math.max(p[6], p[7]) + cell*3; lo[i] = Math.min(lo[i], p[i] - r, p[i+3] - r); hi[i] = Math.max(hi[i], p[i] + r, p[i+3] + r); }
  const sdf = (x, y, z) => {
    let d = 1e9;
    for (const [ax, ay, az, bx, by, bz, ra, rb] of prims) {
      const dx = bx-ax, dy = by-ay, dz = bz-az, L = dx*dx + dy*dy + dz*dz || 1e-9;
      const t = Math.max(0, Math.min(1, ((x-ax)*dx + (y-ay)*dy + (z-az)*dz)/L));
      const e = Math.hypot(x-ax-dx*t, y-ay-dy*t, z-az-dz*t) - (ra + (rb-ra)*t);
      const h = Math.max(k - Math.abs(d - e), 0)/k; d = Math.min(d, e) - h*h*k*.25;
    }
    return d;
  };
  const n = [0, 1, 2].map(i => Math.ceil((hi[i]-lo[i])/cell) + 1), [NX, NY, NZ] = n;
  const val = new Float32Array(NX*NY*NZ), at = (i, j, l) => i + NX*(j + NY*l);
  for (let l = 0; l < NZ; l++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) val[at(i, j, l)] = sdf(lo[0]+i*cell, lo[1]+j*cell, lo[2]+l*cell);
  const vid = new Int32Array(NX*NY*NZ).fill(-1), pos = [], nor = [], col = [], uv = [], idx = [];
  const C = new THREE.Color();
  for (let l = 0; l < NZ-1; l++) for (let j = 0; j < NY-1; j++) for (let i = 0; i < NX-1; i++) {
    let sx = 0, sy = 0, sz = 0, c = 0;
    for (let e = 0; e < 3; e++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
      const p = [0, 0, 0]; p[(e+1)%3] = a; p[(e+2)%3] = b;
      const q = p.slice(); q[e] = 1;
      const v0 = val[at(i+p[0], j+p[1], l+p[2])], v1 = val[at(i+q[0], j+q[1], l+q[2])];
      if ((v0 < 0) !== (v1 < 0)) { const t = v0/(v0-v1); sx += p[0] + (q[0]-p[0])*t; sy += p[1] + (q[1]-p[1])*t; sz += p[2] + (q[2]-p[2])*t; c++; }
    }
    if (!c) continue;
    const x = lo[0] + (i + sx/c)*cell, y = lo[1] + (j + sy/c)*cell, z = lo[2] + (l + sz/c)*cell, h = cell*.5;
    vid[at(i, j, l)] = pos.length/3; pos.push(x, y, z);
    let gx = sdf(x+h, y, z) - sdf(x-h, y, z), gy = sdf(x, y+h, z) - sdf(x, y-h, z), gz = sdf(x, y, z+h) - sdf(x, y, z-h);
    const gl = Math.hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl; nor.push(gx, gy, gz);
    colorAt(C, x, y, z, gy); col.push(C.r, C.g, C.b);
    uv.push((z + x*.5)*3.2, (y + x*.5)*3.2);
  }
  for (let l = 1; l < NZ-1; l++) for (let j = 1; j < NY-1; j++) for (let i = 1; i < NX-1; i++) {
    const s0 = val[at(i, j, l)] < 0;
    for (let e = 0; e < 3; e++) {
      const q = [i, j, l]; q[e]++;
      if (s0 === (val[at(q[0], q[1], q[2])] < 0)) continue;
      const u = [0, 0, 0], w = [0, 0, 0]; u[(e+1)%3] = 1; w[(e+2)%3] = 1;
      const v = [[0,0],[1,0],[1,1],[0,1]].map(([a, b]) => vid[at(i-u[0]*a-w[0]*b, j-u[1]*a-w[1]*b, l-u[2]*a-w[2]*b)]);
      if (v.some(a => a < 0)) continue;
      if (s0) idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); else idx.push(v[0], v[2], v[1], v[0], v[3], v[2]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); return g;
}

let furTex;
export function fur() {
  if (furTex) return furTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#c4c4c4'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = 90 + Math.random()*165 | 0, px = Math.random()*256, py = Math.random()*256;
    x.strokeStyle = `rgba(${v},${v},${v},.8)`; x.lineWidth = .6 + Math.random();
    x.beginPath(); x.moveTo(px, py); x.lineTo(px - 4 - Math.random()*7, py - 1 - Math.random()*3); x.stroke();
  }
  furTex = new THREE.CanvasTexture(c); furTex.wrapS = furTex.wrapT = THREE.RepeatWrapping; furTex.colorSpace = THREE.SRGBColorSpace; furTex.anisotropy = 4;
  return furTex;
}

// proportions per species, in metres. y=0 is the ground, +z is forward
const SPEC = {
  'חזיר בר':  { back:0x54402f, belly:0x7d6650, chest:.34, hip:.27, len:.95, leg:.42, lr:.075, neck:[.04,.26,.23], head:[.2,.09,.46], headDrop:-.06, ear:.13, earR:.045, tail:[.3,.015,-.5], tusk:true, mane:true },
  'צבי':      { back:0x9a6a3c, belly:0xe4d3b4, chest:.25, hip:.23, len:.85, leg:.78, lr:.042, neck:[.42,.3,.13], head:[.13,.06,.24], headDrop:.0, ear:.18, earR:.045, tail:[.18,.03,.2], horns:true },
  'ארנבת':    { back:0x8b7456, belly:0xd9cbb0, chest:.11, hip:.14, len:.22, leg:.16, lr:.032, neck:[.07,.07,.085], head:[.085,.045,.09], headDrop:0, ear:.22, earR:.03, tail:[.05,.05,.8] },
  'שועל':     { back:0xbb5a1c, belly:0xeee4d2, chest:.17, hip:.15, len:.6, leg:.38, lr:.035, neck:[.14,.14,.11], head:[.12,.035,.22], headDrop:0, ear:.13, earR:.045, tail:[.55,.09,-.35], socks:0x1d1410 },
  'זאב':      { back:0x625e58, belly:0xc4bbaa, chest:.24, hip:.2, len:.82, leg:.62, lr:.052, neck:[.2,.22,.16], head:[.16,.055,.28], headDrop:0, ear:.13, earR:.05, tail:[.55,.09,-.6] },
  'דורבן':    { back:0x1f1a17, belly:0x3a302a, chest:.2, hip:.24, len:.4, leg:.15, lr:.05, neck:[.03,.1,.14], head:[.11,.055,.14], headDrop:-.03, ear:.04, earR:.03, tail:[.08,.06,-.3], quills:true },
  'עז': { back:0xd8d0c0, belly:0xeee8da, chest:0.18, hip:0.16, len:0.55, leg:0.4, lr:0.036, neck:[.18,.18,.1], head:[.11,.045,.18], headDrop:0, ear:0.12, earR:0.035, tail:[.14,.035,.5], horns:true },
  'פרה': { back:0x6b4a35, belly:0xd9cbb5, chest:0.36, hip:0.34, len:1.1, leg:0.6, lr:0.072, neck:[.16,.28,.2], head:[.19,.1,.3], headDrop:0, ear:0.15, earR:0.06, tail:[.6,.035,-1.1], horns:true },
  'דוב קוטב': { back:0xeae6da, belly:0xf7f5ee, chest:0.45, hip:0.45, len:1.2, leg:0.62, lr:0.12, neck:[.12,.36,.24], head:[.22,.09,.34], headDrop:0, ear:0.09, earR:0.06, tail:[.1,.07,0] },
  'גמל': { back:0xc9a063, belly:0xdcbd8a, chest:0.36, hip:0.32, len:1.15, leg:1.15, lr:0.065, neck:[.75,.42,.14], head:[.14,.07,.3], headDrop:0, ear:0.1, earR:0.04, tail:[.5,.03,-1.2], mane:true },
  'עקרב ענק': { back:0x5a2b12, belly:0x7a451f, chest:0.15, hip:0.18, len:0.65, leg:0.16, lr:0.035, neck:[.02,.1,.11], head:[.1,.05,.14], headDrop:0, ear:0.03, earR:0.02, tail:[.65,.06,1.25] },
  'נמר': { back:0xd07a22, belly:0xf0e2c6, chest:0.27, hip:0.23, len:1.05, leg:0.55, lr:0.062, neck:[.12,.24,.16], head:[.17,.08,.24], headDrop:0, ear:0.09, earR:0.05, tail:[.8,.045,-.5] },
  'יעל': { back:0x8b6a45, belly:0xd8c6a6, chest:0.23, hip:0.21, len:0.75, leg:0.66, lr:0.042, neck:[.3,.24,.12], head:[.12,.055,.21], headDrop:0, ear:0.13, earR:0.038, tail:[.15,.035,.4], horns:true },
  'זאב אפר': { back:0x2b1a18, belly:0x6a3a2a, chest:0.29, hip:0.24, len:0.95, leg:0.68, lr:0.06, neck:[.22,.25,.19], head:[.19,.065,.32], headDrop:0, ear:0.15, earR:0.06, tail:[.6,.1,-.6] },
};

const cache = {};
function geometry(name) {
  if (cache[name]) return cache[name];
  // an animal without its own shape borrows the wolf's, so it can never crash the game
  const s = SPEC[name] || SPEC['זאב'], y = s.leg + s.chest*.85, fz = s.len*.45, bz = -s.len*.45;
  const [nu, nf, nr] = s.neck, [hr, mr, ml] = s.head;
  const hy = y + nu + s.headDrop, hz = fz + nf;
  const back = new THREE.Color(s.back), belly = new THREE.Color(s.belly);
  const noise = (x, yy, z) => Math.sin(x*31+z*17)*Math.sin(yy*29-z*23)*.5 + Math.sin(z*11+x*7)*.5;
  const paint = (C, x, yy, z, ny) => {
    const under = THREE.MathUtils.smoothstep(-ny + (y - yy)/s.chest*.4, .05, .85);
    C.copy(back).lerp(belly, under).multiplyScalar(1 + noise(x, yy, z)*.13);
    if (z > hz + hr*.6 && name === 'שועל' && yy < hy) C.copy(belly);
    if (name === 'צבי' && z < bz - s.hip*.45) C.setRGB(.85, .8, .7);
  };
  const body = [
    [0, y, bz+s.hip*.3, 0, y+.01, 0, s.hip, s.hip*.92],
    [0, y+.01, 0, 0, y+(name==='חזיר בר'?.05:0), fz-s.chest*.3, s.hip*.92, s.chest],
    [0, y+s.chest*.2, fz-s.chest*.4, 0, hy, hz-hr*.4, nr*1.15, nr*.8],
    [0, hy, hz-hr*.2, 0, hy, hz+hr*.25, hr, hr*.85],
    [0, hy-hr*.22, hz+hr*.4, 0, hy-hr*.42, hz+ml, hr*.55, mr],
  ];
  if (s.mane) body.push([0, y+s.chest*.62, fz-.1, 0, y+s.hip*.75, bz+.2, .09, .04]);
  const [tl, tr, ta] = s.tail;
  body.push([0, y+s.hip*.35, bz-s.hip*.35, 0, y+s.hip*.35 + Math.sin(ta)*tl, bz - s.hip*.35 - Math.cos(ta)*tl, name==='שועל'?tr*.55:tr, name==='שועל'?tr*.3:tr*.6]);
  if (name === 'שועל' || name === 'זאב') body.push([0, y+s.hip*.35+Math.sin(ta)*tl*.45, bz-s.hip*.35-Math.cos(ta)*tl*.45, 0, y+s.hip*.35+Math.sin(ta)*tl*.6, bz-s.hip*.35-Math.cos(ta)*tl*.6, tr, tr*.85]);
  for (const e of [-1, 1]) body.push([e*hr*.55, hy+hr*.6, hz-hr*.1, e*hr*(name==='ארנבת'?.7:1.05), hy+hr*.6+s.ear, hz-hr*.35, s.earR, .008]);
  const cell = Math.max(.012, s.chest/9.5);
  const g = { s, y, fz, bz, hy, hz, body: skin(body, cell, s.chest*.35, paint) };
  const legPaint = (C, x, yy) => { C.copy(back).lerp(belly, .1).multiplyScalar(.9); if (yy < -s.leg*.55) C.setHex(s.socks ?? s.back).multiplyScalar(s.socks ? 1 : .7); };
  const top = s.leg*.55 + s.chest*.45, low = s.leg - s.leg*.55;
  // upper leg hangs from y=0 (hip), lower from the knee
  g.upper = [true, false].map(front => skin([[0, .04, 0, 0, -top*.45, 0, s.chest*(front?.36:.42), s.lr*1.45], [0, -top*.4, 0, 0, -top, front?.02:-.06, s.lr*1.45, s.lr]], cell*.8, s.lr, (C, x, yy) => C.copy(back).multiplyScalar(.95)));
  g.lower = [true, false].map(front => skin([[0, 0, front?.02:-.06, 0, -low+s.lr, front?0:.01, s.lr, s.lr*.65], [0, -low+s.lr*.8, 0, 0, -low+s.lr*.6, s.lr*1.3, s.lr*.85, s.lr*.55]], cell*.7, s.lr*.5, (C, x, yy) => { C.copy(back).multiplyScalar(.85); if (yy < -low*.45) C.setHex(s.socks ?? 0x241c16); }));
  g.top = top; g.low = low;
  return cache[name] = g;
}

export function animal(def) {
  const g = geometry(def.name), s = g.s, root = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ vertexColors:true, map:fur(), roughness:.95 });
  m.color.setScalar(1.35);
  const mesh = (geo, parent, x = 0, y = 0, z = 0, material = m) => { const q = new THREE.Mesh(geo, material); q.position.set(x, y, z); q.castShadow = true; parent.add(q); return q; };
  mesh(g.body, root);
  const eye = new THREE.MeshStandardMaterial({ color:0x0c0705, roughness:.08 }), nose = new THREE.MeshStandardMaterial({ color:0x1a1110, roughness:.45 });
  const [hr, mr, ml] = s.head;
  for (const e of [-1, 1]) mesh(new THREE.SphereGeometry(hr*.14, 10, 8), root, e*hr*.74, g.hy+hr*.2, g.hz+hr*.42, eye);
  mesh(new THREE.SphereGeometry(mr*.75, 10, 8), root, 0, g.hy-hr*.42, g.hz+ml+mr*.45, nose);
  const ivory = new THREE.MeshStandardMaterial({ color:0xd9cba8, roughness:.4 });
  const curve = (pts, r, material) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 10, r, 6), root, 0, 0, 0, material);
  if (s.tusk) for (const e of [-1, 1]) curve([[e*mr*.8, g.hy-hr*.6, g.hz+ml*.75], [e*mr*1.6, g.hy-hr*.55, g.hz+ml*.9], [e*mr*1.5, g.hy-hr*.15, g.hz+ml*.85]], .014, ivory);
  if (s.horns) for (const e of [-1, 1]) curve([[e*.04, g.hy+hr*.7, g.hz], [e*.08, g.hy+.24, g.hz-.05], [e*.12, g.hy+.36, g.hz-.02], [e*.1, g.hy+.45, g.hz+.05]], .013, new THREE.MeshStandardMaterial({ color:0x54432c, roughness:.7 }));
  if (s.quills) {
    const geo = new THREE.ConeGeometry(.006, 1, 4); geo.translate(0, .5, 0);
    const q = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness:.6 }), 420), o = new THREE.Object3D(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 420; i++) {
      const a = (Math.random()-.5)*2.9, z = g.bz + Math.random()*s.len*.95;
      o.position.set(Math.sin(a)*s.hip*.85, g.y + Math.cos(a)*s.hip*.85, z);
      o.quaternion.setFromUnitVectors(up, new THREE.Vector3(Math.sin(a)*.8, Math.cos(a)*.8, -.9 - Math.random()*.6).normalize());
      o.scale.set(1, .14 + Math.random()*.2, 1); o.updateMatrix(); q.setMatrixAt(i, o.matrix); q.setColorAt(i, c.set(i%3 ? 0x181310 : 0xd8d0c0));
    }
    q.frustumCulled = false; root.add(q);
  }
  const legs = [];
  for (const [i, sz] of [g.fz - s.chest*.55, g.bz + s.hip*.45].entries()) for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx*s.chest*.62, g.top + g.low, sz); root.add(hip);
    mesh(g.upper[i], hip);
    const knee = new THREE.Group(); knee.position.y = -g.top; hip.add(knee); mesh(g.lower[i], knee);
    legs.push({ hip, knee, phase:(sx > 0 ? 0 : Math.PI) + i*Math.PI*.85, front:i === 0 });
  }
  let t = Math.random()*9;
  root.userData.update = (dt, speed) => {
    t += dt*(speed ? 2 + speed*1.6 : 1);
    for (const l of legs) {
      const a = speed ? Math.sin(t + l.phase) : 0, lift = speed ? Math.max(0, Math.cos(t + l.phase)) : 0;
      l.hip.rotation.x = -a*Math.min(.65, .25 + speed*.07);
      l.knee.rotation.x = lift*(l.front ? 1.1 : -.8);
    }
  };
  return root;
}
