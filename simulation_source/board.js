// Draws the circuit board surface: tracks, pads, vias and printed labels.
import * as THREE from 'three';
import SAVED from './tracks.json';      // the tracks below, found once and saved, because the search takes half a second. make_tracks.mjs writes it.

export const BOARD = { x0: -12, x1: 172, y0: -12, y1: 192, thick: 1.6 };
const W = BOARD.x1 - BOARD.x0, H = BOARD.y1 - BOARD.y0;

export function random(seed) {           // small repeatable random generator
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Chips: centre, body size, pins per side, and which sides have pins
const CHIPS = [
  { x: 103, y: 88, w: 15, h: 15, n: 11, quad: true, name: 'U1' },
  { x: 104, y: 44, w: 13, h: 13, n: 9, quad: true, name: 'U2' },
  { x: 57, y: 53, w: 13, h: 7, n: 8, name: 'U3' },
  { x: 108, y: 146, w: 15, h: 7, n: 9, name: 'U4' },
  { x: 25, y: 141, w: 10, h: 6, n: 6, name: 'U5' },
  { x: 154, y: 128, w: 12, h: 7, n: 7, name: 'U6' },
  { x: 58, y: 97, w: 11, h: 6, n: 7, name: 'U7' },
];

export function layout(points) {
  const rnd = random(11), pads = [], small = [];
  for (const c of CHIPS) {
    const pitch = 1.27, off = ((c.n - 1) * pitch) / 2;
    for (let i = 0; i < c.n; i++) {
      const s = i * pitch - off;
      pads.push({ x: c.x + s, y: c.y + c.h / 2 + 1.6, w: 0.7, h: 1.9 }, { x: c.x + s, y: c.y - c.h / 2 - 1.6, w: 0.7, h: 1.9 });
      if (c.quad) pads.push({ x: c.x + c.w / 2 + 1.6, y: c.y + s, w: 1.9, h: 0.7 }, { x: c.x - c.w / 2 - 1.6, y: c.y + s, w: 1.9, h: 0.7 });
    }
  }
  for (let i = 0; i < 16; i++) for (const k of [0, 1]) pads.push({ x: 164 + k * 2.54, y: 78 + i * 2.54 - 20, r: 0.85 });
  const free = (x, y, d) =>
    points.every(([a, b]) => Math.hypot(a - x, b - y) > d + 4.5) &&
    CHIPS.every((c) => Math.abs(c.x - x) > c.w / 2 + 3 + d || Math.abs(c.y - y) > c.h / 2 + 3 + d) &&
    small.every((s) => Math.hypot(s.x - x, s.y - y) > d + 2.6) && (x < 160 - d || y < 52 || y > 102) && y > 1;
  for (let i = 0; i < 900 && small.length < 74; i++) {     // resistors and capacitors
    const x = -6 + rnd() * 170, y = 2 + rnd() * 184;
    if (!free(x, y, 1.6)) continue;
    const up = rnd() > 0.5, part = { x, y, up, name: (rnd() > 0.5 ? 'R' : 'C') + (small.length + 1) };
    small.push(part);
    for (const s of [-1, 1]) pads.push({ x: x + (up ? 0 : s * 0.95), y: y + (up ? s * 0.95 : 0), w: up ? 1.2 : 0.9, h: up ? 0.9 : 1.2 });
  }
  return { pads, small };
}

// Route tracks on a 1 mm grid. A track never crosses another track or a drill pad.
export function routeTracks(points, pads) {
  const rnd = random(5), used = new Int32Array((W + 1) * (H + 1)), at = (x, y) => y * (W + 1) + x;
  const gx = (x) => Math.round(x - BOARD.x0), gy = (y) => Math.round(y - BOARD.y0);
  const block = (x, y, r, id) => {
    for (let j = Math.floor(-r); j <= r; j++) for (let i = Math.floor(-r); i <= r; i++)
      if (i * i + j * j <= r * r) { const a = gx(x) + i, b = gy(y) + j; if (a >= 0 && b >= 0 && a <= W && b <= H) used[at(a, b)] = id; }
  };
  const ends = [];
  points.forEach(([x, y], i) => { block(x, y, 4, i + 1); for (let k = 0; k < 3; k++) ends.push({ x, y, id: i + 1, hole: true }); });
  pads.forEach((p, i) => { const id = 100 + i; block(p.x, p.y, 0, id); ends.push({ x: p.x, y: p.y, id }); });
  const vias = [];
  for (let i = 0; i < 3000 && vias.length < 150; i++) {
    const x = Math.round(-8 + rnd() * 174), y = Math.round(2 + rnd() * 184);
    let ok = true;
    for (let a = -2; a <= 2 && ok; a++) for (let b = -2; b <= 2; b++) if (used[at(gx(x) + a, gy(y) + b)]) { ok = false; break; }
    if (CHIPS.some((c) => Math.abs(c.x - x) < c.w / 2 + 1 && Math.abs(c.y - y) < c.h / 2 + 1)) ok = ok && rnd() > 0.6;
    if (ok) { const id = 1000 + vias.length; block(x, y, 1, id); vias.push({ x, y, id, used: 0 }); }
  }
  const tracks = [], cost = new Float32Array(used.length), from = new Int32Array(used.length), mark = new Int32Array(used.length);
  const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  let run = 0;
  const search = (a, b) => {
    run++;
    const s = at(gx(a.x), gy(a.y)), g = at(gx(b.x), gy(b.y)), tx = gx(b.x), ty = gy(b.y), heap = [];
    const push = (n) => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } }
      return top;
    };
    cost[s] = 0; mark[s] = run; from[s] = -1; push([0, s, -1]);
    let steps = 0;
    while (heap.length && steps++ < 9000) {
      const [, n, dir] = pop();
      if (n === g) { const path = []; for (let c = g; c !== -1; c = from[c]) path.push([(c % (W + 1)) + BOARD.x0, Math.floor(c / (W + 1)) + BOARD.y0]); return path.reverse(); }
      const x = n % (W + 1), y = Math.floor(n / (W + 1));
      for (let k = 0; k < 8; k++) {
        const nx = x + D[k][0], ny = y + D[k][1];
        if (nx < 3 || ny < 12 || nx > W - 3 || ny > H - 3) continue;
        const m = at(nx, ny), u = used[m];
        if (u && u !== a.id && u !== b.id) continue;
        if (k % 2) { const p = used[at(x, ny)], q = used[at(nx, y)]; if (p && q && p !== a.id && p !== b.id) continue; }
        const turn = dir < 0 || dir === k ? 0 : Math.min((k - dir + 8) % 8, (dir - k + 8) % 8) > 1 ? 6 : 1.4;
        const c = cost[n] + (k % 2 ? 1.414 : 1) + turn;
        if (mark[m] !== run || c < cost[m] - 1e-4) {
          mark[m] = run; cost[m] = c; from[m] = n;
          const dx = Math.abs(nx - tx), dy = Math.abs(ny - ty);
          push([c + Math.max(dx, dy) + 0.414 * Math.min(dx, dy), m, k]);
        }
      }
    }
    return null;
  };
  for (const e of ends.sort(() => rnd() - 0.5)) {
    const near = vias.filter((v) => v.used < 2).map((v) => [Math.hypot(v.x - e.x, v.y - e.y) * (0.7 + rnd() * 0.9), v]).filter((v) => v[0] > 7).sort((p, q) => p[0] - q[0]);
    for (const [, v] of near.slice(rnd() > 0.6 ? 3 : 0).slice(0, 3)) {
      const path = search(e, v);
      if (!path) continue;
      v.used++;
      const id = 5000 + tracks.length;
      for (const [x, y] of path) { const m = at(gx(x), gy(y)); if (!used[m]) used[m] = id; }
      tracks.push({ path, wide: e.hole && rnd() > 0.45 });
      break;
    }
  }
  return { tracks, vias };
}

// Returns colour, surface (roughness + metal) and height textures
export function boardTextures(points, size = 12) {
  const holes = points.slice(1), { pads, small } = layout(holes), { tracks, vias } = SAVED.holes === holes.join() ? SAVED : routeTracks(holes, pads);
  const layer = (fill) => {
    const c = document.createElement('canvas'); c.width = W * size; c.height = H * size;
    const g = c.getContext('2d'); g.fillStyle = fill; g.fillRect(0, 0, c.width, c.height);
    g.setTransform(size, 0, 0, -size, -BOARD.x0 * size, BOARD.y1 * size); g.lineCap = g.lineJoin = 'round';
    return g;
  };
  const colour = layer('#0a4a2f'), surface = layer('rgb(0,92,0)'), height = layer('#606060'), all = [colour, surface, height];
  const paint = (cs, draw) => all.forEach((g, i) => { g.fillStyle = g.strokeStyle = cs[i]; draw(g); });
  const rect = (g, x, y, w, h) => g.fillRect(x - w / 2, y - h / 2, w, h), dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const rnd = random(3);

  // glass weave showing faintly through the green mask
  colour.globalAlpha = 0.05;
  for (let y = BOARD.y0; y < BOARD.y1; y += 0.9) { colour.fillStyle = '#d8ffd0'; colour.fillRect(BOARD.x0, y, W, 0.4); }
  for (let x = BOARD.x0; x < BOARD.x1; x += 0.9) { colour.fillStyle = '#001a08'; colour.fillRect(x, BOARD.y0, 0.4, H); }
  colour.globalAlpha = 1;

  // ground copper under the mask, with a gap around every track
  const COPPER = ['#0f6840', 'rgb(0,84,40)', '#8a8a8a'], GAP = ['#083f28', 'rgb(0,96,0)', '#5a5a5a'];
  paint(COPPER, (g) => g.fillRect(BOARD.x0 + 2.5, BOARD.y0 + 11, W - 5, H - 13.5));
  const trace = (g, t, w) => { g.lineWidth = w; g.beginPath(); t.path.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  paint(GAP, (g) => { for (const t of tracks) trace(g, t, t.wide ? 1.25 : 0.95); holes.forEach(([x, y]) => dot(g, x, y, 3.9)); vias.forEach((v) => dot(g, v.x, v.y, 0.95)); pads.forEach((p) => (p.r ? dot(g, p.x, p.y, p.r + 0.45) : rect(g, p.x, p.y, p.w + 0.6, p.h + 0.6))); });
  paint(['#15794b', 'rgb(0,78,50)', '#a2a2a2'], (g) => { for (const t of tracks) trace(g, t, t.wide ? 0.72 : 0.42); });

  // exposed gold: pads, vias, edge fingers
  const GOLD = ['#f0c56a', 'rgb(0,84,190)', '#b4b4b4'];
  paint(GOLD, (g) => {
    holes.forEach(([x, y]) => dot(g, x, y, 3.1));
    pads.forEach((p) => (p.r ? dot(g, p.x, p.y, p.r) : rect(g, p.x, p.y, p.w, p.h)));
    vias.forEach((v) => dot(g, v.x, v.y, 0.55));
    for (let x = 48; x < 138; x += 2.54) g.fillRect(x, BOARD.y0 + 0.6, 1.7, 7.2);
    for (const [x, y] of [[-7, 187], [167, 187], [167, 3]]) dot(g, x, y, 1);
  });
  paint(['#07130c', 'rgb(0,150,0)', '#202020'], (g) => { vias.forEach((v) => dot(g, v.x, v.y, 0.26)); pads.filter((p) => p.r).forEach((p) => dot(g, p.x, p.y, 0.42)); });
  // small centre marks show where the drill must go
  paint(['#8d6a2c', 'rgb(0,130,220)', '#909090'], (g) => holes.forEach(([x, y]) => dot(g, x, y, 0.35)));

  // white printed labels
  const INK = ['#eef1e6', 'rgb(0,140,0)', '#c0c0c0'];
  const text = (g, s, x, y, mm, align = 'center') => { g.save(); g.translate(x, y); g.scale(1, -1); g.font = `600 ${mm}px Bahnschrift, "DIN Alternate", Arial, sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, 0, 0); g.restore(); };
  paint(INK, (g) => {
    g.lineWidth = 0.28;
    holes.forEach(([x, y], i) => { g.beginPath(); g.arc(x, y, 4.25, 0, 7); g.stroke(); });
    for (const c of CHIPS) { g.strokeRect(c.x - c.w / 2, c.y - c.h / 2, c.w, c.h); dot(g, c.x - c.w / 2 + 1.5, c.y - c.h / 2 + 1.5, 0.5); text(g, c.name, c.x, c.y, 2.6); }
    small.forEach((s) => { const w = s.up ? 1.9 : 3.6, h = s.up ? 3.6 : 1.9; g.lineWidth = 0.18; g.strokeRect(s.x - w / 2, s.y - h / 2, w, h); });
    g.lineWidth = 0.5; g.beginPath(); g.moveTo(-3, 0); g.lineTo(0, 3); g.lineTo(3, 0); g.lineTo(0, -3); g.closePath(); g.stroke(); dot(g, 0, 0, 0.7);
    text(g, 'H', 6, -0.2, 5);
    text(g, 'KKMM4843', 24, 180, 6); text(g, 'PCB DRILLING  REV A', 24, 174.6, 2.6);
  });
  // hole numbers sit on a small clear patch so they can be read from far away
  holes.forEach(([x, y], i) => {
    const right = x < 131, tx = x + (right ? 5.4 : -5.4), w = i > 8 ? 6.4 : 3.8;
    paint(GAP, (g) => g.fillRect(right ? tx - 0.5 : tx - w + 0.5, y - 2.9, w, 5.8));
    paint(INK, (g) => text(g, String(i + 1), tx, y - 0.2, 5.4, right ? 'left' : 'right'));
  });

  // very light dust and handling marks keep the surface from looking perfect
  surface.globalAlpha = 0.05;
  for (let i = 0; i < 260; i++) { surface.strokeStyle = 'rgb(0,220,0)'; surface.lineWidth = 0.12; const x = BOARD.x0 + rnd() * W, y = BOARD.y0 + rnd() * H, a = rnd() * 6; surface.beginPath(); surface.moveTo(x, y); surface.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14); surface.stroke(); }

  return all.map((g, i) => {
    const t = new THREE.CanvasTexture(g.canvas); t.anisotropy = 16; if (!i) t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}
