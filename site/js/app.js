/* Monitor de Teleconexões: lógica das seções. Licença MIT. */
'use strict';
let D, F, SST4, SST2, NM, PREC, HOV, C3;
let LASTK, K4, K2, KP, KH, NMK0;
let S;
const LSK = 'mtc-cfg-v1';
const ser = {};
const CATS = ['ENOS', 'Pacífico', 'Atlântico', 'Índico', 'Global', 'Atmosfera HS', 'Atmosfera HN', 'Estratosfera'];
const MAIN = ['n34', 'n12', 'n4', 'tni', 'hc', 'soi', 'pdo', 'tna', 'tsa', 'atldip', 'atl3', 'swatl', 'saodi', 'dmi', 'siod', 'amo', 'gsst', 'aao', 'ao', 'nao', 'pna', 'qbo'];
const PRESETS = {
  padrao: { n: 'Padrão', w: { n34: 2, n12: 1, n4: 1, hc: 1, pdo: 1, tna: 1, tsa: 1, dmi: 1, aao: 1 } },
  enos: { n: 'Só ENOS', w: { n34: 2, n12: 1, n4: 1, hc: 1, soi: 1 } },
  atl: { n: 'Atlântico', w: { n34: 1, tna: 2, tsa: 2, atl3: 1, swatl: 1, saodi: 1 } },
  sul: { n: 'Sul da América do Sul', w: { n34: 2, n12: 1, aao: 2, swatl: 1, saodi: 1, itsmrg2: 1 } },
  amplo: { n: 'Amplo', w: { n34: 2, n12: 1, n4: 1, hc: 1, pdo: 1, tna: 1, tsa: 1, swatl: 1, dmi: 1, siod: 1, aao: 1, qbo: 1 } }
};
const AREG = {
  trop: { n: 'Trópicos (30°S–30°N)', lo: [0, 360], la: [-30, 30] },
  pac: { n: 'Pacífico tropical', lo: [120, 280], la: [-30, 30] },
  pacatl: { n: 'Pacífico + Atlântico tropicais', lo: [120, 380], la: [-30, 30] },
  atl: { n: 'Atlântico (40°S–30°N)', lo: [290, 380], la: [-40, 30] },
  sam: { n: 'Oceanos ao redor da Am. do Sul', lo: [240, 350], la: [-50, 15] },
  glob: { n: 'Global (60°S–60°N)', lo: [0, 360], la: [-60, 60] }
};
const PREG = {
  sul: { n: 'Sul do Brasil', la: [-34, -22], lo: [302, 312] },
  se: { n: 'Sudeste do Brasil', la: [-25, -14], lo: [307, 320] },
  co: { n: 'Centro-Oeste', la: [-24, -8], lo: [299, 313] },
  ne: { n: 'Nordeste do Brasil', la: [-18, -2], lo: [313, 325] },
  am: { n: 'Amazônia', la: [-10, 5], lo: [290, 310] },
  prata: { n: 'Bacia do Prata', la: [-35, -15], lo: [298, 315] }
};
const FIELDS = {
  sst: { n: 'TSM observada (ERSST v5)', unit: '°C', sc: { step: 0.5, n: 6, ramp: 'rdbu' }, dec: 1 },
  nm_tmpsfc: { n: 'TSM prevista (NMME)', unit: '°C', sc: { step: 0.5, n: 6, ramp: 'rdbu' }, dec: 1, v: 'tmpsfc' },
  nm_prate: { n: 'Chuva prevista (NMME)', unit: 'mm/dia', sc: { step: 0.5, n: 6, ramp: 'brbg' }, dec: 1, v: 'prate' },
  nm_tmp2m: { n: 'Temperatura a 2 m prevista (NMME)', unit: '°C', sc: { step: 0.5, n: 6, ramp: 'rdbu' }, dec: 1, v: 'tmp2m' },
  nm_z200: { n: 'Altura de 200 hPa prevista (NMME)', unit: 'm', sc: { step: 10, n: 6, ramp: 'rdbu' }, dec: 0, v: 'z200' },
  prec: { n: 'Chuva observada (PREC/L)', unit: 'mm/dia', sc: { step: 0.5, n: 6, ramp: 'brbg' }, dec: 1 }
};
const S0 = {
  oFld: 'sst', oMon: null, oReg: 'glob', oBox: true, oPt: null, hBasin: 'pac', hN: 36,
  iSel: 'n34', iPer: '10', iUnit: 'v',
  preset: 'padrao', aMet: 'mix', aRef: null, aW: 6, aF: 3, aWf: 0.5, aN: 6, aFrom: 1950, aReg: 'pacatl', aWt: 'eq', aDet: false, wts: PRESETS.padrao.w, excl: [],
  aTrajI: 'n34', aCmpMode: 'win', aMMon: null, aMWho: 'comp', aMReg: 'glob', aPSea: '1-3', aPReg: 'sam', aPUnit: 'mm',
  tIdx: 'n34', tSea: 's10', tFld: 'sst', tLag: 0, tYrs: '1950', tKind: 'r', tReg: 'glob', tDet: true,
  xSea: 's10', xLag: 0, xGrp: 'main', nVar: 'nm_tmpsfc', nSea: 'm0', nReg: 'glob', nEu: 'mean', pPIdx: 'n34', vIdx: 'n34'
};
const save = () => store.set(LSK, S);

/* ------------------------------------------------------------------ acesso às séries */
function prepSeries() {
  for (const [id, it] of Object.entries(D.idx)) {
    const k0 = ymk(it.start), s = { id, it, k0, v: it.v, z: it.z };
    let li = it.v.length - 1; while (li >= 0 && it.v[li] == null) li--;
    s.last = k0 + li;
    if (it.fc) { s.fk0 = ymk(it.fc.start); s.fv = it.fc.v; s.fz = it.fc.z; s.fsd = it.fc.sdz; s.fm = it.fc.meth; s.fk1 = s.fk0 + s.fv.length - 1; }
    ser[id] = s;
  }
}
const ov = (id, k) => { const s = ser[id]; if (!s) return null; const i = k - s.k0; return i >= 0 && i < s.v.length ? s.v[i] : null; };
const oz = (id, k) => { const s = ser[id]; if (!s) return null; const i = k - s.k0; return i >= 0 && i < s.z.length ? s.z[i] : null; };
const fv = (id, k) => { const s = ser[id]; if (!s || s.fk0 == null) return null; const i = k - s.fk0; return i >= 0 && i < s.fv.length ? s.fv[i] : null; };
const fzz = (id, k) => { const s = ser[id]; if (!s || s.fk0 == null) return null; const i = k - s.fk0; return i >= 0 && i < s.fz.length ? s.fz[i] : null; };
const vAny = (id, k) => ov(id, k) ?? fv(id, k);
const TR = {};
function trend(id) {
  if (TR[id]) return TR[id];
  const s = ser[id]; let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  s.z.forEach((z, i) => { if (z == null) return; const x = s.k0 + i; n++; sx += x; sy += z; sxx += x * x; sxy += x * z; });
  const b = n > 24 ? (n * sxy - sx * sy) / (n * sxx - sx * sx) : 0, a = n ? (sy - b * sx) / n : 0;
  return (TR[id] = { a, b });
}
function Z(id, k, useFc = true, detr = S.aDet) {
  let z = oz(id, k);
  if (z == null && useFc) z = fzz(id, k);
  if (z == null) return null;
  if (detr) { const t = trend(id); z -= t.a + t.b * k; }
  return z;
}
const nameOf = id => D.idx[id]?.name || id;
const unitOf = id => D.idx[id]?.unit || '';
const decOf = id => (unitOf(id) === 'm/s' || unitOf(id) === 'Pa' ? 1 : unitOf(id) === 'σ' ? 2 : 2);
const vfmt = (id, v) => fmtS(v, unitOf(id) === 'Pa' ? 0 : unitOf(id) === 'm/s' ? 1 : 2);

/* ------------------------------------------------------------------ campos */
const cacheF = new Map();
function cget(key, fn) { if (cacheF.has(key)) return cacheF.get(key); const v = fn(); if (cacheF.size > 600) cacheF.clear(); cacheF.set(key, v); return v; }
function sst4(k) {
  const t = k - K4; if (t < 0 || t >= F.sst4.n) return null;
  return cget('s4' + k, () => {
    const oc = F.g4.ocean, n = oc.length, a = new Float32Array(F.g4.nlat * F.g4.nlon).fill(NaN), q = F.q, o = t * n;
    for (let c = 0; c < n; c++) { const v = SST4[o + c]; if (v !== -128) a[oc[c]] = v * q; }
    return a;
  });
}
function sst2(k) {
  const t = k - K2; if (t < 0 || t >= F.sst2.n) return null;
  return cget('s2' + k, () => {
    const oc = F.g2.ocean, n = oc.length, a = new Float32Array(F.g2.nlat * F.g2.nlon).fill(NaN), q = F.q, o = t * n;
    for (let c = 0; c < n; c++) { const v = SST2[o + c]; if (v !== -128) a[oc[c]] = v * q; }
    return a;
  });
}
function nmmeVar(v) { let off = 0; for (const m of F.nmme.vars) { if (m.var === v) return { ...m, off, k0: ymk(m.start) }; off += m.n * F.g2.nlat * F.g2.nlon; } return null; }
function nmme(v, k) {
  const m = nmmeVar(v); if (!m) return null; const t = k - m.k0; if (t < 0 || t >= m.n) return null;
  return cget('n' + v + k, () => {
    const N = F.g2.nlat * F.g2.nlon, a = new Float32Array(N), o = m.off + t * N;
    for (let i = 0; i < N; i++) { const x = NM[o + i]; a[i] = x === -128 ? NaN : x * m.q; }
    return a;
  });
}
/* modelos europeus (Copernicus C3S): campos na grade 2° e índices por modelo */
function c3sVar(v, src) { if (!F.c3s) return null; let off = 0; for (const m of F.c3s.vars) { if (m.var === v && m.src === src) return { ...m, off, k0: ymk(m.start) }; off += m.n * F.g2.nlat * F.g2.nlon; } return null; }
function c3sFld(v, src, k) {
  const m = c3sVar(v, src); if (!m) return null; const t = k - m.k0; if (t < 0 || t >= m.n) return null;
  return cget('c' + v + src + k, () => {
    const N = F.g2.nlat * F.g2.nlon, a = new Float32Array(N), o = m.off + t * N;
    for (let i = 0; i < N; i++) { const x = C3[o + i]; a[i] = x === -128 ? NaN : x * m.q; }
    return a;
  });
}
const euIdx = id => D.c3s?.idx?.[id] || null;
const euVal = (id, k) => { const e = euIdx(id); if (!e) return null; const i = k - ymk(e.start); return i >= 0 && i < e.mean.length ? e.mean[i] : null; };
// previsão do NMME (só quando o método do mês é NMME, não regressão)
const nmVal = (id, k) => { const s = ser[id]; if (!s || s.fk0 == null) return null; const i = k - s.fk0; return i >= 0 && i < s.fv.length && String(s.fm[i] || '').startsWith('NMME') ? s.fv[i] : null; };
const zOf = (id, k, v) => { const it = D.idx[id], m = kM(k); return isNum(v) && isNum(it?.sd?.[m]) ? (v - it.mu[m]) / it.sd[m] : null; };
const PLUME_IDS = ['n34', 'oni', 'n12', 'n3', 'n4', 'tni', 'tna', 'tsa', 'atldip', 'atl3', 'saodi', 'swatl', 'dmi', 'siod', 'amo', 'gsst'];
function nmme4(k) {
  return cget('n4' + k, () => {
    const a2 = nmme('tmpsfc', k); if (!a2) return null;
    const g4 = F.g4, g2 = F.g2, a = new Float32Array(g4.nlat * g4.nlon).fill(NaN), oc = new Set(g4.ocean);
    for (let i = 0; i < g4.nlat; i++) for (let j = 0; j < g4.nlon; j++) {
      const c = i * g4.nlon + j; if (!oc.has(c)) continue; let s = 0, n = 0;
      for (const [di, dj] of [[0, 0], [0, 1], [1, 0], [1, 1]]) { const v = a2[(2 * i + di) * g2.nlon + 2 * j + dj]; if (v === v) { s += v; n++; } }
      if (n) a[c] = s / n;
    }
    return a;
  });
}
function prec(k) {
  const P = F.prec; if (!P) return null; const t = k - KP; if (t < 0 || t >= P.n) return null;
  return cget('p' + k, () => {
    const L = P.land, n = L.length, a = new Float32Array(P.nlat * P.nlon).fill(NaN), o = t * n;
    for (let c = 0; c < n; c++) { const v = PREC[o + c]; if (v !== -128) a[L[c]] = v * P.q; }
    return a;
  });
}
const precClimFull = m => cget('pc' + m, () => { const P = F.prec, a = new Float32Array(P.nlat * P.nlon).fill(NaN); P.land.forEach((c, i) => { a[c] = P.clim[m][i]; }); return a; });
const latOf = (g, i) => g.lat0 + i * g.dlat, lonOf = (g, j) => g.lon0 + j * g.dlon;
const W4 = () => cget('w4', () => { const g = F.g4, w = new Float32Array(g.nlat * g.nlon); for (let i = 0; i < g.nlat; i++) for (let j = 0; j < g.nlon; j++) w[i * g.nlon + j] = Math.cos(latOf(g, i) * Math.PI / 180); return w; });
function cellsIn(g, la, lo, key) {
  return cget('cells' + key + g.nlat, () => {
    const out = [];
    for (let i = 0; i < g.nlat; i++) { const a = latOf(g, i); if (a < la[0] || a > la[1]) continue; for (let j = 0; j < g.nlon; j++) { const b = lonOf(g, j); if ((b >= lo[0] && b <= lo[1]) || (b + 360 >= lo[0] && b + 360 <= lo[1])) out.push(i * g.nlon + j); } }
    return out;
  });
}
function relField(a, key) {
  return cget('rel' + key, () => {
    const g = F.g4, w = W4(), cells = cellsIn(g, [-60, 60], [0, 360], 'g60'); let s = 0, n = 0;
    for (const c of cells) { const v = a[c]; if (v === v) { s += v * w[c]; n += w[c]; } }
    const m = n ? s / n : 0, b = new Float32Array(a.length); for (let i = 0; i < a.length; i++) b[i] = a[i] - m; return b;
  });
}
function field4(k, detr = S.aDet, allowFc = true) {
  let a = sst4(k), key = 'o' + k;
  if (!a && allowFc && k > LASTK) { a = nmme4(k); key = 'f' + k; }
  if (!a) return null;
  return detr ? relField(a, key) : a;
}
/* caminho rápido para a busca de análogos: lê o arquivo compactado sem montar a grade inteira */
let COL4 = null, GM4 = null;
function col4() { if (COL4) return COL4; COL4 = new Int32Array(F.g4.nlat * F.g4.nlon).fill(-1); F.g4.ocean.forEach((c, i) => { COL4[c] = i; }); return COL4; }
function gm4() {
  if (GM4) return GM4;
  const g = F.g4, n = g.ocean.length, w = new Float32Array(n);
  g.ocean.forEach((c, i) => { const la = latOf(g, Math.floor(c / g.nlon)); w[i] = Math.abs(la) <= 60 ? Math.cos(la * Math.PI / 180) : 0; });
  GM4 = new Float32Array(F.sst4.n);
  for (let t = 0; t < F.sst4.n; t++) { let s = 0, ww = 0; const o = t * n; for (let i = 0; i < n; i++) { const v = SST4[o + i]; if (v !== -128 && w[i] > 0) { s += v * w[i]; ww += w[i]; } } GM4[t] = ww ? s / ww * F.q : 0; }
  return GM4;
}
function regCols(reg) {
  return cget('rc' + reg, () => {
    const R = AREG[reg] || AREG.trop, g = F.g4, C = col4(), cols = [], w = [];
    for (const c of cellsIn(g, R.la, R.lo, 'a' + reg)) { const p = C[c]; if (p < 0) continue; cols.push(p); w.push(Math.cos(latOf(g, Math.floor(c / g.nlon)) * Math.PI / 180)); }
    return { cols: Int32Array.from(cols), w: Float32Array.from(w) };
  });
}
function curVec(k, rc, detr) {
  const out = new Float32Array(rc.cols.length).fill(NaN), t = k - K4;
  if (t >= 0 && t < F.sst4.n) { const n = F.g4.ocean.length, o = t * n, m = detr ? gm4()[t] : 0; rc.cols.forEach((p, i) => { const v = SST4[o + p]; if (v !== -128) out[i] = v * F.q - m; }); return out; }
  if (k > LASTK) { const a = field4(k, detr); if (!a) return null; rc.cols.forEach((p, i) => { out[i] = a[F.g4.ocean[p]]; }); return out; }
  return null;
}
function pstatsPacked(a, rc, t, detr) {
  const n = F.g4.ocean.length, o = t * n, q = F.q, m = detr ? gm4()[t] : 0, cols = rc.cols, w = rc.w;
  let sw = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  for (let i = 0; i < cols.length; i++) {
    const x = a[i]; if (x !== x) continue; const v = SST4[o + cols[i]]; if (v === -128) continue;
    const y = v * q - m, ww = w[i]; sw += ww; sa += ww * x; sb += ww * y; saa += ww * x * x; sbb += ww * y * y; sab += ww * x * y;
  }
  if (sw === 0) return null;
  const ma = sa / sw, mb = sb / sw, va = saa / sw - ma * ma, vb = sbb / sw - mb * mb, cov = sab / sw - ma * mb;
  return { r: va > 0 && vb > 0 ? cov / Math.sqrt(va * vb) : null, rms: Math.sqrt(Math.max(0, (saa - 2 * sab + sbb) / sw)) };
}
function pstats(a, b, cells, w) {
  let sw = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  for (const c of cells) { const x = a[c], y = b[c]; if (x !== x || y !== y) continue; const ww = w[c]; sw += ww; sa += ww * x; sb += ww * y; saa += ww * x * x; sbb += ww * y * y; sab += ww * x * y; }
  if (sw === 0) return null;
  const ma = sa / sw, mb = sb / sw, va = saa / sw - ma * ma, vb = sbb / sw - mb * mb, cov = sab / sw - ma * mb;
  return { r: va > 0 && vb > 0 ? cov / Math.sqrt(va * vb) : null, rms: Math.sqrt(Math.max(0, (saa - 2 * sab + sbb) / sw)) };
}

/* ------------------------------------------------------------------ análogos */
function cfgNow() {
  return { T: S.aRef ?? LASTK, W: S.aW, F: S.aF, wf: S.aWf, met: S.aMet, wts: S.wts, reg: S.aReg, detr: S.aDet, from: S.aFrom, N: S.aN, wt: S.aWt, excl: S.excl };
}
function analogs(c, extraExcl = []) {
  const T = c.T, y0 = kY(T), ms = [];
  for (let k = T - c.W + 1; k <= T; k++) ms.push({ k, w: 1, fc: false });
  for (let k = T + 1; k <= T + c.F; k++) ms.push({ k, w: c.wf, fc: true });
  const useIdx = c.met !== 'fld', useFld = c.met !== 'idx';
  const ids = Object.entries(c.wts).filter(([id, w]) => w > 0 && ser[id]);
  const cur = [];
  if (useIdx) for (const m of ms) for (const [id, w] of ids) { const z = Z(id, m.k, true, c.detr); if (z != null) cur.push({ id, k: m.k, z, w: w * m.w }); }
  const wAll = cur.reduce((s, x) => s + x.w, 0);
  const rc = useFld ? regCols(c.reg) : null;
  const fcur = useFld ? ms.map(m => curVec(m.k, rc, c.detr)) : [];
  const yMax = kY(LASTK), out = [];
  for (let y = c.from; y <= yMax; y++) {
    if (y === y0 || extraExcl.includes(y)) continue;
    const dy = (y0 - y) * 12;
    if (T - dy > LASTK) continue;
    let d = null, r = null, rms = null;
    if (useIdx && cur.length) {
      let sw = 0, sd = 0;
      for (const x of cur) { const z = Z(x.id, x.k - dy, false, c.detr); if (z == null) continue; sd += x.w * (x.z - z) ** 2; sw += x.w; }
      if (sw >= 0.6 * wAll) d = Math.sqrt(sd / sw);
    }
    if (useFld) {
      let sr = 0, sq = 0, sw = 0;
      ms.forEach((m, i) => { const a = fcur[i]; if (!a) return; const t = m.k - dy - K4; if (t < 0 || t >= F.sst4.n) return; const p = pstatsPacked(a, rc, t, c.detr); if (!p || p.r == null) return; sr += m.w * p.r; sq += m.w * p.rms; sw += m.w; });
      if (sw > 0) { r = sr / sw; rms = sq / sw; }
    }
    const sI = d != null ? 100 * Math.exp(-d * d / 2) : null, sF = r != null ? 100 * r : null;
    let score = c.met === 'idx' ? sI : c.met === 'fld' ? sF : (sI != null && sF != null ? (sI + sF) / 2 : null);
    if (score == null) continue;
    out.push({ y, dy, d, r, rms, sI, sF, score });
  }
  out.sort((a, b) => b.score - a.score);
  return out;
}
function pickTop(list, c) {
  const top = list.filter(a => !(c.excl || []).includes(a.y)).slice(0, c.N);
  const tot = top.reduce((s, a) => s + (c.wt === 'sim' ? Math.max(1, a.score) ** 2 : 1), 0);
  top.forEach(a => { a.w = (c.wt === 'sim' ? Math.max(1, a.score) ** 2 : 1) / tot; });
  return top;
}
function compZ(top, id, k, detr = S.aDet) { let s = 0, w = 0; for (const a of top) { const z = Z(id, k - a.dy, false, detr); if (z == null) continue; s += a.w * z; w += a.w; } return w > 0.5 ? s / w : null; }
function compV(top, id, k) { let s = 0, w = 0; for (const a of top) { const v = ov(id, k - a.dy); if (v == null) continue; s += a.w * v; w += a.w; } return w > 0.5 ? s / w : null; }
function compField(top, k, getter, size) {
  const m = new Float32Array(size).fill(NaN), sw = new Float32Array(size), arr = [];
  for (const a of top) { const f = getter(k - a.dy); if (f) arr.push([a.w, f]); }
  if (!arr.length) return null;
  for (let i = 0; i < size; i++) { let s = 0, w = 0; for (const [ww, f] of arr) { const v = f[i]; if (v === v) { s += ww * v; w += ww; } } if (w > 0.5) { m[i] = s / w; sw[i] = w; } }
  return m;
}
let AN = null;
const crossYear = T => kM(T) >= 6;
const yLab = (y, T) => crossYear(T) ? `${y}/${String(y + 1).slice(2)}` : String(y);

/* ------------------------------------------------------------------ ENOS: rótulos */
function ensoClass(v) {
  if (!isNum(v)) return '';
  const a = Math.abs(v), nino = v > 0;
  if (a < 0.5) return 'neutro';
  const s = a >= 2 ? 'muito forte' : a >= 1.5 ? 'forte' : a >= 1 ? (nino ? 'moderado' : 'moderada') : (nino ? 'fraco' : 'fraca');
  return (nino ? 'El Niño ' : 'La Niña ') + s;
}
function rankMonth(id, k) {
  const v = ov(id, k); if (v == null) return null; let hi = 0, n = 0;
  for (let y = 1950; y <= kY(k); y++) { const x = ov(id, y * 12 + kM(k)); if (x == null) continue; n++; if (x > v) hi++; }
  return { hi: hi + 1, lo: n - hi, n };
}
const lastObs = id => ser[id]?.last;

/* ------------------------------------------------------------------ cabeçalho e panorama */
function renderHead() {
  const g = D.meta;
  $('#stamp').textContent = `dados até ${lab(LASTK)} · atualizado em ${g.generated}`;
  const n34 = lastObs('n34'), oniK = lastObs('oni'), oni = ov('oni', oniK), v34 = ov('n34', n34);
  const tni = ov('tni', lastObs('tni'));
  const fcK = ser.n34.fk0 != null ? Array.from({ length: ser.n34.fv.length }, (_, i) => ser.n34.fk0 + i) : [];
  const endK = fcK.find(k => fv('n34', k) < 0.5 && fv('n34', k) > -0.5);
  let h;
  const cls = ensoClass(oni ?? v34);
  if (cls === 'neutro') h = `ENOS neutro: Niño 3.4 em ${fmtS(v34, 1)} °C em ${lab(n34)}`;
  else h = `${cls[0].toUpperCase() + cls.slice(1)}${Math.abs(tni) > 1 ? (tni > 0 ? ' de padrão leste' : ' de padrão central') : ''}`;
  if (cls !== 'neutro' && fcK.length) {
    const trendFc = Math.abs(fv('n34', fcK[fcK.length - 1])) < Math.abs(v34) ? 'enfraquecimento' : 'fortalecimento';
    h += `; NMME indica ${trendFc}` + (endK != null ? ` e volta à neutralidade por ${lab(endK)}` : ` até ${lab(fcK[fcK.length - 1])}`);
  }
  $('#headline').textContent = h;
  $('#subhead').textContent = `Panorama de ${labL(LASTK)} com previsões NMME (${lab(ymk(g.nmme_init))}) e GEFS (${g.status.GEFS ? g.status.GEFS.split('-').reverse().slice(0, 2).join('/') : '–'}).`;
  const k = (t, v, s, href) => `<a class="kpi" href="#indices" data-i="${href || ''}"><span class="k">${t}</span><b>${v}</b><span class="s">${s}</span></a>`;
  const hcK = lastObs('hc'), hc = ov('hc', hcK), hc3 = ov('hc', hcK - 2);
  const dip = ov('atldip', lastObs('atldip')), aao = ov('aao', lastObs('aao')), dmi = ov('dmi', lastObs('dmi')), qbo = ov('qbo', lastObs('qbo'));
  const ga = D.gefs?.aao, mj = D.mjo;
  let h2 = '';
  h2 += k(`Niño 3.4 · ${lab(n34)}`, `${fmtS(v34, 2)} °C`, `${fmtS(oz('n34', n34), 1)}σ`, 'n34');
  if (oni != null) h2 += k(`ONI · ${SEAS3[kM(oniK)]} ${kY(oniK)}`, fmtS(oni, 2), ensoClass(oni), 'oni');
  if (tni != null) h2 += k('TNI (tipo do evento)', fmtS(tni, 2), tni > 0.5 ? 'mais quente no leste' : tni < -0.5 ? 'mais quente no centro' : 'misto', 'tni');
  if (hc != null) h2 += k(`Calor 0–300 m · ${lab(hcK)}`, `${fmtS(hc, 2)} °C`, hc3 != null ? (hc < hc3 - 0.1 ? `caindo (${fmtS(hc3, 1)} em ${lab(hcK - 2)})` : hc > hc3 + 0.1 ? `subindo (${fmtS(hc3, 1)} em ${lab(hcK - 2)})` : 'estável') : '', 'hc');
  if (dip != null) h2 += k('Dipolo do Atlântico', `${fmtS(dip, 2)} °C`, Math.abs(dip) < 0.3 ? 'neutro' : dip > 0 ? 'norte mais quente' : 'sul mais quente', 'atldip');
  if (aao != null) h2 += k(`AAO · ${lab(lastObs('aao'))}`, fmtS(aao, 2), ga ? `GEFS ${lab(ymk(ga.month))}: ${fmtS(ga.month_est, 1)}` : '', 'aao');
  if (dmi != null) h2 += k('IOD (DMI)', `${fmtS(dmi, 2)} °C`, dmi >= 0.4 ? 'positivo' : dmi <= -0.4 ? 'negativo' : 'neutro', 'dmi');
  if (mj) { const i = mj.dates.length - 1; h2 += k(`MJO · ${mj.dates[i].slice(8)}/${mj.dates[i].slice(5, 7)}`, mj.amp[i] < 1 ? 'fraca' : `fase ${mjoPhase(mj.x[i], mj.y[i])}`, `amplitude ${fmt(mj.amp[i], 1)}`, ''); }
  if (qbo != null) h2 += k('QBO 30 hPa', `${fmtS(qbo, 1)} m/s`, qbo > 0 ? 'fase de oeste' : 'fase de leste', 'qbo');
  $('#kpis').innerHTML = h2;
  $$('#kpis a').forEach(a => a.addEventListener('click', e => { const i = a.dataset.i; if (!i) { e.preventDefault(); $('#previsoes').scrollIntoView(); return; } S.iSel = i; $('#iSel').value = i; renderIndex(); save(); }));
}
function insights() {
  const L = [], K = id => lastObs(id), V = id => ov(id, K(id)), zz = id => oz(id, K(id));
  const rec = (id) => { const r = rankMonth(id, K(id)); if (!r) return ''; if (r.hi === 1) return `, a maior para ${MESF[kM(K(id))]} desde 1950`; if (r.lo === 1) return `, a menor para ${MESF[kM(K(id))]} desde 1950`; if (r.hi <= 3) return `, a ${r.hi}ª maior para o mês desde 1950`; if (r.lo <= 3) return `, a ${r.lo}ª menor para o mês desde 1950`; return ''; };
  const oniK = K('oni');
  let t = `<b>ENOS:</b> Niño 3.4 em ${fmtS(V('n34'), 2)} °C em ${lab(K('n34'))} (${fmtS(zz('n34'), 1)}σ${rec('n34')})`;
  if (oniK) t += `; ONI ${fmtS(ov('oni', oniK), 2)} em ${SEAS3[kM(oniK)]}: ${ensoClass(ov('oni', oniK))}`;
  t += `. Niño 1+2 ${fmtS(V('n12'), 2)} °C${rec('n12')}; Niño 4 ${fmtS(V('n4'), 2)} °C; TNI ${fmtS(V('tni'), 1)}`;
  t += V('tni') > 0.5 ? ' (aquecimento concentrado no leste).' : V('tni') < -0.5 ? ' (aquecimento concentrado no centro do Pacífico).' : '.';
  const wk = D.weekly?.rows?.slice(-1)[0];
  if (wk) t += ` Na semana de ${wk[0].slice(8)}/${wk[0].slice(5, 7)} (OISST), Niño 3.4 ${fmtS(wk[1][2], 1)} °C e Niño 1+2 ${fmtS(wk[1][0], 1)} °C.`;
  L.push(t);
  const hcK = K('hc');
  if (hcK) { const a = V('hc'), b = ov('hc', hcK - 3); L.push(`<b>Subsuperfície:</b> conteúdo de calor de 0–300 m (180°–100°W) em ${fmtS(a, 2)} °C em ${lab(hcK)}` + (b != null ? `, ${a < b ? 'abaixo' : 'acima'} dos ${fmtS(b, 2)} °C de ${lab(hcK - 3)}. ${a < b - 0.3 && V('n34') > 0.5 ? 'A descarga de calor costuma anteceder o enfraquecimento do El Niño.' : a > b + 0.3 && V('n34') < 0.5 ? 'O recarregamento de calor costuma anteceder aquecimento da superfície.' : ''}` : '.')); }
  if (ser.n34.fk0 != null) {
    const ks = Array.from({ length: ser.n34.fv.length }, (_, i) => ser.n34.fk0 + i);
    const ph = ks.map(k => `${lab(k)} ${fmtS(fv('n34', k), 1)}`).filter((_, i) => i % 2 === 0).join(', ');
    const end = ks.find(k => Math.abs(fv('n34', k)) < 0.5);
    let tx = `<b>Previsão do ENOS (NMME ${lab(ymk(D.meta.nmme_init))}):</b> Niño 3.4 ${ph} °C.`;
    if (end != null) tx += ` Volta à faixa neutra (±0,5 °C) em ${lab(end)}.`;
    const oo = ser.oni; if (oo?.fk0 != null) { const pk = oo.fv.reduce((a, v, i) => Math.abs(v) > Math.abs(a[0]) ? [v, i] : a, [0, 0]); tx += ` ONI previsto com pico de ${fmtS(pk[0], 1)} em ${SEAS3[kM(oo.fk0 + pk[1])]}.`; }
    const sd = ser.n34.fsd?.[3]; if (isNum(sd)) tx += ` Espalhamento entre modelos em ${lab(ks[3])}: ±${fmt(sd * D.idx.n34.sd[kM(ks[3])], 1)} °C.`;
    const ee = euIdx('n34');
    if (ee) { const ek = ymk(ee.start), kc = [...ee.mean.keys()].map(i => ek + i).filter(k => isNum(euVal('n34', k)) && isNum(nmVal('n34', k))).pop();
      if (kc != null) { const a = nmVal('n34', kc), b = euVal('n34', kc); tx += ` Modelos europeus (C3S, ${D.c3s.models.length} centros): ${fmtS(b, 1)} °C em ${lab(kc)}, contra ${fmtS(a, 1)} °C do NMME${Math.abs(b - a) >= 0.3 ? `, ${b > a ? 'mais quentes' : 'mais frios'}` : ', em linha'}.`; } }
    L.push(tx);
  }
  const dip = V('atldip');
  L.push(`<b>Atlântico:</b> TNA ${fmtS(V('tna'), 2)} °C, TSA ${fmtS(V('tsa'), 2)} °C, dipolo ${fmtS(dip, 2)} °C (${Math.abs(dip) < 0.3 ? 'neutro' : dip > 0 ? 'norte mais quente, desfavorece chuva no norte do Nordeste' : 'sul mais quente, favorece a ZCIT mais ao sul'}). Atlântico 3 ${fmtS(V('atl3'), 2)} °C (${fmtS(zz('atl3'), 1)}σ); costa Sul/Sudeste do Brasil ${fmtS(V('swatl'), 2)} °C; SAODI ${fmtS(V('saodi'), 2)} °C.`);
  L.push(`<b>Índico e Pacífico extratropical:</b> IOD ${fmtS(V('dmi'), 2)} °C (${V('dmi') >= 0.4 ? 'positivo' : V('dmi') <= -0.4 ? 'negativo' : 'neutro'}), SIOD ${fmtS(V('siod'), 2)} °C. PDO ${fmtS(V('pdo'), 2)} em ${lab(K('pdo'))}${(V('pdo') < -0.5 && V('n34') > 0.5) || (V('pdo') > 0.5 && V('n34') < -0.5) ? ', em fase oposta ao ENOS' : ''}.`);
  L.push(`<b>Global:</b> TSM média de 60°S a 60°N ${fmtS(V('gsst'), 2)} °C acima de 1991–2020${rec('gsst')}. Para separar ENOS de aquecimento, use "Remover aquecimento global" nos análogos.`);
  const g = D.gefs || {}, at = [];
  for (const id of ['aao', 'ao', 'nao', 'pna']) { if (V(id) == null) continue; let s = `${nameOf(id).split(' /')[0]} ${fmtS(V(id), 1)} em ${lab(K(id))}`; if (g[id]) s += ` (GEFS ${lab(ymk(g[id].month))}: ${fmtS(g[id].month_est, 1)})`; at.push(s); }
  L.push(`<b>Atmosfera:</b> ${at.join('; ')}.${V('aao') < -0.5 ? ' AAO negativa favorece passagem de frentes no sul da América do Sul.' : V('aao') > 0.5 ? ' AAO positiva tende a deslocar as frentes para o sul.' : ''}`);
  const mj = D.mjo; if (mj) { const i = mj.dates.length - 1, p = mjoPhase(mj.x[i], mj.y[i]); const reg = { 1: 'Hemisfério Ocidental e África', 2: 'Oceano Índico', 3: 'Oceano Índico', 4: 'Continente Marítimo', 5: 'Continente Marítimo', 6: 'Pacífico Oeste', 7: 'Pacífico Oeste', 8: 'Hemisfério Ocidental e África' }[p]; L.push(`<b>MJO:</b> ${mj.amp[i] < 1 ? `fraca (amplitude ${fmt(mj.amp[i], 1)})` : `fase ${p} (${reg}), amplitude ${fmt(mj.amp[i], 1)}`} em ${mj.dates[i].slice(8)}/${mj.dates[i].slice(5, 7)}.`); }
  const q = V('qbo');
  if (q != null) {
    let pk = K('qbo'); for (let k = K('qbo') - 5; k < K('qbo'); k++) { const x = ov('qbo', k); if (x != null && Math.sign(x) === Math.sign(q) && Math.abs(x) > Math.abs(ov('qbo', pk))) pk = k; }
    L.push(`<b>Estratosfera:</b> QBO ${q > 0 ? 'de oeste' : 'de leste'} em 30 hPa (${fmtS(q, 1)} m/s)${pk !== K('qbo') ? `, enfraquecendo desde o pico de ${lab(pk)} (${fmtS(ov('qbo', pk), 1)} m/s)` : ', ainda se intensificando'}.`);
  }
  if (AN && AN.top.length) {
    const T = AN.c.T, k3 = T + 3;
    L.push(`<b>Análogos (${PRESETS[S.preset]?.n?.toLowerCase() || 'configuração atual'}, ${AN.c.met === 'idx' ? 'índices' : AN.c.met === 'fld' ? 'padrão de TSM' : 'índices + TSM'}):</b> ${AN.top.slice(0, 5).map(a => yLab(a.y, T)).join(', ')}. No composto, Niño 3.4 em ${lab(k3)} fica em ${fmtS(compV(AN.top, 'n34', k3), 1)} °C, contra ${fmtS(vAny('n34', k3), 1)} °C do NMME.`);
  }
  return L;
}
function renderPanorama() {
  $('#ins').innerHTML = insights().map(t => `<li>${t}</li>`).join('');
  const rows = [];
  rows.push('<thead><tr><th>Índice</th><th>Último</th><th>Valor</th><th>σ</th><th>Δ 3 meses</th><th>24 meses + previsão</th><th>Próx. 3 meses (σ)</th><th>Fonte</th></tr></thead><tbody>');
  for (const cat of CATS) {
    const ids = Object.keys(D.idx).filter(id => D.idx[id].cat === cat); if (!ids.length) continue;
    rows.push(`<tr><td class="grp" colspan="8">${esc(cat)}</td></tr>`);
    for (const id of ids) {
      const it = D.idx[id], k = lastObs(id), stale = LASTK - k >= 2;
      const z = oz(id, k), z3 = oz(id, k - 3);
      const obs = Array.from({ length: 24 }, (_, i) => oz(id, k - 23 + i));
      const fc = ser[id].fk0 != null ? Array.from({ length: Math.min(9, ser[id].fk1 - k) }, (_, i) => fzz(id, k + 1 + i)) : [];
      const nx = [1, 2, 3].map(i => { const zz = oz(id, k + i) ?? fzz(id, k + i); return `<td class="c" style="${cellStyle(zz)}">${fmtS(zz, 1)}</td>`; }).join('');
      rows.push(`<tr class="click" data-i="${id}"><td title="${esc(it.desc)}">${esc(it.name)}</td><td>${lab(k)}${stale ? ' <span class="flag" title="Fonte atrasada">⚠</span>' : ''}</td><td>${vfmt(id, ov(id, k))} ${esc(it.unit === 'σ' ? '' : it.unit)}</td><td class="c" style="${cellStyle(z)}">${fmtS(z, 1)}</td><td>${fmtS(z != null && z3 != null ? z - z3 : null, 1)}</td><td>${spark(obs, fc)}</td>${nx}<td class="note">${esc(it.src)}</td></tr>`);
    }
  }
  $('#tStatus').innerHTML = rows.join('') + '</tbody>';
  $$('#tStatus tr.click').forEach(tr => tr.addEventListener('click', () => { S.iSel = tr.dataset.i; $('#iSel').value = S.iSel; renderIndex(); save(); $('#indices').scrollIntoView(); }));
}

/* ------------------------------------------------------------------ oceano */
function boxesAll() {
  return Object.entries(D.idx).filter(([, it]) => it.box).map(([id, it]) => ({ id, label: it.name, rects: it.box }));
}
function monthsFor(fld) {
  if (fld === 'sst') { const a = []; for (let k = LASTK; k >= K4; k--) a.push(k); return a; }
  if (fld === 'prec') { const a = []; for (let k = KP + F.prec.n - 1; k >= KP; k--) a.push(k); return a; }
  const m = nmmeVar(FIELDS[fld].v); return m ? Array.from({ length: m.n }, (_, i) => m.k0 + i) : [];
}
function fieldGrid(fld, k) {
  if (fld === 'sst') { const a2 = sst2(k); return a2 ? { g: F.g2, d: a2 } : { g: F.g4, d: sst4(k) }; }
  if (fld === 'prec') return { g: F.prec, d: prec(k) };
  return { g: F.g2, d: nmme(FIELDS[fld].v, k) };
}
function renderOceanControls() {
  $('#oFld').innerHTML = Object.entries(FIELDS).map(([k, f]) => `<option value="${k}">${esc(f.n)}</option>`).join('');
  $('#oFld').value = S.oFld;
  const ms = monthsFor(S.oFld);
  if (!ms.includes(S.oMon)) S.oMon = ms[0];
  $('#oMon').innerHTML = ms.map(k => `<option value="${k}">${lab(k)}</option>`).join('');
  $('#oMon').value = S.oMon;
}
function initRegionSelects() {
  for (const sel of ['#oReg', '#aMReg', '#tReg', '#nReg', '#aPReg']) $(sel).innerHTML = Object.entries(REG).map(([k, r]) => `<option value="${k}">${esc(r.n)}</option>`).join('');
  $('#oReg').value = S.oReg; $('#oBox').checked = S.oBox; $('#hBasin').value = S.hBasin; $('#hN').value = String(S.hN);
}
function renderOcean() {
  const f = FIELDS[S.oFld], k = S.oMon, { g, d } = fieldGrid(S.oFld, k);
  const isSst = S.oFld === 'sst' || S.oFld === 'nm_tmpsfc';
  drawMap($('#oMap'), { g, d, sc: f.sc, region: S.oReg, unit: f.unit, dec: f.dec, boxes: S.oBox && isSst ? boxesAll() : null, bg: S.oFld === 'prec' ? 'sea' : 'land', landFill: isSst, alt: `${f.n}, ${labL(k)}`, onClick: S.oFld === 'sst' ? (la, lo) => { S.oPt = [la, lo]; renderPoint(); save(); } : null });
  $('#oTitle').innerHTML = `${esc(f.n)} · ${labL(k)} <span>${S.oFld === 'sst' ? (sst2(k) ? 'grade de 2°' : 'grade de 4°') : S.oFld === 'prec' ? 'grade de 2,5°, só continentes' : `inicialização ${lab(ymk(D.meta.nmme_init))}, média do conjunto`} · anomalia em relação a 1991–2020</span>`;
  colorbar($('#oBar'), f.sc, f.unit, f.dec);
  renderPoint();
}
function renderPoint() {
  const el = $('#oPt'); if (!S.oPt) { el.hidden = true; return; }
  const [la, lo] = S.oPt, g = F.g4;
  const i = Math.round((la - g.lat0) / g.dlat), j = ((Math.round((lo - g.lon0) / g.dlon) % g.nlon) + g.nlon) % g.nlon, c = i * g.nlon + j;
  const obs = []; for (let k = LASTK - 59; k <= LASTK; k++) { const a = sst4(k); obs.push([k, a ? (a[c] === a[c] ? a[c] : null) : null]); }
  if (!obs.some(p => p[1] != null)) { el.hidden = true; return; }
  const g2 = F.g2, i2 = Math.round((la - g2.lat0) / g2.dlat), j2 = ((Math.round((lo - g2.lon0) / g2.dlon) % g2.nlon) + g2.nlon) % g2.nlon;
  const m = nmmeVar('tmpsfc'), fc = [[LASTK, obs[obs.length - 1][1]]];
  for (let t = 0; t < m.n; t++) { const k = m.k0 + t; if (k <= LASTK) continue; const v = nmme('tmpsfc', k)[i2 * g2.nlon + j2]; fc.push([k, v === v ? v : null]); }
  el.hidden = false;
  el.innerHTML = `<div class="mapt">Anomalia de TSM em ${latLab(latOf(g, i))} ${lonLab(lonOf(g, j))} (célula de 4°) <span><button id="oPtX" style="min-height:36px">Fechar</button></span></div><div class="chart" id="oPtC"></div><div class="legend"><span><i style="background:var(--ink)"></i>Observado (ERSST)</span><span><i style="background:var(--acc)"></i>NMME</span></div>`;
  lineChart($('#oPtC'), { h: 220, series: [{ name: 'Observado', color: 'var(--ink)', pts: obs }, { name: 'NMME', color: 'var(--acc)', pts: fc, dash: '5 4' }], yfmt: v => fmtS(v, 1), sign: true, alt: 'Série de anomalia de TSM no ponto escolhido' });
  $('#oPtX').addEventListener('click', () => { S.oPt = null; renderPoint(); save(); });
}
function renderHov() {
  const B = { pac: [120, 280], atl: [306, 376], ind: [40, 112] }[S.hBasin], n = +S.hN, g = F.g2;
  const lons = []; for (let lo = B[0]; lo <= B[1]; lo += 2) lons.push(lo);
  const jOf = lo => (((lo - g.lon0) / g.dlon) % g.nlon + g.nlon) % g.nlon;
  const rows = [];
  for (let k = LASTK - n + 1; k <= LASTK; k++) { const t = k - KH, vals = new Float32Array(lons.length); lons.forEach((lo, x) => { const v = HOV[t * F.hov.nlon + Math.round(jOf(lo))]; vals[x] = v === -128 ? NaN : v * F.q; }); rows.push({ k, vals, fc: false }); }
  const m = nmmeVar('tmpsfc'), band = []; for (let i = 0; i < g.nlat; i++) if (Math.abs(latOf(g, i)) <= 5) band.push(i);
  for (let t = 0; t < m.n; t++) {
    const k = m.k0 + t; if (k <= LASTK) continue; const a = nmme('tmpsfc', k), vals = new Float32Array(lons.length);
    lons.forEach((lo, x) => { let s = 0, c = 0; for (const i of band) { const v = a[i * g.nlon + Math.round(jOf(lo))]; if (v === v) { s += v; c++; } } vals[x] = c ? s / c : NaN; });
    rows.push({ k, vals, fc: true });
  }
  const sc = { step: 0.5, n: 6, ramp: 'rdbu' };
  drawHov($('#hov'), { rows, lons, sc, alt: 'Diagrama de Hovmöller de anomalia de TSM equatorial' });
  colorbar($('#hBar'), sc, '°C');
}

/* ------------------------------------------------------------------ índices */
function renderIndex() {
  const id = S.iSel, it = D.idx[id]; if (!it) return;
  const k1 = lastObs(id), per = S.iPer, useZ = S.iUnit === 'z';
  const k0 = per.length === 4 ? Math.max(ser[id].k0, (+per) * 12) : k1 - (+per) * 12 + 1;
  const obs = []; for (let k = Math.max(k0, ser[id].k0); k <= k1; k++) obs.push([k, useZ ? oz(id, k) : ov(id, k)]);
  const fc = [], band = [];
  if (ser[id].fk0 != null) {
    fc.push([k1, useZ ? oz(id, k1) : ov(id, k1)]);
    for (let k = Math.max(ser[id].fk0, k1 + 1); k <= ser[id].fk1; k++) {
      const z = fzz(id, k), v = fv(id, k), sdz = ser[id].fsd?.[k - ser[id].fk0], sd = D.idx[id].sd[kM(k)];
      fc.push([k, useZ ? z : v]);
      if (isNum(sdz)) band.push(useZ ? [k, z - sdz, z + sdz] : [k, v - sdz * sd, v + sdz * sd]);
    }
  }
  const unit = useZ ? 'σ' : it.unit, dec = unit === 'Pa' ? 0 : unit === 'm/s' ? 1 : 2;
  const hl = (id === 'oni' || id === 'n34') && !useZ ? [{ y: 0.5, label: '+0,5' }, { y: -0.5, label: '−0,5' }] : [];
  lineChart($('#iChart'), { h: 340, sign: true, hlines: hl, series: [{ name: it.name, color: 'var(--ink)', pts: obs, w: 1.6 }, ...(fc.length > 1 ? [{ name: 'Previsão', color: 'var(--acc)', pts: fc, dash: '5 4', band, bandOp: 0.18 }] : [])], yfmt: v => fmtS(v, Math.abs(v) >= 10 ? 0 : 1), tipfmt: v => fmtS(v, dec) + ' ' + unit, alt: `Série de ${it.name}` });
  $('#iLeg').innerHTML = `<span><i style="background:var(--warm)"></i>acima da média</span><span><i style="background:var(--cool)"></i>abaixo da média</span>${fc.length > 1 ? '<span><i style="background:var(--acc)"></i>previsão (faixa: ±1 desvio entre modelos ou erro da regressão)</span>' : ''}`;
  $('#iDesc').innerHTML = `<b>${esc(it.name)}</b> · ${esc(it.cat)} · fonte: ${esc(it.src)}<br>${esc(it.desc)}`;
  const mini = $('#iMini');
  if (it.box) drawMap(mini, { g: F.g2, d: sst2(LASTK), sc: FIELDS.sst.sc, region: id === 'dmi' || id === 'siod' ? 'ind' : ['tna', 'tsa', 'atl3', 'saodi', 'swatl', 'atldip'].includes(id) ? 'atl' : 'pac', unit: '°C', boxes: [{ id, label: it.name, rects: it.box }], landFill: true, alt: `Região do índice ${it.name}` });
  else { mini.innerHTML = ''; mini._o = null; }
  let t = '<thead><tr><th>Mês</th><th>Valor</th><th>σ</th><th>Origem</th></tr></thead><tbody>';
  if (ser[id].fk0 != null) for (let k = ser[id].fk1; k > k1; k--) t += `<tr><td>${lab(k)}</td><td>${vfmt(id, fv(id, k))}</td><td class="c" style="${cellStyle(fzz(id, k))}">${fmtS(fzz(id, k), 1)}</td><td class="note">${esc(ser[id].fm[k - ser[id].fk0] || '')}</td></tr>`;
  for (let k = k1; k > k1 - 12; k--) t += `<tr><td>${lab(k)}</td><td>${vfmt(id, ov(id, k))}</td><td class="c" style="${cellStyle(oz(id, k))}">${fmtS(oz(id, k), 1)}</td><td class="note">observado</td></tr>`;
  $('#iTab').innerHTML = t + '</tbody>';
}
function csvIndex(id) {
  const s = ser[id], L = ['mes,valor,anomalia_padronizada,tipo'];
  s.v.forEach((v, i) => { if (v != null) L.push(`${kY(s.k0 + i)}-${String(kM(s.k0 + i) + 1).padStart(2, '0')},${v},${s.z[i] ?? ''},observado`); });
  if (s.fk0 != null) s.fv.forEach((v, i) => { const k = s.fk0 + i; if (k > s.last && v != null) L.push(`${kY(k)}-${String(kM(k) + 1).padStart(2, '0')},${v},${s.fz[i] ?? ''},previsao ${s.fm[i] || ''}`); });
  return L.join('\n');
}

/* ------------------------------------------------------------------ análogos: interface */
function renderAnalogControls() {
  const refs = []; for (let k = LASTK; k >= LASTK - 120; k--) refs.push(k);
  $('#aRef').innerHTML = refs.map(k => `<option value="${k}">${lab(k)}${k === LASTK ? ' (último)' : ''}</option>`).join('');
  $('#aRef').value = S.aRef ?? LASTK;
  $('#aMet').value = S.aMet; $('#aW').value = S.aW; $('#aF').value = S.aF; $('#aWf').value = S.aWf; $('#aN').value = S.aN; $('#aFrom').value = S.aFrom;
  $('#aReg').innerHTML = Object.entries(AREG).map(([k, r]) => `<option value="${k}">${esc(r.n)}</option>`).join(''); $('#aReg').value = S.aReg;
  $('#aWt').value = S.aWt; $('#aDet').checked = S.aDet;
  $('#aPre').innerHTML = '<span class="note" style="align-self:center">Conjuntos de índices:</span>' + Object.entries(PRESETS).map(([k, p]) => `<button data-p="${k}">${esc(p.n)}</button>`).join('');
  $$('#aPre button').forEach(b => b.addEventListener('click', () => { S.wts = { ...PRESETS[b.dataset.p].w }; S.preset = b.dataset.p; renderChips(); runAnalogs(); }));
  renderChips();
  const opts = MAIN.concat(Object.keys(D.idx).filter(i => !MAIN.includes(i))).filter(i => D.idx[i]).map(i => `<option value="${i}">${esc(nameOf(i))}</option>`).join('');
  $('#aTrajI').innerHTML = opts; $('#aTrajI').value = S.aTrajI;
  $('#aCmpMode').value = S.aCmpMode; $('#aMReg').value = S.aMReg; $('#aPReg').value = S.aPReg; $('#aPUnit').value = S.aPUnit;
}
function renderChips() {
  let h = '';
  for (const cat of CATS) {
    const ids = Object.keys(D.idx).filter(id => D.idx[id].cat === cat && id !== 'oni'); if (!ids.length) continue;
    h += `<div class="cat">${esc(cat)}</div><div class="chips">` + ids.map(id => { const w = S.wts[id] || 0; return `<button class="chip" data-id="${id}" data-w="${w}" aria-pressed="${w > 0}" title="${esc(D.idx[id].desc)}">${esc(D.idx[id].name)}${w ? `<i>×${w}</i>` : ''}</button>`; }).join('') + '</div>';
  }
  $('#aChips').innerHTML = h;
  $$('#aChips .chip').forEach(b => b.addEventListener('click', () => { const id = b.dataset.id, w = ((S.wts[id] || 0) + 1) % 4; S.wts = { ...S.wts, [id]: w }; if (!w) delete S.wts[id]; S.preset = null; renderChips(); runAnalogs(); }));
}
function runAnalogs() {
  const c = cfgNow(), list = analogs(c), top = pickTop(list, c);
  AN = { c, list, top };
  save();
  renderRank(); renderTraj(); renderCmp(); renderAMapsControls(); renderAMaps(); renderAPrecControls(); renderAPrec();
  $('#ins').innerHTML = insights().map(t => `<li>${t}</li>`).join('');
}
function renderRank() {
  const { c, list, top } = AN, T = c.T, inTop = new Set(top.map(a => a.y));
  let h = `<thead><tr><th>#</th><th>Ano</th>${c.met !== 'fld' ? '<th>Simil. índices</th>' : ''}${c.met !== 'idx' ? '<th>Correl. TSM</th>' : ''}<th>Nota</th><th>ONI em ${MES[kM(T)]}</th><th>Usar</th></tr></thead><tbody>`;
  list.slice(0, Math.max(15, c.N + 5)).forEach((a, i) => {
    const ex = (c.excl || []).includes(a.y), oni = ov('oni', T - a.dy);
    h += `<tr class="click${inTop.has(a.y) ? ' sel' : ''}" data-y="${a.y}"><td>${i + 1}</td><td>${yLab(a.y, T)}</td>${c.met !== 'fld' ? `<td>${fmt(a.sI, 0)}%</td>` : ''}${c.met !== 'idx' ? `<td>${fmt(a.r, 2)}</td>` : ''}<td>${fmt(a.score, 0)}</td><td class="c" style="${cellStyle(oni, { step: 0.5, n: 5, ramp: 'rdbu' })}">${fmtS(oni, 1)}</td><td><input type="checkbox" data-x="${a.y}" ${ex ? '' : 'checked'} aria-label="Usar ${a.y} no composto"></td></tr>`;
  });
  $('#aRank').innerHTML = h + '</tbody>';
  const best = list[0]?.sI;
  $('#aRankNote').textContent = `Em negrito, os ${top.length} anos do composto. Desmarque um ano para tirá-lo. Nota: ${c.met === 'idx' ? 'similaridade dos índices' : c.met === 'fld' ? 'correlação espacial ×100' : 'média entre similaridade dos índices e correlação espacial ×100'}. Similaridade de 61% equivale a 1σ de diferença média entre os índices; 14%, a 2σ.${c.met !== 'fld' && best != null && best < 50 ? ' Nenhum ano chega perto nos índices: a situação atual não tem análogo próximo no histórico.' : ''}`;
  $$('#aRank input[data-x]').forEach(cb => cb.addEventListener('click', e => { e.stopPropagation(); const y = +cb.dataset.x; S.excl = cb.checked ? S.excl.filter(v => v !== y) : [...S.excl, y]; runAnalogs(); }));
  $$('#aRank tr.click').forEach(tr => tr.addEventListener('click', () => { S.aMWho = tr.dataset.y; $('#aMWho').value = S.aMWho; renderAMaps(); renderTraj(+tr.dataset.y); save(); }));
}
function renderTraj(hi) {
  const { c, top } = AN, T = c.T, id = S.aTrajI; if (!D.idx[id]) return;
  const ks = []; for (let k = T - 11; k <= T + 12; k++) ks.push(k);
  const series = [];
  top.forEach(a => series.push({ name: yLab(a.y, T), color: a.y === hi ? 'var(--acc)' : 'var(--gray)', w: a.y === hi ? 2.5 : 1.2, op: a.y === hi ? 1 : 0.9, pts: ks.map(k => [k, Z(id, k - a.dy, false)]) }));
  series.push({ name: 'Composto', color: 'var(--s1)', w: 3, pts: ks.map(k => [k, compZ(top, id, k)]), end: 'Composto' });
  series.push({ name: 'Agora', color: 'var(--ink)', w: 3, pts: ks.map(k => [k, k <= lastObs(id) ? Z(id, k, false) : null]), end: '' });
  const fcp = ks.map(k => [k, k >= lastObs(id) ? Z(id, k) : null]);
  if (fcp.some(p => p[1] != null && p[0] > lastObs(id))) series.push({ name: 'Previsão', color: 'var(--ink)', w: 2, dash: '5 4', pts: fcp });
  lineChart($('#aTraj'), { h: 320, series, mr: 70, vline: { x: T, label: lab(T) }, yfmt: v => fmtS(v, 1), tipfmt: v => fmtS(v, 2) + 'σ', alt: `Trajetórias de ${nameOf(id)}` });
  $('#aTrajLeg').innerHTML = `<span><i style="background:var(--ink)"></i>Agora (tracejado: previsão)</span><span><i style="background:var(--s1)"></i>Composto</span><span><i style="background:var(--gray)"></i>Cada análogo${hi ? ` (<b style="color:var(--acc)">${yLab(hi, T)}</b> em destaque)` : ''}</span><span>Em σ${S.aDet ? ', sem tendência' : ''}.</span>`;
}
function renderCmp() {
  const { c, top } = AN, T = c.T, mode = S.aCmpMode;
  const ks = mode === 'ref' ? [T] : mode === 'win' ? Array.from({ length: c.W }, (_, i) => T - c.W + 1 + i) : Array.from({ length: Math.max(1, c.F) }, (_, i) => T + 1 + i);
  const mean = (fn) => { let s = 0, n = 0; for (const k of ks) { const v = fn(k); if (v != null) { s += v; n++; } } return n ? s / n : null; };
  const ids = [...new Set([...Object.keys(c.wts).filter(i => c.wts[i] > 0), ...MAIN])].filter(i => D.idx[i]);
  let h = `<thead><tr><th>Índice</th><th>Peso</th><th>Agora</th>${top.map(a => `<th>${yLab(a.y, T)}</th>`).join('')}<th>Composto</th><th>Erro médio</th></tr></thead><tbody>`;
  for (const id of ids) {
    const cur = mean(k => Z(id, k, true)), vals = top.map(a => mean(k => Z(id, k - a.dy, false)));
    const comp = mean(k => compZ(top, id, k)), err = vals.filter(isNum).length && cur != null ? vals.filter(isNum).reduce((s, v) => s + Math.abs(v - cur), 0) / vals.filter(isNum).length : null;
    h += `<tr><td title="${esc(D.idx[id].desc)}">${esc(nameOf(id))}</td><td>${c.wts[id] ? '×' + c.wts[id] : ''}</td><td class="c" style="${cellStyle(cur)}">${fmtS(cur, 1)}</td>${vals.map(v => `<td class="c" style="${cellStyle(v)}">${fmtS(v, 1)}</td>`).join('')}<td class="c" style="${cellStyle(comp)}">${fmtS(comp, 1)}</td><td>${fmt(err, 1)}</td></tr>`;
  }
  $('#aCmp').innerHTML = h + '</tbody>';
}
function renderAMapsControls() {
  const { c, top } = AN, T = c.T, m = nmmeVar('tmpsfc'), ks = [];
  for (let k = T - c.W + 1; k <= T; k++) ks.push(k);
  for (let k = T + 1; k <= T + 9; k++) if (k <= LASTK || (m && k < m.k0 + m.n)) ks.push(k);
  if (!ks.includes(+S.aMMon)) S.aMMon = T;
  $('#aMMon').innerHTML = ks.map(k => `<option value="${k}">${lab(k)}${k > LASTK ? ' (NMME)' : ''}</option>`).join('');
  $('#aMMon').value = S.aMMon;
  const who = ['comp', ...top.map(a => String(a.y)), ...AN.list.slice(0, Math.max(15, c.N + 5)).map(a => String(a.y)).filter(y => !top.some(a => String(a.y) === y))];
  if (!who.includes(String(S.aMWho))) S.aMWho = 'comp';
  $('#aMWho').innerHTML = who.map(w => `<option value="${w}">${w === 'comp' ? `Composto (${top.length} anos)` : yLab(+w, T)}</option>`).join('');
  $('#aMWho').value = S.aMWho;
}
function renderAMaps() {
  const { c, top } = AN, T = c.T, k = +S.aMMon, g = F.g4, N = g.nlat * g.nlon;
  const cur = field4(k, S.aDet), fcm = k > LASTK;
  let ana, wl;
  if (S.aMWho === 'comp') { ana = compField(top, k, kk => field4(kk, S.aDet, false), N); wl = `Composto de ${top.length} análogos`; }
  else { const y = +S.aMWho, dy = (kY(T) - y) * 12; ana = field4(k - dy, S.aDet, false); wl = `${MESF[kM(k)]} de ${kY(k - dy)}`; }
  const diff = cur && ana ? cur.map((v, i) => v - ana[i]) : null;
  const sc = FIELDS.sst.sc, R = S.aMReg, unit = '°C';
  drawMap($('#aM1'), { g, d: cur, sc, region: R, unit, landFill: true, alt: 'Anomalia de TSM agora' });
  drawMap($('#aM2'), { g, d: ana, sc, region: R, unit, landFill: true, alt: 'Anomalia de TSM do análogo' });
  drawMap($('#aM3'), { g, d: diff, sc, region: R, unit, landFill: true, alt: 'Diferença entre agora e o análogo' });
  const RR = REG[R], cells = cellsIn(g, RR.la, RR.lo, 'm' + R), p = cur && ana ? pstats(cur, ana, cells, W4()) : null;
  $('#aM1t').innerHTML = `Agora · ${lab(k)} <span>${fcm ? 'previsão NMME' : 'observado'}${S.aDet ? ', TSM relativa' : ''}</span>`;
  $('#aM2t').innerHTML = `${esc(wl)} <span>${S.aMWho === 'comp' ? lab(k) + ' de cada ano' : 'observado'}</span>`;
  $('#aM3t').innerHTML = `Diferença (agora − análogo) <span>${p ? `correlação ${fmt(p.r, 2)} · RMS ${fmt(p.rms, 2)} °C` : ''}</span>`;
  colorbar($('#aMBar'), sc, unit);
  // tabela de correlação espacial mês a mês
  const ks = Array.from($('#aMMon').options).map(o => +o.value);
  let h = `<thead><tr><th>Mês</th><th>Composto</th>${top.map(a => `<th>${yLab(a.y, T)}</th>`).join('')}</tr></thead><tbody>`;
  for (const kk of ks) {
    const a = field4(kk, S.aDet); if (!a) continue;
    const comp = compField(top, kk, x => field4(x, S.aDet, false), N), pc = comp ? pstats(a, comp, cells, W4()) : null;
    const each = top.map(an => { const b = field4(kk - an.dy, S.aDet, false); const q = b ? pstats(a, b, cells, W4()) : null; return q?.r; });
    h += `<tr${kk === k ? ' class="sel"' : ''}><td>${lab(kk)}${kk > LASTK ? ' (NMME)' : ''}</td><td class="c" style="${cellStyle(pc?.r != null ? pc.r * 2.5 : null)}">${fmt(pc?.r, 2)}</td>${each.map(r => `<td class="c" style="${cellStyle(r != null ? r * 2.5 : null)}">${fmt(r, 2)}</td>`).join('')}</tr>`;
  }
  $('#aAcc').innerHTML = h + '</tbody>';
}
function seasonOpts(T) {
  const m = nmmeVar('prate'), maxK = m ? m.k0 + m.n - 1 : T + 3, o = [];
  for (let L = 1; L <= 9 && T + L + 2 <= Math.max(maxK, T + 3); L++) o.push([`${L}-${L + 2}`, `${MES[kM(T + L)]}–${MES[kM(T + L + 2)]} (${lab(T + L)} a ${lab(T + L + 2)})`]);
  for (let L = 1; L <= 9 && T + L <= Math.max(maxK, T + 1); L++) o.push([`${L}-${L}`, `${lab(T + L)}`]);
  return o;
}
function renderAPrecControls() {
  const o = seasonOpts(AN.c.T); if (!o.some(x => x[0] === S.aPSea)) S.aPSea = o[0][0];
  $('#aPSea').innerHTML = o.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join(''); $('#aPSea').value = S.aPSea;
}
function precSeason(top, ks) {
  const P = F.prec, N = P.nlat * P.nlon, per = top.map(a => { const acc = new Float32Array(N).fill(0), cnt = new Uint8Array(N); let ok = false; for (const k of ks) { const f = prec(k - a.dy); if (!f) continue; ok = true; for (const c of P.land) { const v = f[c]; if (v === v) { acc[c] += v; cnt[c]++; } } } if (!ok) return null; for (const c of P.land) acc[c] = cnt[c] ? acc[c] / cnt[c] : NaN; return { w: a.w, f: acc }; }).filter(Boolean);
  const mean = new Float32Array(N).fill(NaN), agree = new Float32Array(N).fill(NaN), clim = new Float32Array(N).fill(NaN);
  for (const c of P.land) {
    let s = 0, w = 0; for (const p of per) { const v = p.f[c]; if (v === v) { s += p.w * v; w += p.w; } }
    if (w > 0.5) { mean[c] = s / w; let ag = 0, n = 0; for (const p of per) { const v = p.f[c]; if (v === v) { n++; if (Math.sign(v) === Math.sign(mean[c])) ag++; } } agree[c] = n ? ag / n : NaN; }
  }
  const cfs = ks.map(k => precClimFull(kM(k)));
  for (const c of P.land) { let cs = 0; for (const f of cfs) cs += f[c]; clim[c] = cs / cfs.length; }
  return { mean, agree, clim, per };
}
function renderAPrec() {
  const { c, top } = AN, T = c.T, [a, b] = S.aPSea.split('-').map(Number), ks = []; for (let L = a; L <= b; L++) ks.push(T + L);
  const P = F.prec; if (!P) return;
  const cs = cget('psea' + T + S.aPSea + top.map(x => x.y + ':' + x.w.toFixed(3)).join(','), () => precSeason(top, ks));
  const pct = S.aPUnit === 'pct', g2 = F.g2;
  const d1 = pct ? cs.mean.map((v, i) => cs.clim[i] > 0.3 ? 100 * v / cs.clim[i] : NaN) : cs.mean;
  const stip = []; for (const cc of P.land) if (cs.agree[cc] >= 0.8 && top.length >= 3) stip.push([latOf(P, Math.floor(cc / P.nlon)), lonOf(P, cc % P.nlon)]);
  const sc = pct ? { step: 10, n: 6, ramp: 'brbg' } : { step: 0.5, n: 6, ramp: 'brbg' }, unit = pct ? '% (anomalia relativa)' : 'mm/dia';
  drawMap($('#aP1'), { g: P, d: d1, sc, region: S.aPReg, unit, dec: pct ? 0 : 1, stip, bg: 'sea', alt: 'Chuva composta dos anos análogos' });
  $('#aP1t').innerHTML = `Análogos · ${esc($('#aPSea').selectedOptions[0]?.textContent || '')} <span>PREC/L, ${top.length} anos</span>`;
  colorbar($('#aP1b'), sc, unit, pct ? 0 : 1);
  const nm = ks.map(k => nmme('prate', k)).filter(Boolean);
  let d2 = null, nmRaw = null;
  if (nm.length) {
    nmRaw = new Float32Array(g2.nlat * g2.nlon).fill(NaN);
    for (let i = 0; i < nmRaw.length; i++) { let s = 0, n = 0; for (const f of nm) { const v = f[i]; if (v === v) { s += v; n++; } } if (n) nmRaw[i] = s / n; }
    d2 = nmRaw;
    if (pct) { d2 = new Float32Array(nmRaw.length).fill(NaN); for (let i = 0; i < g2.nlat; i++) for (let j = 0; j < g2.nlon; j++) { const cl = nearest(P, cs.clim, latOf(g2, i), lonOf(g2, j)), ix = i * g2.nlon + j; if (cl === cl && cl > 0.3) d2[ix] = 100 * nmRaw[ix] / cl; } }
  }
  drawMap($('#aP2'), { g: g2, d: d2, sc, region: S.aPReg, unit, dec: pct ? 0 : 1, bg: 'sea', alt: 'Chuva prevista pelo NMME' });
  $('#aP2t').innerHTML = `NMME · mesmos meses <span>${nm.length < ks.length ? `${nm.length} de ${ks.length} meses no horizonte` : `inicialização ${lab(ymk(D.meta.nmme_init))}`}${pct ? ', % sobre a normal do PREC/L' : ''}</span>`;
  colorbar($('#aP2b'), sc, unit, pct ? 0 : 1);
  // tabela por região
  const avg = (g, d, R) => { let s = 0, w = 0; for (let i = 0; i < g.nlat; i++) { const la = latOf(g, i); if (la < R.la[0] || la > R.la[1]) continue; for (let j = 0; j < g.nlon; j++) { const lo = lonOf(g, j); if (lo < R.lo[0] || lo > R.lo[1]) continue; const v = d[i * g.nlon + j]; if (v === v) { const ww = Math.cos(la * Math.PI / 180); s += v * ww; w += ww; } } } return w ? s / w : null; };
  let h = '<thead><tr><th>Região</th><th>Normal (mm/dia)</th><th>Análogos</th><th>Faixa entre análogos</th><th>Análogos acima da normal</th><th>NMME</th></tr></thead><tbody>';
  for (const [k, R] of Object.entries(PREG)) {
    const cl = avg(P, cs.clim, R), m = avg(P, cs.mean, R), each = cs.per.map(p => avg(P, p.f, R)).filter(isNum);
    const nmv = nmRaw ? avg(g2, nmRaw, R) : null;
    const P100 = v => cl > 0.1 && isNum(v) ? 100 + 100 * v / cl : null;
    h += `<tr><td>${esc(R.n)}</td><td>${fmt(cl, 1)}</td><td class="c" style="${cellStyle(isNum(m) && cl ? m / cl * 4 : null, { step: 0.5, n: 5, ramp: 'brbg' })}">${fmt(P100(m), 0)}%</td><td>${each.length ? `${fmt(P100(Math.min(...each)), 0)}% a ${fmt(P100(Math.max(...each)), 0)}%` : '–'}</td><td>${each.filter(v => v > 0).length} de ${each.length}</td><td class="c" style="${cellStyle(isNum(nmv) && cl ? nmv / cl * 4 : null, { step: 0.5, n: 5, ramp: 'brbg' })}">${isNum(nmv) ? `${fmtS(nmv, 1)} mm/dia (≈${fmt(P100(nmv), 0)}%)` : '–'}</td></tr>`;
  }
  $('#aPTab').innerHTML = h + '</tbody>';
}

/* ------------------------------------------------------------------ teleconexões */
function seaOpts(sel) {
  $(sel).innerHTML = '<optgroup label="Trimestres">' + SEAS3.map((s, i) => `<option value="s${i}">${s}</option>`).join('') + '</optgroup><optgroup label="Meses">' + MESF.map((m, i) => `<option value="m${i}">${m}</option>`).join('') + '</optgroup>';
}
const seaMonths = (v, y) => { const c = +v.slice(1); const k = y * 12 + c; return v[0] === 's' ? [k - 1, k, k + 1] : [k]; };
const seaLab = v => v[0] === 's' ? SEAS3[+v.slice(1)] : MESF[+v.slice(1)];
function idxSeason(id, sea, y) { const ks = seaMonths(sea, y); let s = 0; for (const k of ks) { const v = ov(id, k); if (v == null) return null; s += v; } return s / ks.length; }
function renderTeleControls() {
  const opts = MAIN.concat(Object.keys(D.idx).filter(i => !MAIN.includes(i))).filter(i => D.idx[i]).map(i => `<option value="${i}">${esc(nameOf(i))}</option>`).join('');
  $('#tIdx').innerHTML = opts; $('#tIdx').value = S.tIdx;
  seaOpts('#tSea'); $('#tSea').value = S.tSea; seaOpts('#xSea'); $('#xSea').value = S.xSea;
  $('#tLag').innerHTML = Array.from({ length: 10 }, (_, i) => `<option value="${i}">${i === 0 ? 'simultâneo' : `campo ${i} ${i > 1 ? 'meses' : 'mês'} depois`}</option>`).join(''); $('#tLag').value = S.tLag;
  $('#xLag').innerHTML = Array.from({ length: 13 }, (_, i) => `<option value="${i}">${i === 0 ? 'simultâneo' : `${i} ${i > 1 ? 'meses' : 'mês'}`}</option>`).join(''); $('#xLag').value = S.xLag;
  $('#tFld').value = S.tFld; $('#tYrs').value = S.tYrs; $('#tKind').value = S.tKind; $('#tReg').value = S.tReg; $('#tDet').checked = S.tDet; $('#xGrp').value = S.xGrp;
}
function regress1(x, y, t) { // correlação e regressão com opção de remover tendência linear em t
  const n = x.length; let sx = 0, sy = 0, st = 0; for (let i = 0; i < n; i++) { sx += x[i]; sy += y[i]; st += t[i]; }
  const mx = sx / n, my = sy / n, mt = st / n;
  let xx = 0, yy = 0, xy = 0; for (let i = 0; i < n; i++) { const a = x[i] - mx, b = y[i] - my; xx += a * a; yy += b * b; xy += a * b; }
  return { r: xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : NaN, b: xx > 0 ? xy / xx : NaN, sx: Math.sqrt(xx / (n - 1)) };
}
function detrendArr(v, t) { const n = v.length; let st = 0, sv = 0; for (let i = 0; i < n; i++) { st += t[i]; sv += v[i]; } const mt = st / n, mv = sv / n; let tt = 0, tv = 0; for (let i = 0; i < n; i++) { tt += (t[i] - mt) ** 2; tv += (t[i] - mt) * (v[i] - mv); } const b = tt ? tv / tt : 0; return v.map((x, i) => x - mv - b * (t[i] - mt)); }
const tcrit = df => 1.96 + 2.4 / Math.max(1, df);
function renderTele() {
  const id = S.tIdx, sea = S.tSea, lag = +S.tLag, y0 = +S.tYrs, isP = S.tFld === 'prec';
  const g = isP ? F.prec : F.g4, cells = isP ? F.prec.land : F.g4.ocean, get = isP ? prec : sst4;
  const years = [], xs = [];
  const yEnd = kY(isP ? KP + F.prec.n - 1 : LASTK);
  for (let y = y0; y <= yEnd; y++) { const x = idxSeason(id, sea, y); if (x == null) continue; const ks = seaMonths(sea, y).map(k => k + lag); if (ks.some(k => !get(k))) continue; years.push(y); xs.push(x); }
  const n = years.length; if (n < 10) { $('#tTitle').innerHTML = 'Poucos anos com dados para essa combinação.'; return; }
  const key = ['tele', id, sea, lag, y0, S.tFld].join('|');
  const Y = cget(key, () => { const out = new Map(); for (const c of cells) out.set(c, new Float32Array(n)); years.forEach((y, yi) => { const ks = seaMonths(sea, y).map(k => k + lag); const fs = ks.map(get); for (const c of cells) { let s = 0, m = 0; for (const f of fs) { const v = f[c]; if (v === v) { s += v; m++; } } out.get(c)[yi] = m ? s / m : NaN; } }); return out; });
  const x = S.tDet ? detrendArr(xs, years) : xs.slice();
  const d = new Float32Array(g.nlat * g.nlon).fill(NaN), stip = [], rc = tcrit(n - 2) / Math.sqrt(n - 2 + tcrit(n - 2) ** 2);
  for (const c of cells) {
    let yy = Array.from(Y.get(c)); if (yy.some(v => v !== v)) continue;
    if (S.tDet) yy = detrendArr(yy, years);
    const q = regress1(x, yy, years); if (!(q.r === q.r)) continue;
    d[c] = S.tKind === 'r' ? q.r : q.b * q.sx;
    if (Math.abs(q.r) >= rc) stip.push([latOf(g, Math.floor(c / g.nlon)), lonOf(g, c % g.nlon)]);
  }
  const sc = S.tKind === 'r' ? { step: 0.1, n: 8, ramp: isP ? 'brbg' : 'rdbu' } : isP ? { step: 0.2, n: 6, ramp: 'brbg' } : { step: 0.1, n: 6, ramp: 'rdbu' };
  const unit = S.tKind === 'r' ? 'r' : isP ? 'mm/dia por σ' : '°C por σ';
  drawMap($('#tMap'), { g, d, sc, region: S.tReg, unit, dec: 2, stip, bg: isP ? 'sea' : 'land', landFill: !isP, boxes: !isP && D.idx[id].box ? [{ id, label: nameOf(id), rects: D.idx[id].box }] : null, alt: 'Mapa de teleconexão' });
  const lagTxt = lag ? `${lag} ${lag > 1 ? 'meses' : 'mês'} depois` : 'na mesma estação';
  $('#tTitle').innerHTML = `${esc(nameOf(id))} em ${seaLab(sea)} × ${isP ? 'chuva' : 'TSM'} ${lagTxt} <span>${n} anos (${years[0]}–${years[n - 1]})${S.tDet ? ', sem tendência' : ''} · |r| ≥ ${fmt(rc, 2)} é significativo</span>`;
  colorbar($('#tBar'), sc, unit, S.tKind === 'r' ? 1 : 1);
}
function renderMatrix() {
  const sea = S.xSea, lag = +S.xLag, ids = (S.xGrp === 'main' ? MAIN : Object.keys(D.idx)).filter(i => D.idx[i]);
  const yrs = []; for (let y = 1950; y <= kY(LASTK); y++) yrs.push(y);
  const col = id => yrs.map(y => idxSeason(id, sea, y));
  const colL = id => yrs.map(y => { const ks = seaMonths(sea, y).map(k => k + lag); let s = 0; for (const k of ks) { const v = ov(id, k); if (v == null) return null; s += v; } return s / ks.length; });
  const A = Object.fromEntries(ids.map(i => [i, col(i)])), B = Object.fromEntries(ids.map(i => [i, colL(i)]));
  let h = `<thead><tr><th></th>${ids.map(i => `<th title="${esc(nameOf(i))}">${esc(nameOf(i).replace('Dipolo do Atlântico', 'Dip. Atl.').replace('Conteúdo de calor', 'Calor').replace('Atlântico Sudoeste', 'Atl. SW').replace('Atlântico 3', 'Atl3').replace('TSM global', 'TSM glob.'))}</th>`).join('')}</tr></thead><tbody>`;
  for (const a of ids) {
    h += `<tr><td>${esc(nameOf(a))}</td>`;
    for (const b of ids) {
      if (a === b && lag === 0) { h += '<td class="c">–</td>'; continue; }
      const xs = [], ys = [], ts = []; yrs.forEach((y, i) => { if (A[a][i] != null && B[b][i] != null) { xs.push(A[a][i]); ys.push(B[b][i]); ts.push(y); } });
      if (xs.length < 15) { h += '<td class="c"></td>'; continue; }
      const xx = S.tDet ? detrendArr(xs, ts) : xs, yy = S.tDet ? detrendArr(ys, ts) : ys, q = regress1(xx, yy, ts), n = xs.length, rc = tcrit(n - 2) / Math.sqrt(n - 2 + tcrit(n - 2) ** 2);
      h += `<td class="c${Math.abs(q.r) >= rc ? ' sig' : ''}" style="${cellStyle(q.r * 2.5)}" title="${esc(nameOf(a))} × ${esc(nameOf(b))}: r = ${fmt(q.r, 2)}, n = ${n}">${fmt(q.r, 2)}</td>`;
    }
    h += '</tr>';
  }
  $('#xTab').innerHTML = h + '</tbody>';
  $('#xNote').textContent = `Linhas: índice em ${seaLab(sea)}. Colunas: índice ${lag ? `${lag} ${lag > 1 ? 'meses' : 'mês'} depois` : 'na mesma estação'}. Negrito: significativo a 95%. Anos desde 1950${S.tDet ? ', sem tendência linear (opção da seção acima)' : ''}.`;
}

/* ------------------------------------------------------------------ previsões */
function renderForecasts() {
  const g = D.meta;
  const cz = D.c3s;
  $('#pLead').textContent = `NMME inicializado em ${labL(ymk(g.nmme_init))}, horizonte de ${lab(ymk(g.horizon[0]))} a ${lab(ymk(g.horizon[1]))}. ${cz ? `Modelos europeus (C3S) inicializados em ${labL(ymk(cz.init))}, até ${lab(ymk(cz.start) + cz.n - 1)}.` : 'Modelos europeus (C3S) indisponíveis nesta atualização.'} GEFS de ${g.status.GEFS || '–'}. MJO até ${g.status['MJO (ROMI)'] || '–'}.`;
  const ids = Object.keys(D.idx).filter(i => ser[i].fk0 != null);
  let k0 = Math.min(...ids.map(i => ser[i].fk0)), k1 = Math.max(...ids.map(i => ser[i].fk1));
  k0 = Math.max(k0, LASTK - 1);
  const ks = []; for (let k = k0; k <= k1; k++) ks.push(k);
  let h = `<thead><tr><th>Índice</th><th>Último observado</th>${ks.map(k => `<th>${lab(k)}</th>`).join('')}<th>Método</th></tr></thead><tbody>`;
  for (const cat of CATS) for (const id of ids.filter(i => D.idx[i].cat === cat)) {
    const s = ser[id], meth = [...new Set(s.fm.filter(Boolean))].join(' + ');
    h += `<tr><td title="${esc(D.idx[id].desc)}">${esc(nameOf(id))}</td><td>${vfmt(id, ov(id, s.last))} (${lab(s.last)})</td>`;
    for (const k of ks) { const v = k > s.last ? fv(id, k) : null, z = k > s.last ? fzz(id, k) : null, sd = s.fsd?.[k - s.fk0]; h += `<td class="c" style="${cellStyle(z)}" title="${z != null ? `${fmtS(z, 2)}σ${isNum(sd) ? ` ± ${fmt(sd, 2)}σ` : ''}` : ''}">${v != null ? vfmt(id, v) : ''}</td>`; }
    h += `<td class="note">${esc(meth)}</td></tr>`;
  }
  $('#pTab').innerHTML = h + '</tbody>';
  // pluma e comparação com os modelos europeus
  const pids = PLUME_IDS.filter(i => D.idx[i] && (ser[i].fk0 != null || euIdx(i)));
  if (!pids.includes(S.pPIdx)) S.pPIdx = 'n34';
  $('#pPIdx').innerHTML = pids.map(i => `<option value="${i}">${esc(nameOf(i))}</option>`).join(''); $('#pPIdx').value = S.pPIdx;
  renderPlume(); renderCmpEu();
  // semanal
  const wk = D.weekly?.rows || [];
  $('#pWeek').innerHTML = `<thead><tr><th>Semana centrada em</th>${(D.weekly?.labels || []).map(l => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>` + wk.slice(-10).reverse().map(r => `<tr><td>${r[0].split('-').reverse().join('/')}</td>${r[1].map(v => `<td class="c" style="${cellStyle(v * 0.9)}">${fmtS(v, 1)}</td>`).join('')}</tr>`).join('') + '</tbody>';
  // NMME mapas
  $('#nVar').innerHTML = Object.entries(FIELDS).filter(([k]) => k.startsWith('nm_')).map(([k, f]) => `<option value="${k}">${esc(f.n.replace(' (NMME)', '').replace(' prevista', '').replace(' previsto', ''))}</option>`).join('');
  $('#nVar').value = S.nVar;
  const m = nmmeVar('tmpsfc'), so = [];
  for (let i = 0; i < m.n; i++) so.push([`m${i}`, lab(m.k0 + i)]);
  for (let i = 0; i + 2 < m.n; i++) so.push([`s${i}`, `${MES[kM(m.k0 + i)]}–${MES[kM(m.k0 + i + 2)]} (${lab(m.k0 + i)} a ${lab(m.k0 + i + 2)})`]);
  if (!so.some(x => x[0] === S.nSea)) S.nSea = 'm0';
  $('#nSea').innerHTML = so.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join(''); $('#nSea').value = S.nSea; $('#nReg').value = S.nReg;
  renderEuSel();
  renderNmmeMap();
  // GEFS
  const gg = D.gefs || {};
  $('#pGefs').innerHTML = ['aao', 'ao', 'nao', 'pna'].filter(k => gg[k]).map(k => `<div><div class="mapt">${esc(nameOf(k))} <span>mês: ${fmtS(gg[k].month_est, 2)} ± ${fmt(gg[k].month_sd, 2)} (${gg[k].days_obs} dias observados)</span></div><div class="chart" id="gefs_${k}"></div></div>`).join('') + '<div class="legend" style="grid-column:1/-1"><span><i style="background:var(--ink)"></i>Observado (diário)</span><span><i style="background:var(--acc)"></i>Média do GEFS (faixa: 10% a 90% dos membros)</span></div>';
  const dayIdx = s0 => Math.round(Date.parse(s0) / 864e5);
  for (const k of ['aao', 'ao', 'nao', 'pna']) {
    const q = gg[k]; if (!q) continue;
    const ob = q.obs_dates.map((d, i) => [dayIdx(d), q.obs[i]]), fcp = q.fc_dates.map((d, i) => [dayIdx(d), q.fc_mean[i]]), band = q.fc_dates.map((d, i) => [dayIdx(d), q.fc_p10[i], q.fc_p90[i]]);
    const df = x => { const d = new Date(x * 864e5); return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
    lineChart($(`#gefs_${k}`), { h: 200, series: [{ name: 'Observado', color: 'var(--ink)', pts: ob }, { name: 'GEFS', color: 'var(--acc)', pts: fcp, band, dash: '5 4' }], xfmt: df, ticks: (a, b) => { const o = []; for (let x = Math.ceil(a); x <= b; x++) { const d = new Date(x * 864e5); if (d.getUTCDate() === 1 || d.getUTCDate() === 15) o.push([x, df(x)]); } return o; }, yfmt: v => fmtS(v, 1), alt: `Índice ${nameOf(k)} diário e previsão GEFS` });
  }
  // MJO
  const mj = D.mjo;
  if (mj) { drawMjo($('#pMjo'), mj, 40); const i = mj.dates.length - 1, p = mjoPhase(mj.x[i], mj.y[i]); $('#pMjoTxt').innerHTML = `Em <b>${mj.dates[i].split('-').reverse().join('/')}</b>: ${mj.amp[i] < 1 ? `MJO fraca (amplitude ${fmt(mj.amp[i], 2)}), sinal próximo da origem` : `fase <b>${p}</b>, amplitude ${fmt(mj.amp[i], 2)}`}. Trajetória dos últimos 40 dias; o ponto laranja é o dia mais recente.`; }
}
function renderPlume() {
  const id = D.idx[S.pPIdx] ? S.pPIdx : 'n34', it = D.idx[id], s = ser[id], u = it.unit ? ' ' + it.unit : '';
  const last = s.last, p0 = [last, ov(id, last)], NMC = 'var(--s1)', EUC = 'var(--s2)';
  const obs = []; for (let k = last - 17; k <= last; k++) obs.push([k, ov(id, k)]);
  const series = [{ name: 'Observado', color: 'var(--ink)', w: 3, pts: obs }];
  const after = arr => arr.filter(p => p[0] > last && isNum(p[1]));
  const mem = it.fc?.members || {}, mk0 = it.fc?.mstart ? ymk(it.fc.mstart) : s.fk0;
  const nmN = Object.keys(mem).length;
  for (const [m, v] of Object.entries(mem)) series.push({ name: `${m.replace('_', ' ')} (NMME)`, color: NMC, w: 1.3, op: .5, pts: [p0, ...after(v.map((x, j) => [mk0 + j, x]))] });
  const e = euIdx(id), ek0 = e ? ymk(e.start) : 0, euM = e ? (D.c3s.models || []).filter(md => e.members?.[md.id]) : [];
  for (const md of euM) series.push({ name: `${md.name} (C3S)`, color: EUC, w: 1.3, op: .5, pts: [p0, ...after(e.members[md.id].map((x, j) => [ek0 + j, x]))] });
  const nmMean = s.fk0 != null ? after(s.fv.map((x, j) => [s.fk0 + j, nmVal(id, s.fk0 + j)])) : [];
  if (nmMean.length) series.push({ name: 'Média NMME', color: NMC, w: 3.2, pts: [p0, ...nmMean] });
  const euMean = e ? after(e.mean.map((x, j) => [ek0 + j, x])) : [];
  if (euMean.length) series.push({ name: 'Média europeia (C3S)', color: EUC, w: 3.2, pts: [p0, ...euMean] });
  const enso = id === 'n34' || id === 'oni';
  lineChart($('#pPlume'), { h: 320, series, hlines: enso ? [{ y: 0.5, label: 'El Niño' }, { y: -0.5, label: 'La Niña' }, { y: 1.5, label: 'forte' }] : [], yfmt: v => fmtS(v, 1), tipfmt: v => fmtS(v, 2) + u, alt: `Pluma de previsões de ${nameOf(id)}: NMME e modelos europeus` });
  const thin = c => `<i style="background:${c};height:2px;opacity:.6"></i>`, thick = c => `<i style="background:${c};height:4px"></i>`;
  $('#pPlumeLeg').innerHTML = `<span>${thick('var(--ink)')}Observado (ERSST)</span>` +
    (nmMean.length ? `<span>${thick(NMC)}Média NMME</span>` : '') + (nmN ? `<span>${thin(NMC)}${nmN} modelos NMME</span>` : '') +
    (euMean.length ? `<span>${thick(EUC)}Média europeia (C3S)</span>` : '') + (euM.length ? `<span>${thin(EUC)}${euM.length} modelos europeus</span>` : '') +
    (!D.c3s ? '<span>Modelos europeus indisponíveis nesta atualização</span>' : '');
}
function renderCmpEu() {
  const cz = D.c3s;
  if (!cz) { $('#pCmp').innerHTML = ''; $('#pEuLead').textContent = 'Os modelos europeus (Copernicus C3S) não vieram nesta atualização. Eles exigem uma chave gratuita do Climate Data Store; veja o README do projeto.'; $('#pCmpNote').textContent = ''; return; }
  const k0 = ymk(cz.start), ks = Array.from({ length: cz.n }, (_, i) => k0 + i);
  $('#pEuLead').textContent = `${cz.models.map(m => m.name).join(', ')} (Copernicus C3S), inicializados em ${labL(ymk(cz.init))}, contra a média do NMME de ${labL(ymk(D.meta.nmme_init))}. Clique num índice para ver a pluma.`;
  const ids = PLUME_IDS.filter(i => D.idx[i] && euIdx(i));
  let h = `<thead><tr><th rowspan="2">Índice</th>${ks.map(k => `<th colspan="2" style="text-align:center">${lab(k)}</th>`).join('')}<th rowspan="2">Europa − NMME<br>(média)</th></tr><tr>${ks.map(() => '<th>NMME</th><th>Europa</th>').join('')}</tr></thead><tbody>`;
  for (const id of ids) {
    const df = [], dz = [];
    let row = '';
    for (const k of ks) {
      const a = nmVal(id, k), b = euVal(id, k), za = zOf(id, k, a), zb = zOf(id, k, b);
      if (isNum(a) && isNum(b)) { df.push(b - a); if (isNum(za) && isNum(zb)) dz.push(zb - za); }
      row += `<td class="c" style="${cellStyle(za)}" title="NMME ${lab(k)}${isNum(za) ? `: ${fmtS(za, 2)}σ` : ''}">${isNum(a) ? vfmt(id, a) : ''}</td><td class="c" style="${cellStyle(zb)}" title="Europa ${lab(k)}${isNum(zb) ? `: ${fmtS(zb, 2)}σ` : ''}">${isNum(b) ? vfmt(id, b) : ''}</td>`;
    }
    const md = df.length ? df.reduce((x, y) => x + y, 0) / df.length : null, mz = dz.length ? dz.reduce((x, y) => x + y, 0) / dz.length : null;
    const big = isNum(mz) && Math.abs(mz) >= 0.5;
    h += `<tr class="click${id === S.pPIdx ? ' sel' : ''}" data-id="${id}"><td title="${esc(D.idx[id].desc)}">${esc(nameOf(id))}</td>${row}<td${big ? ' class="flag"' : ''} title="${isNum(mz) ? `${fmtS(mz, 2)}σ` : ''}">${isNum(md) ? vfmt(id, md) : '–'}</td></tr>`;
  }
  $('#pCmp').innerHTML = h + '</tbody>';
  $('#pCmpNote').textContent = `Valores em ${unitOf('n34')} (TNI em desvios-padrão); a cor de cada célula segue a anomalia padronizada. Última coluna: diferença média nos meses em comum, em laranja quando passa de meio desvio-padrão. A TSM europeia está na base 1991–2020, como a do NMME.`;
}
function renderEuSel() {
  const f = FIELDS[S.nVar], sst = f.v === 'tmpsfc', models = F.c3s?.models || [];
  const opts = [['mean', `Média de ${c3sVar(f.v, 'mean')?.nm ?? models.length} modelos`], ...(sst ? models.filter(m => c3sVar('tmpsfc', m.id)).map(m => [m.id, `${m.name} (sistema ${m.sys})`]) : [])];
  if (!['mean', ...models.map(m => m.id)].includes(S.nEu)) S.nEu = 'mean'; // a escolha do modelo fica guardada mesmo quando a variável não é TSM
  $('#nEu').innerHTML = opts.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join(''); $('#nEu').value = sst ? S.nEu : 'mean';
  $('#nEu').disabled = !F.c3s || opts.length < 2;
}
function avgFields(fs) {
  const N = F.g2.nlat * F.g2.nlon, d = new Float32Array(N).fill(NaN);
  for (let i = 0; i < N; i++) { let s = 0, n = 0; for (const a of fs) { const v = a[i]; if (v === v) { s += v; n++; } } if (n) d[i] = s / n; }
  return d;
}
function renderNmmeMap() {
  const f = FIELDS[S.nVar], m = nmmeVar(f.v); if (!m) return;
  const i0 = +S.nSea.slice(1), ks = S.nSea[0] === 's' ? [m.k0 + i0, m.k0 + i0 + 1, m.k0 + i0 + 2] : [m.k0 + i0];
  const per = ks.length > 1 ? `${lab(ks[0])} a ${lab(ks[2])}` : labL(ks[0]);
  const dn = avgFields(ks.map(k => nmme(f.v, k)).filter(Boolean));
  const isS = f.v === 'tmpsfc', nm = f.n.replace(' (NMME)', '');
  const opt = { g: F.g2, region: S.nReg, landFill: isS };
  drawMap($('#nMap'), { ...opt, d: dn, sc: f.sc, unit: f.unit, dec: f.dec, alt: `${f.n} para ${ks.map(lab).join(', ')}` });
  $('#nTitle').innerHTML = `NMME · ${esc(per)} <span>${esc(nm)}, média do conjunto, inicialização ${lab(ymk(D.meta.nmme_init))}</span>`;
  colorbar($('#nBar'), f.sc, f.unit, f.dec);
  // europeus e diferença
  const src = isS ? S.nEu : 'mean', mdl = (F.c3s?.models || []).find(x => x.id === src);
  const ef = ks.map(k => c3sFld(f.v, src, k)), ok = F.c3s && ef.every(Boolean);
  let msg = '';
  if (!F.c3s) msg = 'Modelos europeus indisponíveis nesta atualização.';
  else if (f.v === 'z200') msg = 'A coleção do C3S usada aqui não tem altura de 200 hPa. Compare TSM, chuva ou temperatura a 2 m.';
  else if (!c3sVar(f.v, src)) msg = 'Esta variável dos modelos europeus não veio nesta atualização; o download tenta de novo na próxima execução.';
  else if (!ok) { const cv = c3sVar(f.v, src); msg = `Sem previsão europeia para ${per}: o C3S vai de ${lab(cv.k0)} a ${lab(cv.k0 + cv.n - 1)}.`; }
  const eName = mdl ? mdl.name : 'Europa (C3S)';
  $('#eTitle').innerHTML = `${esc(eName)} · ${esc(per)} <span>${esc(nm)}, ${mdl ? `sistema ${esc(mdl.sys)}` : `média de ${c3sVar(f.v, 'mean')?.nm ?? F.c3s?.models?.length ?? 0} modelos`}${F.c3s ? `, inicialização ${lab(ymk(F.c3s.init))}` : ''}</span>`;
  $('#dTitle').innerHTML = `Diferença · ${esc(per)} <span>${esc(eName)} − NMME</span>`;
  for (const [mp, ms, bar] of [['#eMap', '#eMsg', '#eBar'], ['#dMap', '#dMsg', '#dBar']]) { $(mp).hidden = !!msg; $(ms).hidden = !msg; $(ms).textContent = msg; if (msg) $(bar).innerHTML = ''; }
  if (msg) return;
  const de = avgFields(ef), dd = new Float32Array(de.length).fill(NaN);
  for (let i = 0; i < de.length; i++) if (de[i] === de[i] && dn[i] === dn[i]) dd[i] = de[i] - dn[i];
  const scd = { ...f.sc, step: f.sc.step / 2 };
  drawMap($('#eMap'), { ...opt, d: de, sc: f.sc, unit: f.unit, dec: f.dec, alt: `${nm} prevista por ${eName} para ${ks.map(lab).join(', ')}` });
  drawMap($('#dMap'), { ...opt, d: dd, sc: scd, unit: f.unit, dec: f.dec === 0 ? 0 : 2, alt: `Diferença entre ${eName} e NMME, ${nm}` });
  colorbar($('#eBar'), f.sc, f.unit, f.dec); colorbar($('#dBar'), scd, f.unit, f.dec);
}

/* ------------------------------------------------------------------ validação */
function renderValControls() {
  const opts = MAIN.filter(i => D.idx[i]).map(i => `<option value="${i}">${esc(nameOf(i))}</option>`).join('');
  $('#vIdx').innerHTML = opts; $('#vIdx').value = S.vIdx;
}
function hindcast(target) {
  const c = cfgNow(), T = c.T, H = 6, y0 = kY(T), out = { an: [], pf: [], pe: [], dp: [] }, obsA = [];
  for (let L = 1; L <= H; L++) { out.an.push([]); out.pf.push([]); out.pe.push([]); out.dp.push([]); obsA.push([]); }
  const rho = [];
  for (let L = 1; L <= H; L++) { const xs = [], ys = []; for (let y = 1950; y < y0; y++) { const a = Z(target, T - (y0 - y) * 12, false), b = Z(target, T - (y0 - y) * 12 + L, false); if (a != null && b != null) { xs.push(a); ys.push(b); } } rho.push(regress1(xs, ys, xs).r); }
  for (let Y = 1982; Y < y0; Y++) {
    const TY = T - (y0 - Y) * 12; if (TY + H > lastObs(target)) continue;
    const z0 = Z(target, TY, false); if (z0 == null) continue;
    const ex = [Y - 1, Y, Y + 1];
    const cA = { ...c, T: TY, F: 0, excl: [] }, cP = { ...c, T: TY, excl: [] };
    const topA = pickTop(analogs(cA, ex), cA), topP = c.F > 0 ? pickTop(analogs(cP, ex), cP) : topA;
    for (let L = 1; L <= H; L++) {
      const o = Z(target, TY + L, false); if (o == null) continue;
      obsA[L - 1].push(o);
      out.an[L - 1].push(compZ(topA, target, TY + L) ?? 0); out.pf[L - 1].push(compZ(topP, target, TY + L) ?? 0);
      out.pe[L - 1].push(z0); out.dp[L - 1].push(z0 * rho[L - 1]);
    }
  }
  const stat = (p, o) => { if (o.length < 8) return { r: null, rmse: null }; const q = regress1(p, o, p); const rmse = Math.sqrt(p.reduce((s, v, i) => s + (v - o[i]) ** 2, 0) / o.length); return { r: q.r, rmse }; };
  const res = []; for (let L = 1; L <= H; L++) { const o = obsA[L - 1]; res.push({ L, n: o.length, an: stat(out.an[L - 1], o), pf: stat(out.pf[L - 1], o), pe: stat(out.pe[L - 1], o), dp: stat(out.dp[L - 1], o), cl: Math.sqrt(o.reduce((s, v) => s + v * v, 0) / Math.max(1, o.length)) }); }
  return res;
}
function renderVal() {
  const t0 = performance.now(), id = S.vIdx, res = hindcast(id), T = AN.c.T;
  let h = '<thead><tr><th>Prazo</th><th>Análogos (só observado)</th><th>Com previsão perfeita</th><th>Persistência</th><th>Persistência amortecida</th><th>Erro: análogos / clim.</th><th>n</th></tr></thead><tbody>';
  for (const r of res) h += `<tr><td>${lab(T + r.L)} (+${r.L})</td><td>${fmt(r.an.r, 2)}</td><td>${fmt(r.pf.r, 2)}</td><td>${fmt(r.pe.r, 2)}</td><td>${fmt(r.dp.r, 2)}</td><td>${fmt(r.an.rmse, 2)} / ${fmt(r.cl, 2)}</td><td>${r.n}</td></tr>`;
  $('#vTab').innerHTML = h + '</tbody>';
  const mk = (name, color, key, dash) => ({ name, color, dash, dots: true, pts: res.map(r => [r.L, r[key].r]) });
  lineChart($('#vChart'), { h: 260, zero: true, y1: 1, series: [mk('Análogos', 'var(--s1)', 'an'), mk('Com previsão perfeita', 'var(--s3)', 'pf', '5 4'), mk('Persistência', 'var(--gray)', 'pe'), mk('Persistência amortecida', 'var(--s2)', 'dp')], xfmt: x => `+${x} ${x > 1 ? 'meses' : 'mês'}`, ticks: (a, b) => res.map(r => [r.L, `+${r.L}`]), yfmt: v => fmt(v, 1), tipfmt: v => fmt(v, 2), alt: 'Correlação por prazo de cada método' });
  $('#vLeg').innerHTML = '<span><i style="background:var(--s1)"></i>Análogos</span><span><i style="background:var(--s3)"></i>Com previsão perfeita</span><span><i style="background:var(--gray)"></i>Persistência</span><span><i style="background:var(--s2)"></i>Persistência amortecida</span>';
  const best = res.slice(0, 3).map(r => r.an.r - Math.max(r.pe.r ?? -1, r.dp.r ?? -1));
  $('#vNote').textContent = `${nameOf(id)}, ${res[0]?.n || 0} anos, ${Math.round(performance.now() - t0)} ms. ${best.every(b => b > 0.02) ? 'Os análogos superam a persistência nos 3 primeiros meses.' : best.some(b => b > 0.02) ? 'Os análogos superam a persistência só em parte dos prazos.' : 'Os análogos não superam a persistência neste índice e mês: use como cenário, não como previsão.'}`;
}

/* ------------------------------------------------------------------ dados */
const SRC = {
  'ERSST v5': ['TSM mensal 2° (NOAA NCEI, via PSL)', 'https://www.ncei.noaa.gov/products/extended-reconstructed-sst'],
  ONI: ['Oceanic Niño Index (NOAA CPC)', 'https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/ensostuff/ONI_v5.php'],
  SOI: ['Índice de Oscilação Sul (NOAA CPC)', 'https://www.cpc.ncep.noaa.gov/data/indices/'],
  'MEI v2': ['MEI v2 (NOAA PSL)', 'https://psl.noaa.gov/enso/mei/'],
  PDO: ['PDO a partir do ERSST v5 (NOAA NCEI)', 'https://www.ncei.noaa.gov/access/monitoring/pdo/'],
  AO: ['AO mensal (NOAA CPC)', 'https://www.cpc.ncep.noaa.gov/products/precip/CWlink/daily_ao_index/ao.shtml'],
  'AAO / SAM': ['AAO mensal (NOAA CPC)', 'https://www.cpc.ncep.noaa.gov/products/precip/CWlink/daily_ao_index/aao/aao.shtml'],
  NAO: ['NAO mensal (NOAA CPC)', 'https://www.cpc.ncep.noaa.gov/products/precip/CWlink/pna/nao.shtml'],
  PNA: ['PNA mensal (NOAA CPC)', 'https://www.cpc.ncep.noaa.gov/products/precip/CWlink/pna/pna.shtml'],
  'Padrões CPC (WP, EA...)': ['Padrões de teleconexão do HN (NOAA CPC)', 'https://www.cpc.ncep.noaa.gov/data/teledoc/telecontents.shtml'],
  'QBO 30 hPa': ['Vento zonal em 30 hPa (NOAA CPC)', 'https://www.cpc.ncep.noaa.gov/data/indices/'],
  'Conteúdo de calor': ['Conteúdo de calor do Pacífico equatorial, GODAS (NOAA CPC)', 'https://www.cpc.ncep.noaa.gov/products/GODAS/'],
  IASAS: ['IASAS, Anticiclone do Atlântico Sul (UNIFEI)', 'https://meteorologia.unifei.edu.br/teleconexoes/indices'],
  'TSM RG2': ['TSM RG2 (UNIFEI)', 'https://meteorologia.unifei.edu.br/teleconexoes/indices'],
  'TSM RG2+RG3': ['TSM RG2+RG3 (UNIFEI)', 'https://meteorologia.unifei.edu.br/teleconexoes/indices'],
  SASDI: ['SASDI (UNIFEI)', 'https://meteorologia.unifei.edu.br/teleconexoes/indices'],
  NMME: ['North American Multi-Model Ensemble (NOAA CPC)', 'https://www.cpc.ncep.noaa.gov/products/NMME/'],
  'C3S (Europa)': ['Modelos sazonais europeus: ECMWF, Met Office, Météo-France, DWD e CMCC (Copernicus C3S)', 'https://cds.climate.copernicus.eu/datasets/seasonal-postprocessed-single-levels'],
  GEFS: ['Previsões de 15 dias de AO, AAO, NAO e PNA (NOAA CPC)', 'https://www.cpc.ncep.noaa.gov/products/precip/CWlink/daily_ao_index/ao.shtml'],
  'PREC/L': ['Chuva sobre continentes, 2,5° (NOAA PSL)', 'https://psl.noaa.gov/data/gridded/data.precl.html'],
  'MJO (ROMI)': ['MJO em tempo real, ROMI (NOAA PSL)', 'https://psl.noaa.gov/mjo/mjoindex/']
};
function renderSources() {
  let h = '<thead><tr><th>Fonte</th><th>Último dado</th><th>Situação</th></tr></thead><tbody>';
  for (const [k, v] of Object.entries(D.meta.status)) {
    const s = SRC[k] || [k, ''], mon = /^\d{4}-\d{2}$/.test(v), lag = mon ? LASTK - ymk(v) : 0;
    const st = lag >= 3 ? `<span class="flag">parado desde ${lab(ymk(v))}</span>` : lag >= 2 ? '<span class="flag">atrasado</span>' : 'em dia';
    h += `<tr><td>${s[1] ? `<a href="${esc(s[1])}" target="_blank" rel="noopener">${esc(s[0])}</a>` : esc(s[0])}</td><td>${mon ? lab(ymk(v)) : esc(v.split('-').reverse().join('/'))}</td><td>${st}</td></tr>`;
  }
  $('#sSrc').innerHTML = h + '</tbody>';
  $('#sGen').textContent = `Dados gerados em ${D.meta.generated}. Contorno dos continentes: Natural Earth (domínio público).`;
  const repo = document.querySelector('meta[name=repo]')?.content;
  if (repo) $('#sRepo').innerHTML = `O código do site e do processamento é aberto (licença MIT): <a href="${esc(repo)}" target="_blank" rel="noopener">${esc(repo.replace(/^https?:\/\//, ''))}</a>. Os dados são baixados direto das fontes públicas e processados por dois scripts em Python, que rodam sozinhos todo dia no GitHub Actions.`;
}
function csvAll() {
  const ids = Object.keys(D.idx), k0 = Math.min(...ids.map(i => ser[i].k0));
  const L = ['mes,' + ids.join(',')];
  for (let k = k0; k <= LASTK; k++) L.push(`${kY(k)}-${String(kM(k) + 1).padStart(2, '0')},` + ids.map(i => ov(i, k) ?? '').join(','));
  return L.join('\n');
}

/* ------------------------------------------------------------------ eventos e início */
function bind() {
  const on = (sel, ev, fn) => $(sel).addEventListener(ev, fn);
  on('#copy', 'click', async () => { const txt = $$('#ins li').map(li => '• ' + li.textContent).join('\n'); try { await navigator.clipboard.writeText(`${$('#headline').textContent}\n${txt}`); $('#copied').textContent = 'Copiado.'; } catch (e) { $('#copied').textContent = 'Não foi possível copiar; selecione o texto manualmente.'; } });
  on('#oFld', 'change', e => { S.oFld = e.target.value; S.oMon = null; renderOceanControls(); renderOcean(); save(); });
  on('#oMon', 'change', e => { S.oMon = +e.target.value; renderOcean(); save(); });
  on('#oReg', 'change', e => { S.oReg = e.target.value; renderOcean(); save(); });
  on('#oBox', 'change', e => { S.oBox = e.target.checked; renderOcean(); save(); });
  on('#hBasin', 'change', e => { S.hBasin = e.target.value; renderHov(); save(); });
  on('#hN', 'change', e => { S.hN = +e.target.value; renderHov(); save(); });
  on('#iSel', 'change', e => { S.iSel = e.target.value; renderIndex(); save(); });
  on('#iPer', 'change', e => { S.iPer = e.target.value; renderIndex(); save(); });
  on('#iUnit', 'change', e => { S.iUnit = e.target.value; renderIndex(); save(); });
  on('#iCsv', 'click', () => downloadText(`${S.iSel}.csv`, csvIndex(S.iSel)));
  on('#sCsv', 'click', () => downloadText('indices_teleconexoes.csv', csvAll()));
  const num = (sel, key, lo, hi, isInt = true) => on(sel, 'change', e => { let v = +e.target.value; if (!isFinite(v)) v = S0[key]; v = clamp(isInt ? Math.round(v) : v, lo, hi); e.target.value = v; S[key] = v; runAnalogs(); });
  num('#aW', 'aW', 1, 12); num('#aF', 'aF', 0, 9); num('#aWf', 'aWf', 0, 1, false); num('#aN', 'aN', 2, 15); num('#aFrom', 'aFrom', 1950, 2010);
  on('#aMet', 'change', e => { S.aMet = e.target.value; runAnalogs(); });
  on('#aRef', 'change', e => { S.aRef = +e.target.value === LASTK ? null : +e.target.value; S.excl = []; runAnalogs(); });
  on('#aReg', 'change', e => { S.aReg = e.target.value; runAnalogs(); });
  on('#aWt', 'change', e => { S.aWt = e.target.value; runAnalogs(); });
  on('#aDet', 'change', e => { S.aDet = e.target.checked; runAnalogs(); });
  on('#aTrajI', 'change', e => { S.aTrajI = e.target.value; renderTraj(); save(); });
  on('#aCmpMode', 'change', e => { S.aCmpMode = e.target.value; renderCmp(); save(); });
  on('#aMMon', 'change', e => { S.aMMon = +e.target.value; renderAMaps(); save(); });
  on('#aMWho', 'change', e => { S.aMWho = e.target.value; renderAMaps(); save(); });
  on('#aMReg', 'change', e => { S.aMReg = e.target.value; renderAMaps(); save(); });
  on('#aPSea', 'change', e => { S.aPSea = e.target.value; renderAPrec(); save(); });
  on('#aPReg', 'change', e => { S.aPReg = e.target.value; renderAPrec(); save(); });
  on('#aPUnit', 'change', e => { S.aPUnit = e.target.value; renderAPrec(); save(); });
  for (const [sel, key, fn, cast] of [['#tIdx', 'tIdx', renderTele], ['#tSea', 'tSea', renderTele], ['#tFld', 'tFld', renderTele], ['#tLag', 'tLag', renderTele, Number], ['#tYrs', 'tYrs', renderTele], ['#tKind', 'tKind', renderTele], ['#tReg', 'tReg', renderTele], ['#xSea', 'xSea', renderMatrix], ['#xLag', 'xLag', renderMatrix, Number], ['#xGrp', 'xGrp', renderMatrix], ['#nVar', 'nVar', () => { renderEuSel(); renderNmmeMap(); }], ['#nSea', 'nSea', renderNmmeMap], ['#nReg', 'nReg', renderNmmeMap], ['#vIdx', 'vIdx', renderVal]])
    on(sel, 'change', e => { S[key] = cast ? cast(e.target.value) : e.target.value; fn(); save(); });
  on('#pPIdx', 'change', e => { S.pPIdx = e.target.value; renderPlume(); renderCmpEu(); save(); });
  on('#pCmp', 'click', e => { const tr = e.target.closest('tr[data-id]'); if (!tr) return; S.pPIdx = tr.dataset.id; $('#pPIdx').value = S.pPIdx; renderPlume(); renderCmpEu(); save(); $('#pPlume').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  on('#nEu', 'change', e => { S.nEu = e.target.value; renderNmmeMap(); save(); });
  on('#tDet', 'change', e => { S.tDet = e.target.checked; renderTele(); renderMatrix(); save(); });
  on('#vRun', 'click', () => { $('#vNote').textContent = 'Calculando…'; setTimeout(renderVal, 20); });
  // tema: claro por padrão; o botão alterna para escuro e a escolha fica salva no navegador
  const themeBtn = $('#themeBtn'), root = document.documentElement;
  const syncTheme = () => { const d = root.dataset.theme === 'dark'; themeBtn.textContent = d ? 'Tema claro' : 'Tema escuro'; themeBtn.setAttribute('aria-pressed', String(d)); };
  syncTheme();
  on('#themeBtn', 'click', () => {
    const d = root.dataset.theme !== 'dark';
    if (d) root.dataset.theme = 'dark'; else delete root.dataset.theme;
    try { localStorage.setItem('mtc-theme', d ? 'dark' : 'light'); } catch (e) {}
    syncTheme(); _pal.clear(); for (const el of $$('.mapw,.chart')) el._draw && el._draw(); renderAll();
  });
}
function renderAll() {
  renderHead(); renderOcean(); renderHov(); renderIndex(); runAnalogs(); renderTele(); renderMatrix(); renderForecasts(); renderSources(); renderPanorama();
}
function start(hot) {
  const files = [{ name: 'indices.json', size: 380000 }, { name: 'fields.json', size: 240000 }, { name: 'land.json', size: 53000 }, { name: 'sst2.b64.txt', size: 351000 }, { name: 'nmme.b64.txt', size: 770000 }, { name: 'sst4.b64.txt', size: 3165000 }, { name: 'prec.b64.txt', size: 3941000 }, { name: 'hov.b64.txt', size: 222000 }, { name: 'c3s.b64.txt', size: 1030000 }];
  const totAll = files.reduce((s, f) => s + f.size, 0);
  fetchAll('data/', files, got => { const n = Object.values(got).reduce((a, b) => a + b, 0); $('#prog').textContent = `${(n / 1048576).toFixed(1).replace('.', ',')} MB`; $('#pbar').style.width = Math.min(100, n / totAll * 100) + '%'; })
    .then(B => {
      const dec = new TextDecoder();
      D = JSON.parse(dec.decode(B['indices.json'])); F = JSON.parse(dec.decode(B['fields.json'])); setLand(JSON.parse(dec.decode(B['land.json'])));
      const i8 = buf => { const s = atob(dec.decode(buf).trim()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Int8Array(u.buffer); };
      SST4 = i8(B['sst4.b64.txt']); SST2 = i8(B['sst2.b64.txt']); NM = i8(B['nmme.b64.txt']); PREC = i8(B['prec.b64.txt']); HOV = i8(B['hov.b64.txt']); C3 = i8(B['c3s.b64.txt']);
      LASTK = ymk(D.meta.last_field); K4 = ymk(F.sst4.start); K2 = ymk(F.sst2.start); KH = ymk(F.hov.start); KP = F.prec ? ymk(F.prec.start) : 0;
      prepSeries();
      S = { ...S0, ...(store.get(LSK) || {}), ...(hot || {}) };
      if (S.aRef != null && (S.aRef > LASTK || S.aRef < LASTK - 120)) S.aRef = null;
      const idxOpts = CATS.map(cat => { const ids = Object.keys(D.idx).filter(i => D.idx[i].cat === cat); return ids.length ? `<optgroup label="${esc(cat)}">${ids.map(i => `<option value="${i}">${esc(nameOf(i))}</option>`).join('')}</optgroup>` : ''; }).join('');
      $('#iSel').innerHTML = idxOpts; if (!D.idx[S.iSel]) S.iSel = 'n34'; $('#iSel').value = S.iSel; $('#iPer').value = S.iPer; $('#iUnit').value = S.iUnit;
      $('#load').hidden = true; $('#app').hidden = false;
      initRegionSelects(); renderOceanControls(); renderAnalogControls(); renderTeleControls(); renderValControls(); bind(); renderAll();
      setTimeout(renderVal, 400);
      window.claude?.hot?.snapshot?.(() => S);
    })
    .catch(err => { $('#load').innerHTML = `Não foi possível carregar os dados: ${esc(err.message)}`; console.error(err); });
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
