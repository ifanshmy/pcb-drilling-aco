// The film: scenes, cameras, on-screen numbers and controls.
// To rebuild simulation.html after a change: python make_data.py data.json, then npm install three esbuild,
// npx esbuild film.js --bundle --minify --format=esm --outfile=out.js, and put out.js in place of /*SCRIPT*/ in page.html.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createKit, Machine, wx, FLOOR, LOAD } from './machine.js';
import { buildHall } from './hall.js';
import { Picture } from './render.js';
import DATA from './data.json';

// ---------- numbers (same formulas as the Python program) ----------
const { speed, drill, handling, boards, deadline, routes, curves, evaluations } = DATA;
const boardTime = (mm, h = handling) => mm / speed + 20 * drill + h;
const batch = (mm, h = handling) => (boardTime(mm, h) * boards) / 60;
const LIMIT = ((deadline * 60) / boards - 20 * drill - handling) * speed;
const f = (v, d = 2) => v.toFixed(d);
const COLOUR = { Baseline: '#d7dadb', ACO: '#35d3b4', PSO: '#ff8f45', GA: '#96a4ff' };
const INK = '#f4f2ec', SOFT = '#c6ccca', BAD = '#ff6a5c', GOOD = '#35d3b4', GAP = 240;

// ---------- 3D set-up ----------
const VW = 1920, VH = 1080, SHUTTER = 1 / 60, stage = document.getElementById('stage'), glCanvas = document.getElementById('gl'), ui = document.getElementById('ui'), g = ui.getContext('2d');
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 16 / 9, 1, 2600), eye = camera.clone();
const kit = Object.assign(createKit(DATA.points), { speed, drill }), stageInfo = { hall: buildHall(scene, kit, GAP), exposure: 1.2 };
const machines = routes.map((r, i) => { const m = new Machine(kit, r, COLOUR[r.key], (i - 1.5) * GAP); scene.add(m.root); return m; });

// lights: two rows of ceiling panels, a work light on the spindle, and light that bounces around the hall
const sun = (colour, power, size) => { const l = new THREE.DirectionalLight(colour, power); l.castShadow = true; l.shadow.mapSize.set(size, size); l.shadow.bias = -0.0003; scene.add(l, l.target); return l; };
const key = sun('#fff4e6', 2.7, 2048), second = sun('#e3eeff', 0.95, 2048), work = new THREE.SpotLight('#f2f7ff', 420, 46, 0.62, 0.8, 1.7); scene.add(work, work.target);
function lightOn(m, dist, i = 0, n = 1) {
  const x = m.root.position.x, size = dist < 34 ? 17 : dist < 110 ? 52 : 190, jx = n > 1 ? ((i * 0.7548777) % 1) - 0.5 : 0, jz = n > 1 ? ((i * 0.5698403) % 1) - 0.5 : 0, sx = x + (size < 20 ? m.carriage.position.x : 0), sz = size < 20 ? 0 : 14;
  for (const [l, px, py, pz, wide] of [[key, -95, 250, 150, 1], [second, 130, 230, -40, 1.3]]) { l.target.position.set(sx, 0, sz); l.position.set(sx + px + jx * 82 * wide, py, sz + pz + jz * 74 * wide); l.target.updateMatrixWorld(); const c = l.shadow.camera; if (c.right !== size) { c.left = c.bottom = -size; c.right = c.top = size; c.near = 20; c.far = 620; c.updateProjectionMatrix(); l.shadow.normalBias = size < 20 ? 0.012 : size < 60 ? 0.05 : 0.25; } l.shadow.radius = n > 1 ? 1.2 : size < 20 ? 6 : 3; }
  work.position.set(x + m.carriage.position.x + 7, 15, 9); work.target.position.set(x + m.carriage.position.x, 0, 0); work.target.updateMatrixWorld();
}
{ // record the hall's light twice, so light that hits the floor and walls also lights the machines
  machines.forEach((m) => (m.root.visible = false)); lightOn(machines[1], 400); const maker = new THREE.PMREMGenerator(renderer), fill = new THREE.HemisphereLight('#eef4f6', '#6d6a64', 1.6); scene.add(fill);
  for (let i = 0; i < 2; i++) { const t = maker.fromScene(scene, 0, 1, 2400, { position: new THREE.Vector3(-120, 26, 34) }); scene.environment = t.texture; scene.remove(fill); }
  scene.environmentIntensity = 0.8; machines.forEach((m) => (m.root.visible = true));
}
const picture = new Picture(renderer, scene, stageInfo), small = new Picture(renderer, scene, { ...stageInfo, noMirror: true });

// ---------- drawing helpers for text ----------
const FONT = 'Bahnschrift, "DIN Alternate", "Roboto Condensed", Arial, sans-serif';
function T(s, x, y, size = 32, { c = INK, w = 400, a = 'left', max } = {}) {
  g.font = `${w} ${size}px ${FONT}`; g.fillStyle = c; g.textAlign = a; g.textBaseline = 'alphabetic';
  if (!max) { g.fillText(s, x, y); return g.measureText(s).width; }
  let line = '', n = 0; for (const word of s.split(' ')) { if (line && g.measureText(line + ' ' + word).width > max) { g.fillText(line, x, y + n++ * size * 1.32); line = word; } else line = line ? line + ' ' + word : word; }
  g.fillText(line, x, y + n * size * 1.32); return n + 1;
}
const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const L = (x1, y1, x2, y2, c, w = 2, dash = []) => { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.setLineDash([]); };
const ease = (t, a = 0, b = 1) => { const p = Math.max(0, Math.min(1, (t - a) / (b - a))); return p * p * (3 - 2 * p); };
const alpha = (v, fn) => { if (v <= 0) return; g.save(); g.globalAlpha *= Math.min(1, v); fn(); g.restore(); };
function shade(x0, y0, x1, y1, a, b) { const k = g.createLinearGradient(x0, y0, x1, y1); k.addColorStop(0, a); if (x1 > x0) k.addColorStop(0.6, a.replace(/[\d.]+\)$/, '.66)')); k.addColorStop(1, b); g.fillStyle = k; g.fillRect(0, 0, VW, VH); }
let spoken = '';
function caption(lines, t) {                    // lines: [start time, text]
  let i = lines.length - 1; while (i > 0 && t < lines[i][0]) i--;
  const [from, text] = lines[i], end = lines[i + 1]?.[0] ?? 1e9;
  shade(0, VH - 260, 0, VH, 'rgba(8,11,12,0)', 'rgba(8,11,12,.86)');
  alpha(Math.min(ease(t, from, from + 0.4), 1 - ease(t, end - 0.25, end)), () => T(text, VW / 2, VH - 58, 38, { a: 'center', w: 500 }));
  if (text !== spoken) document.getElementById('live').textContent = spoken = text;
}

// ---------- route scenes ----------
const SLOW = 0.5, LEAD = 2.6, HOLD = 6.2;
const look = (px, py, pz, tx, ty, tz, fov = 30, lens = 0.003) => ({ p: [px, py, pz], t: [tx, ty, tz], fov, lens });
function smooth(m, clock) { let x = 0; for (let i = -6; i <= 6; i++) x += m.at(clock + i * 0.09).x; return wx(x / 13); }
function smoothTable(m, clock) { let y = 0; for (let i = -10; i <= 10; i++) y += m.at(clock + i * 0.12).y; return (y / 21 - 90) / 10; }
// very small hand movement, like a real camera operator
const sway = (t, k) => Math.sin(t * 0.83 + k) * 0.5 + Math.sin(t * 1.71 + k * 2.3) * 0.3 + Math.sin(t * 3.37 + k * 4.1) * 0.12;

function soloCamera(m, i, t) {
  const X = m.root.position.x, run = m.finish / SLOW, k = (t - LEAD) / run, x = X + smooth(m, Math.max(0, t - LEAD) * SLOW), s = i % 2 ? -1 : 1, d = t * 0.7;
  if (k < 0.2) return look(X + s * (92 - d * 5), 58 - d * 1.5, 190 - d * 5, X - 24, 5, -4, 38, 0.004);
  if (k < 0.5) return look(x + s * (6.6 - k * 5), 3.5 + k, 13.6, x - 1.5, 1.35, 0, 33, 0.02);
  if (k < 0.72) return look(x - s * 13, 9.5 + k * 4, 21, x - 2.4, 1.2, 0, 33, 0.014);
  const lift = ease(t, LEAD + run + 0.9, LEAD + run + 2.6), a = ease(k, 0.72, 1.05), z = smoothTable(m, (t - LEAD) * SLOW) * 0.7 * (1 - lift); return look(X - 1 + a * 2, 43 + lift * 16, 37 - a * 3 + lift * 20 + z, X - 1.6 + lift * 0.4, 0, 3.4 + lift * (LOAD - 0.6) + z, 35, 0.004);
}

function miniMap(m, s, colour, x, y, w) {
  const k = w / 176, px = (a) => x + (a + 8) * k, py = (b) => y + (182 - b) * k, h = 194 * k;
  R(x - 16, y - 50, w + 32, h + 104, 'rgba(8,11,12,.82)'); T('Shown at half speed', x, y + h + 38, 23, { c: SOFT }); T('Route map', x, y - 16, 24, { c: SOFT });
  g.lineWidth = 3.4; g.strokeStyle = colour; g.lineJoin = 'round'; g.beginPath(); g.moveTo(px(0), py(0));
  for (let i = 0; i < s.leg; i++) g.lineTo(px(m.steps[i].b[0]), py(m.steps[i].b[1])); g.lineTo(px(s.x), py(s.y)); g.stroke();
  const drilled = new Set(m.plan.route.slice(0, s.done));
  DATA.points.forEach(([a, b], i) => { if (!i) return; g.beginPath(); g.arc(px(a), py(b), 5.5, 0, 7); g.fillStyle = drilled.has(i) ? colour : '#0b0f10'; g.fill(); g.lineWidth = 2; g.strokeStyle = drilled.has(i) ? colour : '#8b9391'; g.stroke(); T(String(i), px(a) + (i === 17 || i === 18 ? -9 : 9), py(b) - 7, 17, { a: i === 17 || i === 18 ? 'right' : 'left', c: drilled.has(i) ? INK : SOFT }); });
  R(px(0) - 6, py(0) - 6, 12, 12, '#ffb454'); T('H', px(0) + 11, py(0) + 6, 20, { w: 700, c: '#ffb454' });
  g.beginPath(); g.arc(px(s.x), py(s.y), 9, 0, 7); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
}

function soloHud(m, s, t) {
  const r = m.plan, c = COLOUR[r.key], total = r.length, B = batch(total), late = B > deadline, done = t - LEAD - m.finish / SLOW;
  shade(0, 0, 800, 0, 'rgba(8,11,12,.86)', 'rgba(8,11,12,0)');
  T(r.key === 'Baseline' ? 'Baseline' : r.key, 84, 158, 112, { c, w: 700 }); T(r.name, 88, 212, 38, { w: 600 }); T(r.detail, 88, 256, 28, { c: SOFT });
  T(f(s.dist), 84, 408, 104, { w: 600 }); T('mm travelled', 88, 450, 28, { c: SOFT });
  // distance against the 900 mm limit
  const w = 430, px = (v) => 88 + (v / 1100) * w; R(88, 484, w, 12, 'rgba(255,255,255,.16)'); R(88, 484, px(s.dist) - 88, 12, s.dist > LIMIT ? BAD : c); R(px(LIMIT) - 2, 470, 4, 40, INK); T(`${LIMIT} mm limit`, px(LIMIT), 540, 24, { a: 'center' });
  T(f(s.clock), 84, 640, 68, { w: 600 }); T('seconds, travel + drilling', 88, 676, 25, { c: SOFT });
  T(`${s.done}`, 84, 764, 68, { w: 600 }); T('of 20 holes drilled', 88, 800, 25, { c: SOFT });
  if (s.home) alpha(ease(done, 0, 0.3), () => { R(320, 712, 196, 54, '#ffb454'); T('Back at H', 418, 750, 32, { a: 'center', c: '#15100a', w: 700 }); });
  miniMap(m, s, c, 1540, 130, 300);
  // visiting order
  const order = ['H', ...r.route, 'H'], x0 = 88, step = 79.4;
  order.forEach((n, i) => { const on = i === 0 || (i <= 20 ? s.done >= i : s.home), now = !on && s.leg + 1 === i; R(x0 + i * step, 852, 70, 48, on ? c : now ? 'rgba(255,255,255,.28)' : 'rgba(8,11,12,.7)'); T(String(n), x0 + i * step + 35, 887, 29, { a: 'center', w: 600, c: on ? '#0b0f10' : now ? INK : SOFT }); });
  alpha(ease(done, 1.5, 2.1), () => {
    R(1450, 584, 406, 236, 'rgba(8,11,12,.92)'); R(1450, 584, 10, 236, late ? BAD : GOOD);
    T(`${f(B)} min`, 1484, 662, 70, { w: 700 }); T('for 480 boards, with', 1486, 702, 25, { c: SOFT }); T('5.00 s handling each', 1486, 734, 25, { c: SOFT });
    T(late ? `${f(B - deadline)} min late` : `${f(deadline - B)} min early`, 1486, 794, 42, { w: 700, c: late ? BAD : GOOD });
  });
}
const WORDS = {
  Baseline: ['The factory always moves to the nearest hole that is not drilled yet.', 'Each move looks short, but some far holes are left until the end.', 'The last holes need long moves across the whole board.', 'Total travel is 1044.19 mm. The order finishes 7.69 minutes late.'],
  ACO: ['ACO copies ants. Short routes collect more pheromone, so more ants follow them.', 'Old pheromone evaporates, so weak routes are slowly forgotten.', 'The route becomes one clean loop, with no crossing moves.', 'Total travel is 794.85 mm. The order finishes 5.61 minutes early.'],
  PSO: ['PSO gives every hole a number. Sorting the numbers gives the drilling order.', 'Each particle moves towards its own best route and the best route of the swarm.', 'This is the best of 10 PSO runs, and it still has crossing moves.', 'Total travel is 923.66 mm. The order finishes 1.26 minutes late.'],
  GA: ['GA copies evolution. Good routes become parents and share parts of their order.', 'A swap mutation exchanges two holes, to try something new.', 'The best of 10 GA runs is good, but not the shortest.', 'Total travel is 836.15 mm. The order finishes 3.41 minutes early.'],
};
const solo = (i) => {
  const m = machines[i], run = m.finish / SLOW, w = WORDS[m.plan.key], len = LEAD + run + HOLD;
  return { name: m.plan.key, len, machine: i, camera: (t) => soloCamera(m, i, t),
    pose: (t, T0) => m.pose((t - LEAD) * SLOW, T0, ease(t, LEAD + run + 0.9, LEAD + run + 2.6), SLOW),
    hud: (t, s) => { soloHud(m, s, t); caption([[0, w[0]], [LEAD + run * 0.32, w[1]], [LEAD + run * 0.68, w[2]], [LEAD + run + 0.9, w[3]]], t); } };
};
const finished = (T0) => machines.forEach((m) => m.pose(99, T0, 1));

// ---------- other scenes ----------
const RACE = 0.6, order = [0, 1, 2, 3], racePark = (m, t) => ease(t, 1.7 + m.finish / RACE, 3.2 + m.finish / RACE), racePose = (m, t, T0) => m.pose((t - 1.2) * RACE, T0, racePark(m, t), RACE);
const scenes = [
  { name: 'Question', len: 13, machine: 1, pose: (t, T0) => machines.forEach((m) => m.pose(t * 0.7, T0, 0, 0.7)),
    camera: (t) => (t < 7 ? look(-520 + t * 16, 62 - t * 1.5, 262, -330 + t * 17, 2, -40, 42, 0.002) : look(-120 + machines[1].carriage.position.x * 0.2 - 8 + (t - 7) * 0.7, 6.4, 24, -123, 2, 0, 34, 0.013)),
    hud: (t) => { shade(0, 0, 1150, 0, 'rgba(8,11,12,.9)', 'rgba(8,11,12,0)');
      alpha(ease(t, 0.4, 1.2), () => { T('Can one machine drill', 100, 360, 92, { w: 700 }); T('480 circuit boards', 100, 466, 92, { w: 700 }); T('in two hours?', 100, 572, 92, { w: 700, c: COLOUR.ACO }); });
      alpha(ease(t, 2, 2.8), () => T('Comparing the factory rule with ACO, PSO and GA', 104, 650, 36, { c: SOFT }));
      caption([[0, 'Every board needs 20 holes. The drill starts at home, visits every hole once, and returns.'], [7, 'The holes never change. Only the order changes, and the order decides the travel distance.']], t); } },
  { name: 'Target', len: 17, machine: 1, pose: (t, T0) => machines.forEach((m) => m.pose(0, T0, 1)),
    camera: (t) => look(-120 + 2 + t * 0.12, 33 - t * 0.25, LOAD + 24, -120 - 6.6, 0, LOAD + 0.8, 34, 0.006),
    hud: (t) => { shade(0, 0, 1080, 0, 'rgba(8,11,12,.93)', 'rgba(8,11,12,0)'); T('How short must the route be?', 88, 170, 62, { w: 700 });
      const row = (i, a, b, v, c = INK) => alpha(ease(t, 1 + i * 1.6, 1.6 + i * 1.6), () => { const y = 290 + i * 104; T(a, 88, y, 36, { w: 500 }); T(b, 88, y + 36, 25, { c: SOFT }); T(v, 760, y + 12, 56, { a: 'right', w: 700, c }); L(88, y + 58, 760, y + 58, 'rgba(255,255,255,.18)', 1.5); });
      row(0, 'Time allowed per board', '120 min × 60 ÷ 480 boards', '15.00 s'); row(1, 'Drilling', '20 holes × 0.20 s', '− 4.00 s'); row(2, 'Handling', 'Loading and unloading', '− 5.00 s'); row(3, 'Left for travel', 'At a constant 150 mm/s', '6.00 s'); row(4, 'Longest route allowed', '6.00 s × 150 mm/s', `${LIMIT} mm`, COLOUR.ACO);
      caption([[0, 'Two hours for 480 boards gives 15 seconds for each board.'], [5, 'Drilling and handling take 9 seconds. A better route cannot change that.'], [9.6, 'That leaves 6 seconds of travel, so the route must be 900 mm or shorter.']], t); } },
  solo(0), solo(1), solo(2), solo(3),
  { name: 'Race', len: Math.max(...machines.map((m) => m.finish)) / RACE + 7, race: true, pose: (t, T0) => machines.map((m) => racePose(m, t, T0)),
    hud: (t, all) => { shade(0, 170, 0, 400, 'rgba(8,11,12,.92)', 'rgba(8,11,12,0)');
      caption([[0, 'The same board and the same machine speed. Only the drilling order is different.'], [9, 'Shown at 0.6 times real speed. Handling time is the same for all four, so it is not shown.'], [machines[0].finish / RACE + 1.5, 'ACO saves 1.66 seconds per board. Over 480 boards, that is 13.30 minutes.']], t);
      const rank = [...machines].sort((a, b) => a.finish - b.finish);
      order.forEach((i) => { const m = machines[i], s = all[i], x = i * 480 + 44, c = COLOUR[m.plan.key]; if (i) R(i * 480 - 2, 0, 4, VH, '#0a0d0e');
        T(m.plan.key, x, 96, 66, { w: 700, c }); T(i ? m.plan.detail.replace('Best of 10 runs: ', '') : 'nearest hole first', x + 4, 134, 27, { c: SOFT });
        T(`${f(s.clock)} s`, x, 208, 54, { w: 600 }); T(`${f(s.dist)} mm`, x, 250, 30); T(`${s.done}/20 holes`, x + 392, 250, 30, { a: 'right' });
        if (s.home) { R(x, 860, 392, 74, c); T(`${['1st', '2nd', '3rd', '4th'][rank.indexOf(m)]}   ${f(batch(m.plan.length))} min`, x + 196, 912, 44, { a: 'center', w: 700, c: '#0b0f10' }); } }); } },
  { name: 'Learning', plain: true, len: 24, machine: 1, pose: (t, T0) => finished(T0), camera: (t) => look(-120 + 60 * Math.sin(t * 0.04), 60, 140, -120, 0, 0, 38), hud: learning },
  { name: 'Two-hour shift', plain: true, len: 26, machine: 1, pose: (t, T0) => finished(T0), camera: (t) => look(-170 + t, 60, 140, -120, 0, 0, 38), hud: shift },
  { name: 'Handling test', plain: true, len: 19, machine: 1, pose: (t, T0) => finished(T0), camera: (t) => look(-80 - t, 60, 140, -120, 0, 0, 38), hud: handlingTest },
  { name: 'Decision', len: 14, machine: 1, pose: (t, T0) => machines.map((m) => m.pose(t * 0.8, T0, 0, 0.8))[1], camera: (t) => look(-120 + 24 - t * 1.1, 13 + t * 0.7, 42, -120 - 8, 3.4, 0, 34, 0.008),
    hud: (t) => { shade(0, 0, 1200, 0, 'rgba(8,11,12,.92)', 'rgba(8,11,12,0)'); T('Load the ACO route, seed 4', 88, 200, 74, { w: 700, c: COLOUR.ACO });
      [['114.39 min', '5.61 min before the deadline'], ['13.30 min saved', '23.88% less travel than the factory rule'], ['10 out of 10', 'ACO runs met the target (GA 4, PSO 0)'], ['5.70 s', 'maximum handling time per board to stay on time']].forEach(([a, b], i) => alpha(ease(t, 0.8 + i, 1.4 + i), () => { T(a, 88, 330 + i * 134, 62, { w: 700 }); T(b, 90, 374 + i * 134, 31, { c: SOFT }); }));
      caption([[0, 'Yes. One machine can drill 480 boards in two hours, if it uses the ACO route.'], [7, 'Before promising a delivery time, check the real acceleration of the machine.']], t); } },
];
const FILM = scenes.reduce((n, s) => ((s.from = n), n + s.len), 0);

function backdrop() { R(0, 0, VW, VH, 'rgba(9,13,14,.9)'); }

function learning(t) {
  backdrop(); T('How quickly does each method learn?', 100, 130, 60, { w: 700 }); T('Mean best distance so far, from 10 runs of each method', 102, 178, 30, { c: SOFT });
  const X0 = 200, X1 = 1480, Y0 = 850, Y1 = 240, x = (e) => X0 + (e / 3000) * (X1 - X0), y = (d) => Y0 - ((d - 700) / 1500) * (Y0 - Y1);
  for (let d = 800; d <= 2200; d += 200) { L(X0, y(d), X1, y(d), 'rgba(255,255,255,.1)', 1.5); T(String(d), X0 - 18, y(d) + 9, 25, { a: 'right', c: SOFT }); }
  for (let e = 0; e <= 3000; e += 500) T(String(e), x(e), Y0 + 40, 25, { a: 'center', c: SOFT });
  T('Routes tested', (X0 + X1) / 2, Y0 + 82, 28, { a: 'center' }); g.save(); g.translate(82, (Y0 + Y1) / 2); g.rotate(-Math.PI / 2); T('Distance (mm)', 0, 0, 28, { a: 'center' }); g.restore();
  const e = 3000 * Math.pow(Math.max(0, Math.min(1, (t - 1) / 14)), 1.8);
  L(X0, y(routes[0].length), X1, y(routes[0].length), COLOUR.Baseline, 3, [14, 10]); L(X0, y(LIMIT), X1, y(LIMIT), INK, 3, [3, 8]);
  T('Factory rule 1044.19', X1 - 10, y(routes[0].length) - 62, 25, { c: COLOUR.Baseline, a: 'right' }); L(X1 - 60, y(routes[0].length) - 54, X1 - 60, y(routes[0].length) - 6, COLOUR.Baseline, 2); T('900 mm limit', x(420), y(LIMIT) - 12, 25);
  const val = {}; for (const m of ['PSO', 'GA', 'ACO']) {
    g.strokeStyle = COLOUR[m]; g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath(); let v = curves[m][0];
    evaluations.forEach((n, i) => { if (n > e) return; v = curves[m][i]; i ? g.lineTo(x(n), y(v)) : g.moveTo(x(n), y(v)); }); g.stroke(); val[m] = v; g.beginPath(); g.arc(x(e), y(v), 9, 0, 7); g.fillStyle = COLOUR[m]; g.fill(); }
  ['PSO', 'GA', 'ACO'].forEach((m, i) => { const Y = 330 + i * 190; T(m, 1560, Y, 50, { w: 700, c: COLOUR[m] }); T(f(val[m]) + ' mm', 1560, Y + 52, 44, { w: 600 }); alpha(ease(t, 15.4, 16), () => T(`${DATA.onTime[m]} of 10 runs on time`, 1560, Y + 92, 28, { c: SOFT })); });
  caption([[0, 'Every method gets the same budget: exactly 3000 routes per run.'], [5, 'ACO starts ahead, because its ants already prefer holes that are close.'], [11, 'GA improves steadily. PSO improves slowly and depends more on luck.'], [16.5, 'All 10 ACO runs met the target. That is why ACO is the reliable choice.']], t);
}

function shift(t) {
  backdrop(); const min = Math.min(128, Math.max(0, (t - 1.5) * 8.5)), hold = t > 15.62, now = Math.min(hold ? 120 : min, 120);
  T('A two-hour shift, board by board', 100, 130, 60, { w: 700 });
  const hh = Math.floor(now / 60), mm = Math.floor(now % 60), ss = Math.floor((now * 60) % 60); T(`${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`, 1820, 140, 84, { a: 'right', w: 700, c: now >= 120 ? '#ffb454' : INK });
  [routes[0], routes[1]].forEach((r, k) => {
    const X = 100 + k * 880, made = Math.min(boards, Math.floor((now * 60) / boardTime(r.length) + 1e-9)), c = COLOUR[r.key];
    T(k ? 'ACO route' : 'Factory rule', X, 240, 46, { w: 700, c }); T(`${made}`, X + 840, 240, 62, { a: 'right', w: 700 });
    for (let i = 0; i < boards; i++) { const x = X + (i % 30) * 28, y = 272 + Math.floor(i / 30) * 32, on = i < made, miss = now >= 120 && !on; R(x, y, 24, 27, on ? (k ? '#1d8b68' : '#7d8683') : miss ? 'rgba(255,106,92,.25)' : 'rgba(255,255,255,.07)'); if (on) R(x + 5, y + 5, 3, 3, '#e8c074'), R(x + 15, y + 17, 3, 3, '#e8c074'); if (miss) { g.strokeStyle = BAD; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, 22, 25); } }
    const end = batch(r.length); if (now >= Math.min(end, 120)) T(end > 120 ? `Time is up: ${boards - made} boards are missing` : `All 480 done at ${f(end)} min`, X, 842, 42, { w: 700, c: end > 120 ? BAD : GOOD });
  });
  caption([[0, 'Each small square is one finished circuit board.'], [6, 'Saving 1.66 seconds on every board adds up during the shift.'], [15.8, 'After two hours, the factory rule has finished 451 boards. It needs 127.69 minutes.'], [21, 'The ACO route finishes all 480 boards with 5.61 minutes to spare.']], t);
}

function handlingTest(t) {
  backdrop(); const r = routes[1], h = 5 + ease(t, 5, 11), total = boardTime(r.length, h), late = total > 15, k = 96, X = 160, Y = 420;
  T('What if handling takes longer?', 100, 130, 60, { w: 700 }); T('Time for one board on the ACO route, the shortest route possible', 102, 178, 30, { c: SOFT });
  let x = X; for (const [n, v, c] of [['Travel', r.length / speed, COLOUR.ACO], ['Drilling', 4, '#d8b26a'], ['Handling', h, late ? BAD : '#8fa0a6']]) { R(x, Y, v * k - 4, 150, c); T(n, x + 20, Y + 62, 36, { w: 600, c: '#0b0f10' }); T(`${f(v)} s`, x + 20, Y + 114, 44, { w: 700, c: '#0b0f10' }); x += v * k; }
  L(X + 15 * k, Y - 70, X + 15 * k, Y + 200, INK, 5); T('15.00 s limit', X + 15 * k, Y - 88, 34, { a: 'center', w: 600 });
  T(`${f(total)} s per board`, X, 700, 50, { w: 600 }); T(`${f(batch(r.length, h))} min`, X, 806, 96, { w: 700, c: late ? BAD : GOOD }); T(late ? `${f(batch(r.length, h) - 120)} min late` : `${f(120 - batch(r.length, h))} min early`, X + 480, 800, 50, { w: 700, c: late ? BAD : GOOD });
  caption([[0, 'With 5.00 seconds of handling, the order finishes in 114.39 minutes.'], [5, 'Now handling slowly increases to 6.00 seconds per board.'], [11, 'The order now needs 122.39 minutes, which is 2.39 minutes late.'], [15, 'No drilling order can fix this. The factory must keep handling at 5.70 seconds or less.']], t);
}

// ---------- draw one moment of the film ----------
let free = false; const orbit = new OrbitControls(camera, ui); orbit.enabled = false; orbit.minDistance = 7; orbit.maxDistance = 420; orbit.maxPolarAngle = 1.62; orbit.enableDamping = true;
export function draw(time, n = 1) {             // n = number of renders averaged into one picture
  time = Math.max(0, Math.min(FILM - 0.001, time)); const s = scenes.findLast((q) => q.from <= time), t = time - s.from, w = glCanvas.width, h = glCanvas.height, late = (i, N) => (N > 1 && !free ? ((i + 0.5) / N - 0.5) * SHUTTER : 0);
  if (s.race && !free) {                        // four cameras, one for each machine
    const vw = Math.floor(w / 4), dpr = renderer.getPixelRatio(); small.setSize(vw, h); eye.aspect = vw / h; eye.fov = 43;
    machines.forEach((m, k) => small.draw((i, N) => { const T = t + late(i, N), X = m.root.position.x, p = racePark(m, T) * LOAD; racePose(m, T, time + late(i, N)); lightOn(m, 80, i, N); eye.position.set(X + 1.5, 54, 45 + p); eye.lookAt(X, -1, -1.4 + p); return { camera: eye, focus: new THREE.Vector3(X, 0, p), lens: 0.002 }; }, n, time, [(k * vw) / dpr, 0, vw / dpr, h / dpr], 0));
  } else {
    if (free) orbit.update(); picture.setSize(w, h);
    picture.draw((i, N) => {
      const d = late(i, N), T = t + d; s.pose(T, time + d); if (free) { eye.copy(camera); const dist = camera.position.distanceTo(orbit.target); lightOn(machines[s.machine ?? 1], dist, i, N); return { camera: eye, focus: orbit.target.clone(), lens: dist < 40 ? 0.01 : 0.003 }; }
      const c = s.camera(T), P = new THREE.Vector3(...c.p), A = new THREE.Vector3(...c.t), dist = P.distanceTo(A), k = dist * 0.0021; P.x += sway(time + d, 1) * k; P.y += sway(time + d, 5) * k; A.x += sway(time + d, 9) * k * 0.8; A.y += sway(time + d, 14) * k * 0.8;
      eye.aspect = 16 / 9; eye.fov = c.fov; eye.position.copy(P); eye.up.set(sway(time + d, 21) * 0.002, 1, 0); eye.lookAt(A); lightOn(machines[s.machine], dist, i, N); if (!i) { camera.position.copy(P); camera.fov = c.fov; camera.aspect = 16 / 9; camera.lookAt(A); camera.updateProjectionMatrix(); orbit.target.copy(A); } return { camera: eye, focus: A, lens: s.plain ? 0.002 : c.lens };
    }, n, time);
  }
  const state = s.pose(t, time); g.setTransform(ui.width / VW, 0, 0, ui.height / VH, 0, 0); g.clearRect(0, 0, VW, VH);
  if (!free) { s.hud(t, state); const cut = Math.max(1 - t / 0.35, 1 - (s.len - t) / 0.3, 0); if (cut > 0) R(0, 0, VW, VH, `rgba(8,11,12,${Math.min(1, cut)})`); }
  return s;
}

// ---------- player ----------
let time = 0, playing = false, last = 0, quality = 1, slow = 0, recorder = null, sound = null, better = 0;
const $ = (id) => document.getElementById(id), bar = $('bar'), track = $('track');
function resize() {
  const w = Math.min(innerWidth, (innerHeight * 16) / 9), h = (w * 9) / 16; stage.style.width = w + 'px'; stage.style.height = h + 'px';
  const pw = recorder ? VW : Math.min(VW * 1.34, w * Math.min(devicePixelRatio, 2) * quality); renderer.setPixelRatio(pw / w); renderer.setSize(w, h, false);
  const u = recorder ? VW / w : Math.max(devicePixelRatio, 1); ui.width = Math.round(w * u); ui.height = Math.round(h * u); refresh();
}
const go = (t) => { time = t; free = false; orbit.enabled = false; $('start').hidden = true; refresh(); };
scenes.forEach((s, i) => { const b = document.createElement('button'); b.setAttribute('aria-label', `Go to ${s.name}`); b.dataset.name = s.name; b.style.flexGrow = s.len; b.append(document.createElement('i')); b.onclick = () => go(s.from + 0.4); track.append(b); });
const clockText = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, press = (id, on, name) => { const b = $(id); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', name); b.title = name; };
function refresh() {
  const s = draw(time); document.body.classList.toggle('playing', playing); press('play', playing, playing ? 'Pause (Space)' : 'Play (Space)'); press('camera', free, free ? 'Return to film camera (C)' : 'Move the camera yourself (C)'); $('hint').hidden = !free;
  [...track.children].forEach((b, i) => { b.setAttribute('aria-current', scenes[i] === s); b.style.setProperty('--p', Math.max(0, Math.min(1, (time - scenes[i].from) / scenes[i].len))); }); $('clock').textContent = `${clockText(time)} / ${clockText(FILM)}`; $('chapter').textContent = s.name; better = 14;
}
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (playing) { time += dt; if (time >= FILM) { time = FILM - 0.01; playing = false; refresh(); if (recorder) recorder.stop(); } }
  if (playing || free) refresh(); else if (better > 0 && --better === 0) draw(time, 24);      // when paused, redraw once in high quality
  if (playing && !recorder) { slow = dt > 0.036 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 40 && quality > 0.5) { quality -= 0.125; slow = 0; resize(); } }   // use fewer pixels on slow computers
  if (recorder?.paint) recorder.paint();
  if (sound) sound.update();
  requestAnimationFrame(frame);
}
const toggle = () => { if (!$('start').hidden || time >= FILM - 0.1) time = playing ? time : 0; playing = !playing; if (playing) { free = false; orbit.enabled = false; } $('start').hidden = true; refresh(); wake(); };
const jump = (d) => { const i = scenes.indexOf(scenes.findLast((q) => q.from <= time)); go(scenes[Math.max(0, Math.min(scenes.length - 1, i + d))].from + 0.4); };
const moveCamera = () => { free = !free; orbit.enabled = free; if (free) { playing = false; $('start').hidden = true; } refresh(); };

function makeSound() {                          // motor hum that gets louder while drilling
  const a = new AudioContext(), out = a.createGain(), rec = a.createMediaStreamDestination(); out.gain.value = 0; out.connect(a.destination); out.connect(rec);
  const hum = [98, 196.5, 612].map((hz, i) => { const o = a.createOscillator(), v = a.createGain(); o.type = i < 2 ? 'triangle' : 'sine'; o.frequency.value = hz; v.gain.value = [0.16, 0.08, 0.025][i]; o.connect(v).connect(out); o.start(); return o; });
  const b = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = a.createBufferSource(), bp = a.createBiquadFilter(), v = a.createGain(); n.buffer = b; n.loop = true; bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.9; v.gain.value = 0.015; n.connect(bp).connect(v).connect(out); n.start();
  return { on: true, stream: rec.stream, update() { const s = scenes.findLast((q) => q.from <= time), i = scenes.indexOf(s), act = i >= 2 && i <= 5, cut = act ? machines[i - 2].at((time - s.from - LEAD) * SLOW).cutting : 0, w = a.currentTime; out.gain.setTargetAtTime(this.on && playing && (act || s.race || i < 2) ? 0.3 : 0, w, 0.12); v.gain.setTargetAtTime(0.015 + cut * 0.3, w, 0.02); hum[2].frequency.setTargetAtTime(612 - cut * 130, w, 0.03); } };
}
function record() {                             // saves the film as a video file, with the text included
  if (recorder) return recorder.stop();
  const c = document.createElement('canvas'); c.width = VW; c.height = VH; const x = c.getContext('2d'), stream = c.captureStream(30); sound ||= makeSound(); sound.stream.getAudioTracks().forEach((q) => stream.addTrack(q));
  const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find((q) => MediaRecorder.isTypeSupported(q)), parts = [];
  recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 10e6 }); recorder.paint = () => { x.drawImage(glCanvas, 0, 0, VW, VH); x.drawImage(ui, 0, 0, VW, VH); };
  recorder.ondataavailable = (e) => parts.push(e.data);
  recorder.onstop = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(parts, { type })); a.download = 'pcb_drilling_simulation.' + (type.includes('mp4') ? 'mp4' : 'webm'); a.click(); recorder = null; playing = false; press('record', false, 'Save as video'); resize(); };
  time = 0; free = false; orbit.enabled = false; $('start').hidden = true; press('record', true, 'Stop and save video'); resize(); recorder.paint(); recorder.start(1000); playing = true; refresh();
}
const toggleSound = () => { if (!sound) sound = makeSound(); else sound.on = !sound.on; press('sound', sound.on, sound.on ? 'Mute (M)' : 'Turn on machine sound (M)'); };
const full = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
$('play').onclick = $('go').onclick = toggle; $('prev').onclick = () => jump(-1); $('next').onclick = () => jump(1); $('camera').onclick = moveCamera; $('record').onclick = record; $('sound').onclick = toggleSound; $('full').onclick = full;
addEventListener('keydown', (e) => { if (e.target.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return; const k = { ' ': toggle, ArrowRight: () => jump(1), ArrowLeft: () => jump(-1), c: moveCamera, f: full, m: toggleSound }[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (k) { e.preventDefault(); k(); } });
let idle; const wake = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => playing && !bar.contains(document.activeElement) && document.body.classList.add('idle'), 2500); };
addEventListener('pointermove', wake); addEventListener('keydown', wake); addEventListener('resize', resize);
window.film = { draw, scenes, length: FILM, seek: (t, n = 1) => { playing = false; $('start').hidden = true; time = t; refresh(); if (n > 1) { draw(t, n); better = 0; } return scenes.findLast((q) => q.from <= t).name; }, machines, renderer, stage: stageInfo, scene, lights: { key, second, work } };
Promise.resolve(document.fonts?.ready).then(() => { resize(); $('loading').hidden = true;
  const still = location.hash.match(/^#t=([\d.]+)$/);       // simulation.html#t=43 opens one moment as a clean still picture
  if (still) { document.body.classList.add('idle'); $('start').hidden = true; time = +still[1]; resize(); draw(time, 48); return; } else { time = 3; refresh(); $('start').hidden = false; $('go').focus(); } requestAnimationFrame((n) => { last = n; frame(n); }); });
