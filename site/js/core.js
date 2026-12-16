/* Monitor de Teleconexões: utilidades, cores, mapas e gráficos (sem bibliotecas externas). Licença MIT. */
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESF = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEAS3 = ['DJF', 'JFM', 'FMA', 'MAM', 'AMJ', 'MJJ', 'JJA', 'JAS', 'ASO', 'SON', 'OND', 'NDJ'];
const ymk = s => { const [y, m] = s.split('-').map(Number); return y * 12 + m - 1; };
const kY = k => Math.floor(k / 12), kM = k => ((k % 12) + 12) % 12;
const lab = k => MES[kM(k)] + '/' + String(kY(k)).slice(2);
const labL = k => MESF[kM(k)] + ' de ' + kY(k);
const num = (v, d) => Math.abs(v).toFixed(d).replace('.', ',');
const isNum = v => v != null && isFinite(v);
const fmt = (v, d = 1) => { if (!isNum(v)) return '–'; const s = num(v, d); return (v < 0 && /[1-9]/.test(s) ? '−' : '') + s; };
const fmtS = (v, d = 1) => { if (!isNum(v)) return '–'; const s = num(v, d); if (!/[1-9]/.test(s)) return s; return (v > 0 ? '+' : '−') + s; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const latLab = la => Math.abs(Math.round(la)) + '°' + (la < -0.5 ? 'S' : la > 0.5 ? 'N' : '');
const lonLab = lo => { let l = ((lo + 180) % 360 + 360) % 360 - 180; l = Math.round(l); return l === 0 ? '0°' : Math.abs(l) === 180 ? '180°' : Math.abs(l) + '°' + (l < 0 ? 'W' : 'E'); };
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* armazenamento indisponível */ } }
};

/* ------------------------------------------------------------------ cores */
let _probe;
function cssColor(name) {
  if (!_probe) { _probe = document.createElement('i'); _probe.style.display = 'none'; document.body.appendChild(_probe); }
  _probe.style.color = `var(${name})`;
  return getComputedStyle(_probe).color;
}
const rgbOf = s => { const m = String(s).match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [0, 0, 0]; };
const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const isDark = () => { const [r, g, b] = rgbOf(cssColor('--bg')); return (r + g + b) / 3 < 110; };
const RAMPS = {
  light: {
    rdbu: { neg: ['#d1e5f0', '#92c5de', '#4393c3', '#2166ac', '#053061'], pos: ['#fddbc7', '#f4a582', '#d6604d', '#b2182b', '#67001f'] },
    brbg: { neg: ['#f6e8c3', '#dfc27d', '#bf812d', '#8c510a', '#543005'], pos: ['#c7eae5', '#80cdc1', '#35978f', '#01665e', '#003c30'] }
  },
  dark: {
    rdbu: { neg: ['#1f3a5f', '#245a95', '#2f7fcb', '#5aa7ec', '#9ccaf6', '#d6ebff'], pos: ['#5a2a33', '#8f3236', '#c54a3d', '#ec7a54', '#f8ad85', '#ffdcc4'] },
    brbg: { neg: ['#4a3a22', '#7a5520', '#a8772c', '#cf9d4f', '#e8c88a', '#f7e6c4'], pos: ['#1e4744', '#1f6c64', '#2a9387', '#4dbcab', '#8adbcd', '#c9f1ea'] }
  }
};
function stepAt(arr, t) { // t em [0,1]
  const x = t * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(x)), f = x - i;
  if (arr.length === 1) return hex2rgb(arr[0]);
  const a = hex2rgb(arr[i]), b = hex2rgb(arr[i + 1]);
  return a.map((v, j) => Math.round(v + (b[j] - v) * f));
}
const _pal = new Map();
function palette(sc) { // sc = {step, n, ramp}
  const key = sc.ramp + sc.n + (isDark() ? 'd' : 'l');
  if (_pal.has(key)) return _pal.get(key);
  const R = RAMPS[isDark() ? 'dark' : 'light'][sc.ramp];
  const mid = rgbOf(cssColor('--mid'));
  const out = [];
  for (let i = sc.n; i >= 1; i--) out.push(stepAt(R.neg, sc.n === 1 ? 0 : (i - 1) / (sc.n - 1)));
  out.push(mid);
  for (let i = 1; i <= sc.n; i++) out.push(stepAt(R.pos, sc.n === 1 ? 0 : (i - 1) / (sc.n - 1)));
  _pal.set(key, out);
  return out;
}
const binOf = (v, sc) => clamp(Math.round(v / sc.step), -sc.n, sc.n) + sc.n;
const rgbStr = c => `rgb(${c[0]},${c[1]},${c[2]})`;
function cellStyle(z, sc = { step: 0.5, n: 5, ramp: 'rdbu' }) {
  if (!isNum(z)) return '';
  const c = palette(sc)[binOf(z, sc)];
  const L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return `background:${rgbStr(c)};color:${L < 128 ? '#fff' : '#10223a'}`;
}

/* ------------------------------------------------------------------ montagem responsiva */
const RO = new ResizeObserver(es => { for (const e of es) { const el = e.target; const w = el.clientWidth; if (w && el._w !== w) { el._w = w; el._draw && el._draw(); } } });
function mount(el, fn) { el._draw = fn; el._w = el.clientWidth; RO.observe(el); fn(); }
function tipEl(el) { let t = el.querySelector(':scope > .tip'); if (!t) { t = document.createElement('div'); t.className = 'tip'; el.appendChild(t); } return t; }
function placeTip(el, tip, x, y) {
  tip.style.display = 'block';
  const w = tip.offsetWidth, W = el.clientWidth;
  tip.style.left = clamp(x + 14 + w > W ? x - w - 14 : x + 14, 0, Math.max(0, W - w)) + 'px';
  tip.style.top = Math.max(0, y - 10) + 'px';
}

/* ------------------------------------------------------------------ mapas */
const REG = {
  glob: { n: 'Global', lo: [20, 380], la: [-62, 72] },
  trop: { n: 'Faixa tropical', lo: [20, 380], la: [-35, 35] },
  pac: { n: 'Pacífico', lo: [110, 295], la: [-45, 45] },
  atl: { n: 'Atlântico', lo: [275, 385], la: [-55, 45] },
  ind: { n: 'Índico', lo: [25, 125], la: [-45, 28] },
  sam: { n: 'América do Sul', lo: [272, 330], la: [-57, 14] },
  ams: { n: 'Américas', lo: [190, 345], la: [-57, 60] }
};
let LANDR = [];
function setLand(rings) {
  LANDR = rings.map(r => { let a = 1e9, b = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); b = Math.max(b, r[i]); } return { p: r, a, b }; });
}
function sampler(g, d) {
  const { lat0, dlat, nlat, lon0, dlon, nlon } = g;
  return (la, lo) => {
    const fi = (la - lat0) / dlat;
    if (fi < -0.5 || fi > nlat - 0.5) return NaN;
    let fj = (lo - lon0) / dlon; fj = ((fj % nlon) + nlon) % nlon;
    let i0 = Math.floor(fi), j0 = Math.floor(fj); const di = fi - i0, dj = fj - j0;
    const j1 = (j0 + 1) % nlon; let s = 0, w = 0, v, ww;
    if (i0 >= 0) {
      v = d[i0 * nlon + j0]; ww = (1 - di) * (1 - dj); if (v === v && ww > 0) { s += v * ww; w += ww; }
      v = d[i0 * nlon + j1]; ww = (1 - di) * dj; if (v === v && ww > 0) { s += v * ww; w += ww; }
    }
    if (i0 + 1 < nlat) {
      v = d[(i0 + 1) * nlon + j0]; ww = di * (1 - dj); if (v === v && ww > 0) { s += v * ww; w += ww; }
      v = d[(i0 + 1) * nlon + j1]; ww = di * dj; if (v === v && ww > 0) { s += v * ww; w += ww; }
    }
    return w > 0.2 ? s / w : NaN;
  };
}
function nearest(g, d, la, lo) {
  const i = Math.round((la - g.lat0) / g.dlat); if (i < 0 || i >= g.nlat) return NaN;
  const j = ((Math.round((lo - g.lon0) / g.dlon) % g.nlon) + g.nlon) % g.nlon;
  return d[i * g.nlon + j];
}
/* o: {g, d, sc, region, unit, dec, boxes, stip, bg:'land'|'sea', landFill, onClick, h} */
function drawMap(el, o) {
  el._o = o;
  mount(el, () => paintMap(el));
}
function paintMap(el) {
  const o = el._o; if (!o) return;
  const R = REG[o.region] || REG.glob, lw = R.lo[1] - R.lo[0], lh = R.la[1] - R.la[0];
  const W = el.clientWidth || 600, H = Math.round(W * lh / lw);
  let cv = el.querySelector('canvas');
  if (!cv) {
    cv = document.createElement('canvas'); el.appendChild(cv);
    cv.setAttribute('role', 'img');
    const tip = tipEl(el);
    cv.addEventListener('mousemove', e => {
      const oo = el._o, RR = REG[oo.region] || REG.glob, r = cv.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const lo = RR.lo[0] + x / r.width * (RR.lo[1] - RR.lo[0]), la = RR.la[1] - y / r.height * (RR.la[1] - RR.la[0]);
      const v = oo.d ? nearest(oo.g, oo.d, la, lo) : NaN;
      tip.innerHTML = `${latLab(la)} ${lonLab(lo)}` + (v === v ? ` · <b>${fmtS(v, oo.dec ?? 1)}</b> ${esc(oo.unit || '')}` : '');
      placeTip(el, tip, x, y);
    });
    cv.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
    cv.addEventListener('click', e => {
      const oo = el._o; if (!oo.onClick) return;
      const RR = REG[oo.region] || REG.glob, r = cv.getBoundingClientRect();
      oo.onClick(RR.la[1] - (e.clientY - r.top) / r.height * (RR.la[1] - RR.la[0]), RR.lo[0] + (e.clientX - r.left) / r.width * (RR.lo[1] - RR.lo[0]));
    });
  }
  cv.setAttribute('aria-label', o.alt || 'Mapa');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.height = H + 'px';
  const ctx = cv.getContext('2d');
  const land = cssColor('--land'), coast = cssColor('--coast'), ink = cssColor('--ink'), mut = cssColor('--mut');
  ctx.fillStyle = o.bg === 'sea' ? cssColor('--soft') : land;
  ctx.fillRect(0, 0, cv.width, cv.height);
  if (o.d) {
    const rw = Math.min(cv.width, o.res || 560), rh = Math.max(1, Math.round(rw * lh / lw));
    const off = document.createElement('canvas'); off.width = rw; off.height = rh;
    const octx = off.getContext('2d'), img = octx.createImageData(rw, rh), px = img.data;
    const pal = palette(o.sc), smp = sampler(o.g, o.d), sc = o.sc;
    for (let y = 0; y < rh; y++) {
      const la = R.la[1] - (y + 0.5) / rh * lh;
      for (let x = 0; x < rw; x++) {
        const v = smp(la, R.lo[0] + (x + 0.5) / rw * lw), p = (y * rw + x) * 4;
        if (v !== v) continue;
        const c = pal[binOf(v, sc)]; px[p] = c[0]; px[p + 1] = c[1]; px[p + 2] = c[2]; px[p + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, 0, 0, cv.width, cv.height);
  }
  const X = lo => (lo - R.lo[0]) / lw * cv.width, Y = la => (R.la[1] - la) / lh * cv.height;
  // continentes
  ctx.beginPath();
  for (const r of LANDR) for (const off of [-360, 0, 360, 720]) {
    if (r.b + off < R.lo[0] || r.a + off > R.lo[1]) continue;
    const p = r.p; ctx.moveTo(X(p[0] + off), Y(p[1]));
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(X(p[i] + off), Y(p[i + 1]));
    ctx.closePath();
  }
  if (o.landFill) { ctx.fillStyle = land; ctx.fill(); }
  ctx.strokeStyle = coast; ctx.lineWidth = 0.8 * dpr; ctx.stroke();
  // grade
  const pick = (span, px, min) => [10, 20, 30, 60, 90].find(s => s / span * px >= min) || 90;
  const st = pick(lw, W, 62), sl = pick(lh, H, 34);
  ctx.save(); ctx.strokeStyle = mut; ctx.globalAlpha = 0.25; ctx.lineWidth = 0.6 * dpr; ctx.setLineDash([2 * dpr, 3 * dpr]);
  ctx.beginPath();
  for (let lo = Math.ceil(R.lo[0] / st) * st; lo <= R.lo[1]; lo += st) { ctx.moveTo(X(lo), 0); ctx.lineTo(X(lo), cv.height); }
  for (let la = Math.ceil(R.la[0] / sl) * sl; la <= R.la[1]; la += sl) { ctx.moveTo(0, Y(la)); ctx.lineTo(cv.width, Y(la)); }
  ctx.stroke(); ctx.restore();
  ctx.font = `${11 * dpr}px Inter,system-ui,sans-serif`; ctx.fillStyle = mut; ctx.textBaseline = 'top';
  for (let lo = Math.ceil(R.lo[0] / st) * st; lo < R.lo[1] - st / 3; lo += st) if (X(lo) > 20 * dpr) ctx.fillText(lonLab(lo), X(lo) + 3 * dpr, cv.height - 14 * dpr);
  ctx.textBaseline = 'middle';
  for (let la = Math.ceil(R.la[0] / sl) * sl; la <= R.la[1]; la += sl) if (Y(la) > 10 * dpr && Y(la) < cv.height - 20 * dpr) ctx.fillText(latLab(la), 3 * dpr, Y(la));
  // pontilhado
  if (o.stip && o.stip.length) {
    ctx.fillStyle = ink; ctx.globalAlpha = 0.65;
    const rr = Math.max(1, 1.1 * dpr);
    for (const [la, lo0] of o.stip) for (const off of [-360, 0, 360]) {
      const lo = lo0 + off; if (lo < R.lo[0] || lo > R.lo[1] || la < R.la[0] || la > R.la[1]) continue;
      ctx.beginPath(); ctx.arc(X(lo), Y(la), rr, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // caixas
  if (o.boxes) {
    ctx.strokeStyle = ink; ctx.lineWidth = 1.4 * dpr; ctx.fillStyle = ink; ctx.textBaseline = 'bottom';
    ctx.font = `600 ${11 * dpr}px Inter,system-ui,sans-serif`;
    for (const b of o.boxes) b.rects.forEach((q, n) => {
      for (const off of [-360, 0, 360]) {
        const a = q[2] + off, c = q[3] + off; if (c < R.lo[0] || a > R.lo[1]) continue;
        ctx.setLineDash(n ? [4 * dpr, 3 * dpr] : []);
        ctx.strokeRect(X(a), Y(q[1]), X(c) - X(a), Y(q[0]) - Y(q[1]));
        if (!n) ctx.fillText(b.label, X(a) + 2 * dpr, Y(q[1]) - 1 * dpr);
      }
    });
    ctx.setLineDash([]);
  }
}
function colorbar(el, sc, unit, dec = 1) {
  const pal = palette(sc), n = pal.length;
  let h = '<div class="cbar">' + pal.map(c => `<div style="background:${rgbStr(c)}"></div>`).join('') + '</div><div class="cbar-l" style="position:relative;height:16px">';
  for (let i = 0; i < n; i += 2) {
    const v = (i - sc.n) * sc.step;
    h += `<span style="position:absolute;left:${(i + 0.5) / n * 100}%;transform:translateX(-50%)">${i === 0 ? '≤' : i === n - 1 ? '≥' : ''}${fmtS(v, dec)}</span>`;
  }
  el.innerHTML = h + `</div><div class="note" style="text-align:right">${esc(unit)}</div>`;
}

/* ------------------------------------------------------------------ gráficos (SVG) */
function niceTicks(a, b, n = 5) {
  if (!(b > a)) { a -= 1; b += 1; }
  const raw = (b - a) / n, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
  const st = (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
  const out = []; for (let v = Math.ceil(a / st) * st; v <= b + st * 1e-6; v += st) out.push(+v.toFixed(10));
  return { ticks: out, step: st };
}
function monthTicks(x0, x1, pw) {
  const span = x1 - x0, out = [];
  const every = span > 360 ? 120 : span > 180 ? 60 : span > 96 ? 24 : span > 40 ? 12 : span > 20 ? 6 : 3;
  for (let k = Math.ceil(x0); k <= x1; k++) {
    if (every >= 12 ? kM(k) === 0 && kY(k) % (every / 12) === 0 : kM(k) % every === 0) out.push([k, every >= 12 ? String(kY(k)) : lab(k)]);
  }
  return out;
}
/* o: {series:[{name,color,pts:[[x,y]],w,dash,op,band,end}], h, x0,x1,y0,y1, xfmt, ticks:'month'|fn, yfmt, hlines:[{y,label}], vline:{x,label}, sign:true, zero:true, mr, tipx} */
function lineChart(el, o) {
  el._o = o;
  mount(el, () => paintChart(el));
}
function paintChart(el) {
  const o = el._o, W = el.clientWidth || 600, H = o.h || 300;
  const m = { l: o.ml ?? 46, r: o.mr ?? 14, t: 12, b: 28 }, pw = Math.max(50, W - m.l - m.r), ph = H - m.t - m.b;
  let xs = [], ys = [];
  for (const s of o.series) {
    for (const p of s.pts) if (isNum(p[1])) { xs.push(p[0]); ys.push(p[1]); }
    if (s.band) for (const b of s.band) if (isNum(b[1])) ys.push(b[1], b[2]);
  }
  if (!xs.length) { el.innerHTML = '<p class="note">Sem dados para mostrar.</p>'; return; }
  for (const h of o.hlines || []) ys.push(h.y);
  let x0 = o.x0 ?? Math.min(...xs), x1 = o.x1 ?? Math.max(...xs);
  if (x1 === x0) x1 = x0 + 1;
  let y0 = o.y0 ?? Math.min(...ys), y1 = o.y1 ?? Math.max(...ys);
  if (o.zero !== false) { y0 = Math.min(y0, 0); y1 = Math.max(y1, 0); }
  const pad = (y1 - y0) * 0.06 || 1; if (o.y0 == null) y0 -= pad; if (o.y1 == null) y1 += pad;
  const X = x => m.l + (x - x0) / (x1 - x0) * pw, Y = y => m.t + (y1 - y) / (y1 - y0) * ph;
  const yf = o.yfmt || (v => fmt(v, Math.abs(y1 - y0) < 4 ? 1 : 0));
  const mut = 'var(--mut)', line = 'var(--line)';
  let g = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(o.alt || 'Gráfico')}">`;
  const yt = niceTicks(y0, y1, Math.max(3, Math.round(ph / 55))).ticks;
  for (const t of yt) g += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(t)}" y2="${Y(t)}" stroke="${line}" stroke-width="1"/><text x="${m.l - 6}" y="${Y(t) + 4}" text-anchor="end">${yf(t)}</text>`;
  const xt = o.ticks === 'month' || !o.ticks ? monthTicks(x0, x1, pw) : o.ticks(x0, x1);
  let lastX = -1e9;
  for (const [x, l] of xt) { const px = X(x); if (px - lastX < 46) continue; lastX = px; g += `<line x1="${px}" x2="${px}" y1="${m.t + ph}" y2="${m.t + ph + 4}" stroke="${mut}"/><text x="${px}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>`; }
  if (y0 < 0 && y1 > 0) g += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(0)}" y2="${Y(0)}" stroke="${mut}" stroke-width="1"/>`;
  for (const h of o.hlines || []) g += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(h.y)}" y2="${Y(h.y)}" stroke="${mut}" stroke-dasharray="3 4" opacity=".8"/>` + (h.label ? `<text x="${m.l + pw - 2}" y="${Y(h.y) - 4}" text-anchor="end">${esc(h.label)}</text>` : '');
  if (o.vline) g += `<line x1="${X(o.vline.x)}" x2="${X(o.vline.x)}" y1="${m.t}" y2="${m.t + ph}" stroke="${mut}" stroke-dasharray="2 3"/>` + (o.vline.label ? `<text x="${X(o.vline.x) + 4}" y="${m.t + 12}">${esc(o.vline.label)}</text>` : '');
  const uid = 'c' + Math.random().toString(36).slice(2, 8);
  for (const s of o.series) {
    if (s.band) {
      const b = s.band.filter(p => isNum(p[1]));
      if (b.length > 1) g += `<path d="M${b.map(p => X(p[0]) + ',' + Y(p[2])).join('L')}L${b.slice().reverse().map(p => X(p[0]) + ',' + Y(p[1])).join('L')}Z" fill="${s.color}" opacity="${s.bandOp ?? 0.16}"/>`;
    }
  }
  if (o.sign) {
    const s = o.series[0], segs = []; let cur = [];
    for (const p of s.pts) { if (isNum(p[1])) cur.push(p); else if (cur.length) { segs.push(cur); cur = []; } }
    if (cur.length) segs.push(cur);
    const d = segs.filter(q => q.length > 1).map(q => `M${X(q[0][0])},${Y(0)}L${q.map(p => X(p[0]) + ',' + Y(p[1])).join('L')}L${X(q[q.length - 1][0])},${Y(0)}Z`).join('');
    g += `<defs><clipPath id="${uid}u"><rect x="0" y="0" width="${W}" height="${Y(0)}"/></clipPath><clipPath id="${uid}d"><rect x="0" y="${Y(0)}" width="${W}" height="${H}"/></clipPath></defs>`;
    g += `<path d="${d}" fill="var(--warm)" opacity=".55" clip-path="url(#${uid}u)"/><path d="${d}" fill="var(--cool)" opacity=".55" clip-path="url(#${uid}d)"/>`;
  }
  for (const s of o.series) {
    let d = '', pen = false;
    for (const p of s.pts) { if (!isNum(p[1])) { pen = false; continue; } d += (pen ? 'L' : 'M') + X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1); pen = true; }
    if (d) g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.w ?? 2}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''} opacity="${s.op ?? 1}" stroke-linejoin="round" stroke-linecap="round"/>`;
    if (s.dots) for (const p of s.pts) if (isNum(p[1])) g += `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="3" fill="${s.color}"/>`;
    if (s.end) { const p = [...s.pts].reverse().find(q => isNum(q[1])); if (p) g += `<text x="${X(p[0]) + 6}" y="${Y(p[1]) + 4}" style="fill:var(--ink);font-weight:600">${esc(s.end)}</text>`; }
  }
  g += `<line class="xh" x1="0" x2="0" y1="${m.t}" y2="${m.t + ph}" stroke="var(--ink)" stroke-width="1" opacity="0"/>`;
  g += `<rect x="${m.l}" y="${m.t}" width="${pw}" height="${ph}" fill="transparent" class="hit"/></svg>`;
  el.innerHTML = g;
  const tip = tipEl(el), svg = el.querySelector('svg'), xh = svg.querySelector('.xh');
  const allx = [...new Set(xs)].sort((a, b) => a - b);
  const xfmt = o.xfmt || (x => lab(x));
  svg.querySelector('.hit').addEventListener('mousemove', e => {
    const r = svg.getBoundingClientRect(), mx = (e.clientX - r.left) * W / r.width;
    const xv = x0 + (mx - m.l) / pw * (x1 - x0);
    let best = allx[0]; for (const x of allx) if (Math.abs(x - xv) < Math.abs(best - xv)) best = x;
    xh.setAttribute('x1', X(best)); xh.setAttribute('x2', X(best)); xh.setAttribute('opacity', '.35');
    const rows = [];
    for (const s of o.series) {
      if (s.notip) continue;
      const p = s.pts.find(q => q[0] === best); if (!p || !isNum(p[1])) continue;
      rows.push(`<div><i style="background:${s.color}"></i>${esc(s.name)}: <b>${(o.tipfmt || yf)(p[1])}</b>${s.band ? (() => { const b = s.band.find(q => q[0] === best); return b && isNum(b[1]) ? ` <span style="color:var(--mut)">(${(o.tipfmt || yf)(b[1])} a ${(o.tipfmt || yf)(b[2])})</span>` : ''; })() : ''}</div>`);
    }
    tip.innerHTML = `<div style="font-weight:600;margin-bottom:2px">${esc(xfmt(best))}</div>` + rows.slice(0, 14).join('') + (rows.length > 14 ? `<div class="note">+${rows.length - 14}</div>` : '');
    placeTip(el, tip, X(best) * r.width / W, (e.clientY - r.top));
  });
  svg.querySelector('.hit').addEventListener('mouseleave', () => { tip.style.display = 'none'; xh.setAttribute('opacity', '0'); });
}
function spark(obs, fc, w = 120, h = 28) {
  const all = [...obs, ...fc].filter(isNum); if (!all.length) return '';
  let a = Math.min(0, ...all), b = Math.max(0, ...all); if (b - a < 1) { const c = (a + b) / 2; a = c - 0.5; b = c + 0.5; }
  const n = obs.length + fc.length, X = i => 2 + i / (n - 1 || 1) * (w - 4), Y = v => 2 + (b - v) / (b - a) * (h - 4);
  const path = (arr, off) => { let d = '', pen = false; arr.forEach((v, i) => { if (!isNum(v)) { pen = false; return; } d += (pen ? 'L' : 'M') + X(i + off).toFixed(1) + ',' + Y(v).toFixed(1); pen = true; }); return d; };
  const lastObs = [...obs].reverse().findIndex(isNum), li = obs.length - 1 - lastObs;
  const fcd = fc.length ? path([obs[li], ...new Array(obs.length - 1 - li).fill(null), ...fc], li) : '';
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="0" x2="${w}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--line)"/><path d="${path(obs, 0)}" fill="none" stroke="var(--ink)" stroke-width="1.5"/>${fcd ? `<path d="${fcd}" fill="none" stroke="var(--acc)" stroke-width="1.5" stroke-dasharray="3 2"/>` : ''}</svg>`;
}

/* ------------------------------------------------------------------ Hovmöller (canvas) */
/* o: {rows:[{k, vals:Float32Array, fc}], lons:[..], sc, unit} */
function drawHov(el, o) { el._o = o; mount(el, () => paintHov(el)); }
function paintHov(el) {
  const o = el._o, W = el.clientWidth || 600, n = o.rows.length, nl = o.lons.length;
  const m = { l: 56, r: 8, t: 6, b: 24 }, rowH = clamp(Math.round(560 / n), 7, 16), H = m.t + m.b + rowH * n;
  let cv = el.querySelector('canvas');
  if (!cv) {
    cv = document.createElement('canvas'); el.appendChild(cv); cv.setAttribute('role', 'img');
    const tip = tipEl(el);
    cv.addEventListener('mousemove', e => {
      const oo = el._o, r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const pw = r.width - 56 - 8, rh = (r.height - 6 - 24) / oo.rows.length;
      const i = Math.floor((y - 6) / rh), j = Math.round((x - 56) / pw * (oo.lons.length - 1));
      if (i < 0 || i >= oo.rows.length || j < 0 || j >= oo.lons.length) { tip.style.display = 'none'; return; }
      const row = oo.rows[i], v = row.vals[j];
      tip.innerHTML = `${lab(row.k)}${row.fc ? ' (NMME)' : ''} · ${lonLab(oo.lons[j])}` + (v === v ? ` · <b>${fmtS(v, 1)}</b> °C` : '');
      placeTip(el, tip, x, y);
    });
    cv.addEventListener('mouseleave', () => { el.querySelector('.tip').style.display = 'none'; });
  }
  cv.setAttribute('aria-label', o.alt || 'Diagrama de Hovmöller');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.height = H + 'px';
  const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, cv.width, cv.height);
  const off = document.createElement('canvas'); off.width = nl; off.height = n;
  const octx = off.getContext('2d'), img = octx.createImageData(nl, n), pal = palette(o.sc);
  ctx.fillStyle = cssColor('--land'); ctx.fillRect(m.l * dpr, m.t * dpr, (W - m.l - m.r) * dpr, rowH * n * dpr);
  o.rows.forEach((r, i) => { for (let j = 0; j < nl; j++) { const v = r.vals[j], p = (i * nl + j) * 4; if (v !== v) continue; const c = pal[binOf(v, o.sc)]; img.data[p] = c[0]; img.data[p + 1] = c[1]; img.data[p + 2] = c[2]; img.data[p + 3] = 255; } });
  octx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(off, m.l * dpr, m.t * dpr, (W - m.l - m.r) * dpr, rowH * n * dpr);
  const mut = cssColor('--mut'), ink = cssColor('--ink');
  ctx.font = `${11 * dpr}px Inter,system-ui,sans-serif`; ctx.fillStyle = mut; ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
  const every = rowH >= 12 ? 1 : rowH >= 9 ? 2 : 3;
  o.rows.forEach((r, i) => { if (kM(r.k) % every === 0) ctx.fillText(lab(r.k), (m.l - 6) * dpr, (m.t + (i + 0.5) * rowH) * dpr); });
  const fi = o.rows.findIndex(r => r.fc);
  if (fi > 0) { ctx.strokeStyle = ink; ctx.lineWidth = 2 * dpr; ctx.setLineDash([6 * dpr, 4 * dpr]); ctx.beginPath(); ctx.moveTo(m.l * dpr, (m.t + fi * rowH) * dpr); ctx.lineTo((W - m.r) * dpr, (m.t + fi * rowH) * dpr); ctx.stroke(); ctx.setLineDash([]); }
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const pw = W - m.l - m.r, lo0 = o.lons[0], lo1 = o.lons[nl - 1];
  const lst = [10, 20, 30, 60].find(s => s / (lo1 - lo0) * pw >= 56) || 60;
  for (let lo = Math.ceil(lo0 / lst) * lst; lo <= lo1; lo += lst) { const x = clamp(m.l + (lo - lo0) / (lo1 - lo0) * pw, m.l + 16, W - m.r - 18); ctx.fillText(lonLab(lo), x * dpr, (H - m.b + 6) * dpr); }
}

/* ------------------------------------------------------------------ diagrama de fase da MJO */
function drawMjo(el, mj, days = 40) {
  const n = mj.dates.length, i0 = Math.max(0, n - days), S = 360, c = S / 2, sc = S / 2 / 4;
  const P = (x, y) => [c + x * sc, c - y * sc];
  let g = `<svg viewBox="0 0 ${S} ${S}" role="img" aria-label="Diagrama de fase da MJO nos últimos ${days} dias">`;
  g += `<rect x="0" y="0" width="${S}" height="${S}" fill="none" stroke="var(--line)"/>`;
  g += `<line x1="0" y1="${c}" x2="${S}" y2="${c}" stroke="var(--line)"/><line x1="${c}" y1="0" x2="${c}" y2="${S}" stroke="var(--line)"/>`;
  g += `<line x1="0" y1="0" x2="${S}" y2="${S}" stroke="var(--line)"/><line x1="${S}" y1="0" x2="0" y2="${S}" stroke="var(--line)"/>`;
  g += `<circle cx="${c}" cy="${c}" r="${sc}" fill="var(--soft)" stroke="var(--mut)"/>`;
  const ph = [[1, -0.92, -0.38], [2, -0.38, -0.92], [3, 0.38, -0.92], [4, 0.92, -0.38], [5, 0.92, 0.38], [6, 0.38, 0.92], [7, -0.38, 0.92], [8, -0.92, 0.38]];
  for (const [p, x, y] of ph) { const [px, py] = P(x * 3.5, y * 3.5); g += `<text x="${px}" y="${py + 4}" text-anchor="middle" style="font-weight:600;font-size:14px">${p}</text>`; }
  g += `<text x="${c}" y="${S - 8}" text-anchor="middle">Oceano Índico</text><text transform="translate(${S - 10},${c}) rotate(90)" text-anchor="middle">Continente Marítimo</text>`;
  g += `<text x="${c}" y="16" text-anchor="middle">Pacífico Oeste</text><text transform="translate(14,${c}) rotate(-90)" text-anchor="middle">Hem. Ocidental e África</text>`;
  let d = '';
  for (let i = i0; i < n; i++) { const [px, py] = P(clamp(mj.x[i], -4, 4), clamp(mj.y[i], -4, 4)); d += (i === i0 ? 'M' : 'L') + px.toFixed(1) + ',' + py.toFixed(1); }
  g += `<path d="${d}" fill="none" stroke="var(--s1)" stroke-width="2"/>`;
  for (let i = i0; i < n; i++) {
    const [px, py] = P(clamp(mj.x[i], -4, 4), clamp(mj.y[i], -4, 4)), last = i === n - 1;
    g += `<circle cx="${px}" cy="${py}" r="${last ? 6 : 3}" fill="${last ? 'var(--acc)' : 'var(--s1)'}" stroke="var(--bg)" stroke-width="${last ? 2 : 1}"><title>${mj.dates[i]} · amplitude ${fmt(mj.amp[i], 2)}</title></circle>`;
    if (i === i0 || mj.dates[i].endsWith('-01') || last) g += `<text x="${px + 7}" y="${py - 6}" style="fill:var(--ink)">${mj.dates[i].slice(8)}/${mj.dates[i].slice(5, 7)}</text>`;
  }
  el.innerHTML = g + '</svg>';
}
function mjoPhase(x, y) {
  const a = Math.atan2(y, x) * 180 / Math.PI; // -180..180
  return clamp(Math.floor((a + 180) / 45) + 1, 1, 8);
}

/* ------------------------------------------------------------------ carregamento */
async function fetchAll(base, files, onp) {
  const got = {}, tot = {};
  const one = async f => {
    const r = await fetch(base + f.name, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${f.name}: HTTP ${r.status}`);
    tot[f.name] = Math.max(+r.headers.get('content-length') || 0, f.size || 0);
    if (!r.body || !r.body.getReader) { const b = await r.arrayBuffer(); got[f.name] = b.byteLength; onp(got, tot); return b; }
    const rd = r.body.getReader(), chunks = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); n += value.length; got[f.name] = n; onp(got, tot); }
    const u = new Uint8Array(n); let o = 0; for (const c of chunks) { u.set(c, o); o += c.length; }
    return u.buffer;
  };
  const out = await Promise.all(files.map(one));
  return Object.fromEntries(files.map((f, i) => [f.name, out[i]]));
}
function downloadText(name, text, type = 'text/csv') {
  const b = new Blob([text], { type: type + ';charset=utf-8' }), a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
