// The scrolling website: the same 3D machine and picture quality as the film, but the scroll position is the clock.
// To rebuild website.html after a change: npm install three esbuild,
// npx esbuild site.js --bundle --minify --format=esm --outfile=out.js, put out.js in place of /*SCRIPT*/ in site.html,
// and put the still_*.webp and steel.webp pictures in place of their names as data:image/webp;base64 text.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createKit, Machine, wx, LOAD } from './machine.js';
import { buildHall } from './hall.js';
import { Picture } from './render.js';
import { createMaterials } from './surfaces.js';
import { boardTextures } from './board.js';
import { createSound } from './sound.js';
import DATA from './data.json';

// ---------- numbers (same formulas as the Python program) ----------
const { speed, drill, handling, boards, deadline, routes, curves, evaluations, points } = DATA;
const boardTime = (mm, h = handling) => mm / speed + 20 * drill + h, batch = (mm, h = handling) => (boardTime(mm, h) * boards) / 60;
const LIMIT = ((deadline * 60) / boards - 20 * drill - handling) * speed, VARS = ['--base', '--aco', '--pso', '--ga'];
const f = (v, d = 2) => v.toFixed(d), verdict = (min) => (min > deadline ? `${f(min - deadline)} min late` : `${f(deadline - min)} min early`);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (t, a = 0, b = 1) => { const p = clamp((t - a) / (b - a)); return p * p * (3 - 2 * p); }, mix = (a, b, k) => a + (b - a) * k;
const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)], calm = matchMedia('(prefers-reduced-motion: reduce)');
const progress = (el) => { const b = el.getBoundingClientRect(); return clamp(-b.top / Math.max(1, b.height - innerHeight)); };

// ---------- sound: starts with the first click, because browsers do not allow it earlier ----------
let sound = null, scrolled = 0; const say = (...x) => sound?.play(...x), wake = () => { try { sound ||= createSound(); sound.resume(); } catch { /* no sound on this device */ } };
for (const n of ['pointerdown', 'keydown']) addEventListener(n, wake, { capture: true });
$('#sound').onclick = (e) => { if (!sound) return; sound.muted = !sound.muted; const b = e.currentTarget; b.setAttribute('aria-pressed', sound.muted); b.title = sound.muted ? 'Turn the sound on' : 'Mute the sound'; b.setAttribute('aria-label', 'Mute the sound'); };
document.addEventListener('visibilitychange', () => { if (sound) document.hidden ? sound.context.suspend() : sound.resume(); });

// ---------- route maps ----------
function routeMap(host, k, dark) {              // draws one route on a small plan of the board; returns a function that shows part of it
  const y = (b) => 178 - b, stops = [0, ...routes[k].route, 0].map((i) => points[i]), c = `var(${VARS[k]})`, back = dark ? '#0b1011' : '#e2e6e3', ink = dark ? '#c3cbc8' : '#4d595b';
  host.insertAdjacentHTML('beforeend', `<svg viewBox="-6 -4 172 188" role="img" aria-label="Map of the ${routes[k].key} route"><polyline fill="none" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"/>${points.map(([a, b], i) => (i ? `<circle cx="${a}" cy="${y(b)}" r="3" fill="${back}" stroke="${ink}" stroke-width="1.2"/>` : `<rect x="-4" y="${y(4)}" width="8" height="8" fill="#e6bf6c"/>`)).join('')}</svg>`);
  const line = $('polyline', host), dots = $$('circle', host);
  return (leg, x, yy, done) => { line.setAttribute('points', [...stops.slice(0, leg + 1), [x, yy]].map(([a, b]) => `${a.toFixed(1)},${y(b).toFixed(1)}`).join(' ')); const cut = new Set(routes[k].route.slice(0, done)); dots.forEach((d, i) => { const on = cut.has(i + 1); d.setAttribute('fill', on ? c : back); d.setAttribute('stroke', on ? c : ink); }); };
}
$$('[data-map]').forEach((el) => { const k = +el.dataset.map; el.style.setProperty('--c', `var(${VARS[k]})`); routeMap(el, k, false)(20, 0, 0, 20); });

// ---------- drilling sections: numbers beside the machine ----------
const drills = $$('[data-scene="drill"]').map((el) => {
  const k = +el.dataset.route, r = routes[k], pin = $('.pin', el), late = batch(r.length) > deadline; el.style.setProperty('--c', `var(${VARS[k]})`);
  $('.panel', el).insertAdjacentHTML('beforeend', '<div aria-hidden="true"><div class="big"><span></span> <span class="unit">mm travelled</span></div><div class="limit"><i></i><span></span></div><div class="pair"><div><span class="num"></span><small>seconds of travel and drilling</small></div><div><span class="num"></span><small>of 20 holes</small></div></div></div>');
  pin.insertAdjacentHTML('beforeend', `<div class="map" aria-hidden="true"></div><div class="verdict" aria-hidden="true"><div class="num">${f(batch(r.length))} min</div>for 480 boards<b style="color:var(${late ? '--bad' : '--good'})">${verdict(batch(r.length))}</b></div><ol class="order" aria-label="Drilling order">${['H', ...r.route, 'H'].map((n) => `<li>${n}</li>`).join('')}</ol>`);
  const map = routeMap($('.map', el), k, true), lines = $$('.lines p', el), big = $('.big span', el), bar = $('.limit', el), fill = $('.limit i', el), [time, holes] = $$('.pair .num', el), box = $('.verdict', el), chips = $$('.order li', el);
  return (s, k2) => {
    const n = s.home ? 3 : k2 < 0.36 ? 0 : k2 < 0.7 ? 1 : 2; lines.forEach((p, i) => p.classList.toggle('on', i === n)); big.textContent = f(s.dist); fill.style.transform = `scaleX(${s.dist / 1100})`; bar.classList.toggle('over', s.dist > LIMIT); time.textContent = f(s.clock); holes.textContent = s.done;
    box.classList.toggle('on', s.home); map(s.leg, s.x, s.y, s.done); chips.forEach((c, i) => { const on = i === 0 || (i <= 20 ? s.done >= i : s.home); c.className = on ? 'done' : s.leg + 1 === i ? 'now' : ''; });
  };
});

// ---------- race labels ----------
const cells = routes.map((r, i) => { const d = document.createElement('div'); d.style.setProperty('--c', `var(${VARS[i]})`); d.innerHTML = `<h3>${i ? r.key : 'Baseline'}</h3><div class="num"></div><p></p><b>${f(batch(r.length))} min<small>${verdict(batch(r.length))}</small></b>`; $('.cells').append(d); return d; });
const showRace = (all) => cells.forEach((d, i) => { const s = all[i]; $('.num', d).textContent = `${f(s.clock)} s`; $('p', d).textContent = small ? `${f(s.dist)} mm` : `${f(s.dist)} mm, ${s.done} of 20 holes`; d.classList.toggle('home', s.home); });

// ---------- learning chart ----------
const small = innerWidth < 700, XW = small ? 450 : 1010, XL = small ? 70 : 60, XR = XL + XW, TOT = XR + (small ? 80 : 130), chart = $('#chart'), CX = (e) => XL + (e / 3000) * XW, CY = (d) => 420 - ((d - 700) / 1500) * 400;
{ const curve = (m, v) => `<polyline points="${evaluations.map((n, i) => `${CX(n).toFixed(1)},${CY(curves[m][i]).toFixed(1)}`).join(' ')}" fill="none" stroke="var(${v})" stroke-width="4" stroke-linejoin="round"/>`, end = (m, v) => `<text x="${XR + 12}" y="${CY(curves[m].at(-1)) + 7}" style="fill:var(${v});font-weight:700;font-size:24px;font-family:var(--display)">${m}</text>`;
  chart.setAttribute('viewBox', `0 -20 ${TOT} ${small ? 520 : 490}`); chart.innerHTML = `<clipPath id="wipe"><rect x="0" y="-10" width="0" height="500"/></clipPath>${[800, 1200, 1600, 2000].map((d) => `<path d="M${XL} ${CY(d)}H${XR}" stroke="#2a3638"/><text x="${XL - 10}" y="${CY(d) + 6}" text-anchor="end">${d}</text>`).join('')}${[0, 1000, 2000, 3000].map((e) => `<text x="${CX(e)}" y="448" text-anchor="middle">${e}</text>`).join('')}<text x="${XL + XW / 2}" y="${small ? 484 : 470}" text-anchor="middle">Routes tested</text><text x="${XL}" y="4">Distance (mm)</text><path d="M${XL} ${CY(LIMIT)}H${XR}" stroke="#f3f4ef" stroke-width="2" stroke-dasharray="3 7"/><text x="${small ? XL + 60 : XR - 4}" y="${CY(LIMIT) + (small ? -8 : 24)}" text-anchor="${small ? 'start' : 'end'}" style="fill:#f3f4ef">900 mm limit</text><g clip-path="url(#wipe)">${curve('PSO', '--pso')}${curve('GA', '--ga')}${curve('ACO', '--aco')}</g>${end('PSO', '--pso')}${end('GA', '--ga')}${end('ACO', '--aco')}`; }
const wipe = $('#wipe rect');

// ---------- two-hour shift ----------
const benches = $$('.bench').map((el, k) => ({ el, r: routes[k], canvas: $('canvas', el), n: $('.num', el), p: $('p', el), last: '' }));
function shift(p) {
  const min = Math.min(deadline, clamp(p / 0.86) * deadline), s = Math.round(min * 60), over = min >= deadline; $('#clock').textContent = `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  for (const b of benches) {
    const made = Math.min(boards, Math.floor((min * 60) / boardTime(b.r.length) + 1e-9)), w = b.canvas.clientWidth, h = b.canvas.clientHeight, d = Math.min(devicePixelRatio, 2), id = [made, over, w, h].join(); if (id === b.last || !w || !h) continue; b.last = id;
    if (made > b.made) { say('tick', 700 + made); if (made === boards) say('good'); } if (over && !b.over && made < boards) say('late'); b.made = made; b.over = over;
    b.n.textContent = made; const end = batch(b.r.length), done = made === boards; b.p.textContent = done ? `All 480 done after ${f(end)} minutes` : over ? `Time is up. ${boards - made} boards are missing.` : ''; b.p.style.color = done ? 'var(--good)' : 'var(--bad)';
    b.canvas.width = w * d; b.canvas.height = h * d; const g = b.canvas.getContext('2d'); g.scale(d, d); const cols = [16, 20, 24, 30, 32, 40].reduce((a, c) => (Math.abs(w / c / (h / (480 / c)) - 0.9) < Math.abs(w / a / (h / (480 / a)) - 0.9) ? c : a)), cw = w / cols, ch = h / (480 / cols), q = Math.min(4, cw * 0.18);
    for (let i = 0; i < boards; i++) { const x = (i % cols) * cw, y = Math.floor(i / cols) * ch, on = i < made; g.fillStyle = on ? (b.r.key === 'ACO' ? '#2fb488' : '#a9b5ae') : 'rgba(255,255,255,.08)'; g.fillRect(x, y, cw - q, ch - q); if (on) { g.fillStyle = '#e6bf6c'; g.fillRect(x + q, y + q, q * 0.8, q * 0.8); g.fillRect(x + cw - q * 3, y + ch - q * 3, q * 0.8, q * 0.8); } else if (over) { g.strokeStyle = '#ff7a6b'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, cw - q - 2, ch - q - 2); } }
  }
}

// ---------- handling slider ----------
const hand = $('#hand'), parts = $$('.stack div');
function setHandling() { const h = +hand.value, L = routes[1].length, min = batch(L, h); if (h !== setHandling.h) { scrolled = performance.now(); say('tick', 1500 - h * 150); if (min > deadline && batch(L, setHandling.h) <= deadline) say('late'); setHandling.h = h; } [L / speed, 20 * drill, h].forEach((v, i) => { parts[i].style.width = `${(v / 17) * 100}%`; $('b', parts[i]).textContent = `${f(v)} s`; }); $('#hand-value').textContent = f(h); $('#total').textContent = `${f(min)} min`; $('#late').textContent = verdict(min); $('.control').style.color = min > deadline ? 'var(--bad)' : 'var(--good)'; $('.control label').style.color = 'var(--ink)'; }
hand.oninput = setHandling; setHandling();

// ---------- answer and menu ----------
const orderText = ['H', ...routes[1].route, 'H'].join(' → '); $('#route').textContent = orderText;
$('#copy').onclick = async (e) => { try { await navigator.clipboard.writeText(orderText); e.target.textContent = 'Copied'; } catch { getSelection().selectAllChildren($('#route')); e.target.textContent = 'Selected. Press Ctrl+C'; } setTimeout(() => (e.target.textContent = 'Copy the drilling order'), 2200); };
const head = $('header'), menu = $('#menu'), openMenu = (on) => { head.classList.toggle('open', on); menu.setAttribute('aria-expanded', on); }; menu.onclick = () => openMenu(!head.classList.contains('open')); addEventListener('keydown', (e) => { if (e.key === 'Escape' && head.classList.contains('open')) { openMenu(false); menu.focus(); } });
const links = $$('nav a').map((a) => { a.addEventListener('click', () => openMenu(false)); return [a, $(a.getAttribute('href'))]; });

// ---------- auto play: scrolls the whole page by itself, slowly where there is something to watch or read ----------
const matric = $('.matric'); matric.onclick = () => matric.setAttribute('aria-pressed', matric.getAttribute('aria-pressed') !== 'true');       // the video must not show the matric number
const topOf = (id) => $('#' + id).getBoundingClientRect().top + scrollY, endOf = (id) => topOf(id) + Math.max(0, $('#' + id).offsetHeight - innerHeight), bottom = () => document.documentElement.scrollHeight - innerHeight;
// a resting place close to y where no line of text is half hidden behind the menu
function clear(y, id) { const lines = $$('h2, h3, p, td, th, dt, dd, button, text', $('#' + id)).map((e) => { const b = e.getBoundingClientRect(); return [b.top + scrollY, b.bottom + scrollY]; }).filter(([a, b]) => b > a); for (let k = 0; k < 220; k += 2) if (!lines.some(([a, b]) => a - (y - k) < 60 && b - (y - k) > 2)) return y - k; return y; }
const move = (to, s, soft = true) => ({ to, s, soft }), wait = (s) => ({ s }), slide = (a, b, s) => ({ s, hand: [a, b] }), into = (id) => move(() => topOf(id), 1.8), through = (id, s) => move(() => endOf(id), s, false);
const TOUR = [wait(1.2), through('question', 11), wait(0.8), into('budget'), wait(4), into('factory'), through('factory', 24), wait(0.3), into('methods'), wait(1.5), move(() => Math.max(topOf('methods'), clear(endOf('methods'), 'methods')), 5, false), wait(1), into('aco'), through('aco', 22), wait(0.3), into('proof'), wait(2), move(() => Math.max(topOf('proof'), clear(endOf('proof'), 'proof')), 3, false), wait(1.5),
  into('race'), through('race', 16), wait(0.3), into('shift'), through('shift', 12), wait(0.3), into('handling'), wait(1), slide(5, 6, 3), wait(1), slide(6, 5, 1.2), into('answer'), wait(3.5), move(() => clear(bottom(), 'answer'), 2), wait(2)];
const TOTAL = TOUR.reduce((n, q) => n + q.s, 0), players = $$('.auto-play'), tour = { on: false, i: 0, t: 0, from: 0, last: 0 };
function setTour(on) {
  if (on && !tour.on) { if (scrollY > clear(bottom(), 'answer') - 5) scrollTo({ top: 0, behavior: 'instant' });
    const y = scrollY; let at = 0; tour.i = TOUR.findIndex((q) => { if (!q.to) return y < 5; const from = at; at = q.to(); if (y >= at - 2) return false; tour.from = from; return true; }); if (tour.i < 0) tour.i = TOUR.length - 1;         // continue from where the reader is
    const q = TOUR[tour.i]; tour.t = 0; if (q.to) { const p = clamp((y - tour.from) / Math.max(1, q.to() - tour.from)); if (q.soft) tour.from = y; else tour.t = p * q.s; } else tour.from = y; tour.last = performance.now(); openMenu(false); requestAnimationFrame(tourFrame); }
  tour.on = on; document.body.classList.toggle('auto', on); players.forEach((b) => ($('span', b).textContent = on ? 'Pause' : 'Auto play'));
}
function tourFrame(now) {
  if (!tour.on) return; tour.t += Math.min(0.1, Math.max(0, now - tour.last) / 1000); tour.last = now; let q = TOUR[tour.i];
  const p = clamp(tour.t / q.s), k = q.soft === false ? p : ease(p); if (q.to) scrollTo({ top: mix(tour.from, q.to(), k), behavior: 'instant' }); if (q.hand) { hand.value = mix(...q.hand, p); setHandling(); }
  head.style.setProperty('--played', (TOUR.slice(0, tour.i).reduce((n, x) => n + x.s, 0) + Math.min(tour.t, q.s)) / TOTAL);
  if (tour.t >= q.s) { tour.t = 0; tour.i++; tour.from = scrollY; if (TOUR[tour.i]?.to && TOUR[tour.i].soft) say('whoosh'); if (tour.i >= TOUR.length) return setTour(false); } requestAnimationFrame(tourFrame);
}
players.forEach((b) => { b.onclick = () => setTour(!tour.on); b.title = `Scrolls by itself, about ${Math.round(TOTAL / 60)} minutes`; });
const stopTour = (e) => { if (tour.on && !e.target.closest?.('.auto-play, #sound')) setTour(false); }; for (const n of ['wheel', 'touchstart', 'pointerdown']) addEventListener(n, stopTour, { passive: true });        // any movement by the reader pauses it
addEventListener('keydown', (e) => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Escape', 'Tab'].includes(e.key) || (e.key === ' ' && !e.target.closest?.('button'))) setTour(false); });

// ---------- 3D ----------
const look = (p, t, fov = 32, lens = 0.004, side = 0) => ({ p, t, fov, lens, side });
const blend = (a, b, k) => (k <= 0 ? a : k >= 1 ? b : { p: a.p.map((v, i) => mix(v, b.p[i], k)), t: a.t.map((v, i) => mix(v, b.t[i], k)), fov: mix(a.fov, b.fov, k), lens: mix(a.lens, b.lens, k), side: mix(a.side, b.side, k) });
const START = 0.06, END = 0.86, drillClock = (m, p) => clamp((p - START) / (END - START)) * m.finish;
const smoothX = (m, c) => { let x = 0; for (let i = -6; i <= 6; i++) x += m.at(c + i * 0.09).x; return wx(x / 13); }, smoothZ = (m, c) => { let y = 0; for (let i = -10; i <= 10; i++) y += m.at(c + i * 0.12).y; return (y / 21 - 90) / 10; };

function drillShot(m, p, k) {                   // k = 0 factory rule, 1 ACO; the camera glides between four views
  const c = drillClock(m, p), q = c / m.finish, X = m.root.position.x, x = X + smoothX(m, c), z = smoothZ(m, c) * 0.7, s = k ? -1 : 1, park = ease(p, END + 0.02, 0.97);
  const wide = look([X + s * 70, 46, 128], [X, 2, 0], 34, 0.003, 0.14), near = look([x + s * 6.4, 4.4, 14.5], [x, 1.3, 0], 34, 0.016, 0.17), mid = look([x - s * 12, 13, 23], [x, 0.6, 0], 34, 0.01, 0.15);
  const over = look([X + s * mix(5, -5, q), 43 + park * 19, 33 + z * (1 - park) + park * 27], [X, 0, 1.4 + z * (1 - park) + park * (LOAD - 1.4)], 35, 0.003, 0.13 - park * 0.055);
  return blend(blend(blend(wide, near, ease(p, 0, 0.1)), mid, ease(q, 0.26, 0.36)), over, ease(q, 0.46, 0.62));
}
const SCENES = {
  opening: { live: true, machine: 1, pose: (S, p, t) => S.machines.map((m, i) => m.pose((t * 0.55 + i * 2.7) % (m.finish + 1), t, 0, 0.55)),
    shot: (S, p, t) => { const X = -120, x = X + smoothX(S.machines[1], (t * 0.55 + 2.7) % (S.machines[1].finish + 1)) * 0.8, a = look([-520 + p * 90, 62, 262], [-318, 0, -40], 42, 0.002, 0), b = look([X - 62, 44, 128], [X, 2, 0], 36, 0.003, -0.04), c = look([x - 7, 6.6, 23], [x, 1.8, 0], 34, 0.012, -0.17); return blend(blend(a, b, ease(p, 0.05, 0.5)), c, ease(p, 0.36, 0.82)); } },
  drill: { pose: (S, p, t, k) => { const m = S.machines[k]; return m.pose(drillClock(m, p), t, ease(p, END + 0.02, 0.97), 0.6); }, shot: (S, p, t, k) => drillShot(S.machines[k], p, k) },
  race: { pose: (S, p, t) => S.machines.map((m) => m.pose(clamp((p - 0.05) / 0.83) * S.machines[0].finish, t, 0, 0.6)) },
  answer: { live: true, machine: 1, pose: (S, p, t) => S.machines.map((m) => m.pose((t * 0.7) % (m.finish + 1.5), t, 0, 0.7))[1], shot: () => look([-88, 26, 74], [-120, 5, -2], 34, 0.004, 0.17) },
};

// ---------- welcome screen: the ACO route is drawn at the real speed of the machine while the 3D view is prepared, and scrolling starts after that ----------
// These animations are handed to the browser once and then run beside this program, so they do not stop when it is busy.
const welcome = $('#welcome'), body = document.body, bar = $('.bar i', welcome); let skip = 0;
if (!location.hash) { history.scrollRestoration = 'manual'; scrollTo({ top: 0, behavior: 'instant' }); }        // after a refresh, begin at the top again
{ const plan = $('.sheet', welcome), u = (v) => `calc(${v.toFixed(2)} * var(--u))`, X = (p) => p[0] + 6, Y = (p) => 182 - p[1], stops = [0, ...routes[1].route, 0].map((i) => points[i]), all = routes[1].length, duration = (all / speed) * 1000;
  const add = (name, css) => { const e = document.createElement('i'); e.className = name; Object.assign(e.style, css); plan.append(e); return e; }, at = (p) => ({ left: u(X(p)), top: u(Y(p)) }), move = (e, frames, iterations = 1) => { if (!calm.matches) e.animate(frames, { duration, iterations, fill: 'both' }); }, path = [{ offset: 0, transform: `translate(${u(X(stops[0]))}, ${u(Y(stops[0]))})` }], reached = []; let mm = 0;
  // one band of light crosses the whole route: every bar holds its own copy, turned back to the screen, and shows only the piece that falls on it
  const shine = (e, p, angle) => { if (calm.matches) return; const s = document.createElement('i'), to = (x) => ({ transform: `rotate(${-angle}rad) translate(${u(x - X(p))}, ${u(-60 - Y(p))}) skewX(-20deg)` }); s.className = 'sheen'; e.append(s); s.animate([to(-50), { ...to(330), offset: 0.62 }, to(330)], { duration: 3400, iterations: Infinity }); };
  stops.slice(1).forEach((b, i) => {
    const a = stops[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), angle = Math.atan2(Y(b) - Y(a), X(b) - X(a)), turn = `rotate(${angle}rad)`, from = mm / all, to = Math.min(1, (mm += d) / all), sin = Math.sin(angle), cos = Math.cos(angle);
    const leg = add('leg', { ...at(a), width: u(d), transform: turn }); leg.style.setProperty('--h', `${50 + 42 * (0.5 * sin - 0.85 * cos)}%`); shine(leg, a, angle);
    move(leg, [{ offset: 0, transform: `${turn} scaleX(0)` }, { offset: from, transform: `${turn} scaleX(0)` }, { offset: to, transform: `${turn} scaleX(1)` }, { offset: 1, transform: `${turn} scaleX(1)` }]);
    path.push({ offset: to, transform: `translate(${u(X(b))}, ${u(Y(b))})` }); if (i < 20) reached.push([b, to]);
  });
  points.forEach((p, i) => add(i ? 'hole' : 'hole home', at(p))); for (const [p, k] of reached) { const e = add('done', at(p)), dx = X(p) - 70, dy = Y(p) - 105, beam = document.createElement('i'); beam.className = 'beam'; Object.assign(beam.style, { width: u(22 + 0.5 * Math.hypot(dx, dy)), transform: `rotate(${Math.atan2(dy, dx)}rad)` }); e.append(beam); move(e, [{ offset: 0, opacity: 0 }, { offset: k, opacity: 0 }, { offset: Math.min(1, k + 0.012), opacity: 1 }, { offset: 1, opacity: 1 }]); }
  if (!calm.matches) move(add('tip', {}), path, Infinity); }        // when the route is complete, the point simply goes round again
let aim = 0; const report = (p, next = p) => {               // the bar keeps creeping towards the next step, so it never stands still
  $('.now b', welcome).textContent = `${Math.round(p * 100)}%`; if (calm.matches) { bar.style.transform = `scaleX(${p})`; return; } if (next === aim) return; aim = next;
  const from = new DOMMatrix(getComputedStyle(bar).transform).a; bar.animate([{ transform: `scaleX(${from})`, easing: 'ease-out' }, { transform: `scaleX(${Math.max(from, p)})`, offset: 0.04, easing: 'cubic-bezier(.2, .6, .4, 1)' }, { transform: `scaleX(${Math.max(from, next)})` }], { duration: 2400, fill: 'forwards' });
};
function canStart(text) { clearTimeout(skip); if (text) $('.by-hand', welcome).textContent = text; body.classList.add('can-start'); $(text ? '.by-hand' : '.by-itself', welcome).focus({ preventScroll: true, focusVisible: false }); }
function enter(auto) {
  if (!calm.matches) { const plan = $('.plan', welcome), b = welcome.querySelectorAll('.done')[9].getBoundingClientRect(); plan.style.transformOrigin = `${b.x + b.width / 2}px ${b.y + b.height / 2}px`; plan.animate({ transform: ['scale(1)', 'scale(34)'] }, { duration: 1050, easing: 'cubic-bezier(.6, 0, .75, .35)', fill: 'forwards' }); }      // fly through one of the holes into the factory
  body.classList.remove('locked'); if (!calm.matches) for (const e of [$('header'), $('main')]) e.animate({ opacity: [0, 0, 1], offset: [0, 0.55, 1] }, 1300); if (S) S.resize(); benches.forEach((b) => (b.last = '')); dirty = true; page(); $('header .auto-play').focus({ preventScroll: true }); if (auto) setTour(true); setTimeout(() => welcome.remove(), 1100); }
$('.by-itself', welcome).onclick = () => enter(true); $('.by-hand', welcome).onclick = () => enter(false);

const breathe = () => new Promise((done) => { requestAnimationFrame(() => setTimeout(done)); setTimeout(done, 80); });        // lets the page show the next message between two heavy steps (a hidden tab draws no frames, so it also goes on after 80 ms)
async function studio() {
  report(0, 0.18); await breathe();
  const canvas = $('#gl'), renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance', preserveDrawingBuffer: true }); renderer.debug.checkShaderErrors = false; renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), eye = new THREE.PerspectiveCamera(30, 16 / 9, 1, 2600), user = eye.clone(), M = createMaterials(); report(0.2, 0.24); await breathe();
  const print = boardTextures(points); report(0.25, 0.34); await breathe(); const kit = Object.assign(createKit(points, M, print), { speed, drill }); report(0.35, 0.44); await breathe();
  const info = { hall: buildHall(scene, kit, 240), exposure: 1.2 }; report(0.45, 0.54); await breathe();
  const machines = routes.map((r, i) => { const m = new Machine(kit, r, ['#d7dadb', '#35d3b4', '#ff8f45', '#96a4ff'][i], (i - 1.5) * 240); scene.add(m.root); return m; });
  // same lights as the film
  const sun = (colour, power) => { const l = new THREE.DirectionalLight(colour, power); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0003; scene.add(l, l.target); return l; };
  const key = sun('#fff4e6', 2.7), second = sun('#e3eeff', 0.95), work = new THREE.SpotLight('#f2f7ff', 420, 46, 0.62, 0.8, 1.7); scene.add(work, work.target);
  const lightOn = (m, dist, i = 0, n = 1) => {
    const x = m.root.position.x, size = dist < 34 ? 17 : dist < 110 ? 52 : 190, jx = n > 1 ? ((i * 0.7548777) % 1) - 0.5 : 0, jz = n > 1 ? ((i * 0.5698403) % 1) - 0.5 : 0, sx = x + (size < 20 ? m.carriage.position.x : 0), sz = size < 20 ? 0 : 14;
    for (const [l, px, py, pz, wide] of [[key, -95, 250, 150, 1], [second, 130, 230, -40, 1.3]]) { l.target.position.set(sx, 0, sz); l.position.set(sx + px + jx * 82 * wide, py, sz + pz + jz * 74 * wide); l.target.updateMatrixWorld(); const c = l.shadow.camera; if (c.right !== size) { c.left = c.bottom = -size; c.right = c.top = size; c.near = 20; c.far = 620; c.updateProjectionMatrix(); l.shadow.normalBias = size < 20 ? 0.012 : size < 60 ? 0.05 : 0.25; } l.shadow.radius = n > 1 ? 1.2 : size < 20 ? 6 : 3; }
    work.position.set(x + m.carriage.position.x + 7, 15, 9); work.target.position.set(x + m.carriage.position.x, 0, 0); work.target.updateMatrixWorld();
  };
  // light that comes from the room itself: start with an even grey room, then photograph the lit hall twice
  const maker = new THREE.PMREMGenerator(renderer), grey = new THREE.Scene(); grey.background = new THREE.Color('#c0c1c1').multiplyScalar(1.6 / Math.PI); scene.environment = maker.fromScene(grey).texture; report(0.55, 0.76); await breathe();
  const fast = new Picture(renderer, scene, info), full = new Picture(renderer, scene, info), raceFast = new Picture(renderer, scene, { ...info, noMirror: true }), raceFull = new Picture(renderer, scene, { ...info, noMirror: true });
  // the graphics card prepares the materials side by side; they and their surface pictures are handed over a few at a time, so the welcome screen keeps moving
  const seen = new Set(), pictures = new Set(), waiting = [fast.warm()], parts = []; await breathe();
  scene.traverse((o) => { if (!o.isMesh) return; const kind = [o.material.uuid, o.isInstancedMesh, !!o.instanceColor, !!o.geometry.attributes.color].join(); if (seen.has(kind)) return; seen.add(kind); parts.push(o); for (const v of Object.values(o.material)) if (v?.isTexture && v.image) pictures.add(v); });
  for (let i = 0; i < parts.length; i += 3) { renderer.setRenderTarget(fast.colour); for (const o of parts.slice(i, i + 3)) waiting.push(renderer.compileAsync(o, eye, scene)); renderer.setRenderTarget(null); report(0.55 + (0.1 * i) / parts.length, 0.76); await breathe(); }
  let sent = 0; for (const v of pictures) { renderer.initTexture(v); report(0.65 + (0.1 * ++sent) / pictures.size, 0.76); await breathe(); }
  await Promise.all(waiting); report(0.75, 0.84); await breathe();      // the graphics card prepares all materials at the same time, while the page stays usable
  machines.forEach((m) => (m.root.visible = false)); lightOn(machines[1], 400);
  for (let i = 0; i < 2; i++) { scene.environment = maker.fromScene(scene, 0, 1, 2400, { position: new THREE.Vector3(-120, 26, 34) }).texture; report(0.85 + i * 0.07, 0.9 + i * 0.08); await breathe(); }
  scene.environmentIntensity = 0.8; machines.forEach((m) => (m.root.visible = true));

  // two sizes of picture: a smaller one while things move, a full one built up over a few frames when they stop
  let W = 0, H = 0, best = 1, budget = 0.8e6;
  const orbit = new OrbitControls(user, $('#drag')); orbit.enableZoom = orbit.enablePan = false; orbit.rotateSpeed = 0.45; orbit.minPolarAngle = 0.7; orbit.maxPolarAngle = 1.4; orbit.minAzimuthAngle = -0.7; orbit.maxAzimuthAngle = 0.7; orbit.enableDamping = !calm.matches; $('#drag').style.touchAction = 'pan-y'; let held = false; orbit.addEventListener('start', () => (held = true));
  const resize = () => { W = canvas.clientWidth; H = canvas.clientHeight; best = Math.min(devicePixelRatio, 2, Math.sqrt(2.3e6 / (W * H))); renderer.setPixelRatio(best); renderer.setSize(W, H, false); };
  const place = (cam, c, aspect) => {           // side moves the machine away from the text; tall screens step back and move it up instead
    const tall = aspect < 1, wide = tall ? clamp(1.05 / aspect, 1, 2.1) : clamp(1.5 / aspect, 1, 1.4); cam.aspect = aspect; cam.fov = (2 * Math.atan(Math.tan((c.fov * Math.PI) / 360) * wide) * 180) / Math.PI;
    cam.position.set(...c.p); cam.up.set(0, 1, 0); const P = new THREE.Vector3(...c.p), A = new THREE.Vector3(...c.t); if (tall && c.side) A.y -= P.distanceTo(A) * Math.tan((cam.fov * Math.PI) / 360) * 0.3; cam.lookAt(A);
    cam.filmOffset = tall ? 0 : -c.side * 2 * Math.tan((cam.fov * Math.PI) / 360) * aspect * 35; return A;
  };
  return {
    machines, resize, renderer, slower: () => { budget = Math.max(0.3e6, budget * 0.75); return budget; }, get held() { const h = held; held = false; return h; }, turn: () => orbit.update(),
    race(p, t, n, from) {                       // from = null: quick picture; otherwise one of 4 × n steps
      const tall = W / H < 1, cols = tall ? 2 : 4, rows = tall ? 2 : 1, vw = W / cols, vh = H / rows, quick = from === null, k = quick ? Math.min(best, Math.sqrt(budget / (W * H))) : best, pic = quick ? raceFast : raceFull; pic.setSize(Math.floor(vw * k), Math.floor(vh * k));
      machines.forEach((m, j) => { const i = quick ? 0 : from - j * n; if (i < 0 || i >= n) return;
        pic.draw((q, N) => { const d = N > 1 ? ((q + 0.5) / N - 0.5) / 60 : 0, X = m.root.position.x; SCENES.race.pose({ machines }, p, t + d); lightOn(m, 80, q, N); const a = vw / vh; eye.filmOffset = 0; eye.aspect = a; eye.fov = (2 * Math.atan(Math.max(0.19 / a, 0.3)) * 180) / Math.PI; const z = m.table.position.z * 0.8; eye.position.set(X + 1.5, 56, 38 + z); eye.up.set(0, 1, 0); const aim = new THREE.Vector3(X, -1, z - (tall ? (j < 2 ? 14 : 9) : 9)); eye.lookAt(aim); return { camera: eye, focus: aim, lens: 0.002 }; }, quick ? 1 : n, t, [(j % cols) * vw, H - vh * (1 + Math.floor(j / cols)), vw, vh], 0, i, i + 1); });
    },
    draw(name, p, t, k, n, from) {
      const s = SCENES[name], quick = from === null, r = quick ? Math.min(best, Math.sqrt(budget / (W * H))) : best, pic = quick ? fast : full, m = machines[s.machine ?? k]; pic.setSize(Math.floor(W * r), Math.floor(H * r));
      pic.draw((i, N) => { const T = t + (N > 1 ? ((i + 0.5) / N - 0.5) / 60 : 0); s.pose({ machines }, p, T, k); const c = s.shot({ machines }, p, T, k), cam = eye; let A = place(cam, c, W / H);
        if (name === 'answer') { if (!user.userData.set) { user.position.copy(cam.position); orbit.target.copy(A); user.userData.set = true; orbit.update(); } cam.position.copy(user.position); A = orbit.target.clone(); cam.lookAt(A); }
        const dist = cam.position.distanceTo(A); lightOn(m, dist, i, N); return { camera: cam, focus: A, lens: c.lens }; }, quick ? 1 : n, t, [0, 0, W, H], 1, quick ? 0 : from, quick ? 1 : from + 1);
    },
  };
}

// ---------- follow the scroll ----------
const films = $$('[data-scene]').map((el) => ({ el, name: el.dataset.scene, k: +(el.dataset.route ?? 1), p: 0 })), long = $('#shift'), proof = $('#proof');
let S = null, current = null, rest = 0, step = 0, stepping = false, last = performance.now(), slow = 0, dirty = true;
function page() {                               // parts that do not need the 3D machine
  if (long.getBoundingClientRect().top < innerHeight) shift(progress(long));
  wipe.setAttribute('width', calm.matches ? TOT : XL + (TOT - XL) * clamp((innerHeight * 0.95 - chart.getBoundingClientRect().top) / (innerHeight * 0.5)));
  head.classList.toggle('scrolled', scrollY > 40); head.classList.toggle('over-light', $$('.on-light').some((e) => { const b = e.getBoundingClientRect(); return b.top < 28 && b.bottom > 28; }));
  let on = null; for (const l of links) if (l[1].getBoundingClientRect().top < innerHeight * 0.45) on = l; links.forEach((l, i) => { l[0].setAttribute('aria-current', l === on); if (l === on) { const top = l[1].getBoundingClientRect().top, end = links[i + 1]?.[1].getBoundingClientRect().top ?? top + l[1].offsetHeight; l[0].style.setProperty('--p', clamp((innerHeight * 0.45 - top) / (end - top))); } });
}
let heard = null;
function hear(film, s, dt, now) {               // turns the machine's movement into sound
  const on = tour.on || now - scrolled < 220, all = film ? [s].flat() : []; if (!sound) return; if (!film) { heard = null; return sound.update({ on }); }
  const old = heard?.film === film ? heard.all : all, n = all.length; let travel = 0, cutting = 0;
  all.forEach((m, i) => { const step = Math.abs(m.dist - old[i].dist); if (step < 300) travel += step; cutting = Math.max(cutting, m.cutting); if (m.done > old[i].done) say('hit', n > 1 ? (i / (n - 1)) * 1.4 - 0.7 : 0); if (m.home && !old[i].home && !SCENES[film.name].live) say(batch((n > 1 ? routes[i] : routes[film.k]).length) > deadline ? 'late' : 'good'); });
  heard = { film, all }; sound.update({ on, spin: all.some((m) => !m.home) ? 1 : 0.25, speed: travel / n / Math.max(dt, 0.008), cutting });
}
function numbers(film, s) { if (film.name === 'drill') drills[film.k](s, s.clock / S.machines[film.k].finish); else if (film.name === 'race') showRace(s); }
function frame(now) {
  requestAnimationFrame(frame); if (body.classList.contains('locked') && body.classList.contains('ready')) { last = now; return; }
  const gap = now - last, dt = Math.min(0.1, gap / 1000), t = now / 1000; last = now;
  const film = films.find(({ el }) => { const b = el.getBoundingClientRect(); return b.top < innerHeight - 1 && b.bottom > 1; }); if (!film) { current = null; hear(null, null, dt, now); return; }
  const goal = progress(film.el), fresh = film !== current; current = film; const from = film.p; film.p = fresh || calm.matches || Math.abs(goal - from) < 0.00004 ? goal : from + (goal - from) * (1 - Math.exp(-dt * 10));
  const live = SCENES[film.name].live && !calm.matches; if (film.name === 'answer') { S.turn(); if (S.held) dirty = true; }
  if (fresh || dirty || live || film.p !== from) {
    dirty = false; stepping = false; rest = 0; const s = SCENES[film.name].pose({ machines: S.machines }, film.p, t, film.k); numbers(film, s); film.shown = s; film.name === 'race' ? S.race(film.p, t, 1, null) : S.draw(film.name, film.p, t, film.k, 1, null);
    slow = gap > 40 && gap < 400 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 25) { S.slower(); slow = 0; }          // use fewer pixels on slow computers
  } else if (!stepping) { if (++rest > 8) { stepping = t; step = 0; } }
  else { const n = film.name === 'race' ? 8 : 20, total = film.name === 'race' ? 4 * n : n; if (step < total) film.name === 'race' ? S.race(film.p, stepping, n, step++) : S.draw(film.name, film.p, stepping, film.k, n, step++); }
  if (film.shown) hear(film, film.shown, dt, now);
}
addEventListener('scroll', () => { scrolled = performance.now(); page(); }, { passive: true }); addEventListener('resize', () => { benches.forEach((b) => (b.last = '')); if (S) S.resize(); dirty = true; page(); });
page(); drills.forEach((show, k) => show({ dist: 0, clock: 0, done: 0, leg: 0, x: 0, y: 0, home: false }, 0)); showRace(routes.map(() => ({ clock: 0, dist: 0, done: 0, home: false })));
skip = setTimeout(() => canStart('Continue while it loads'), 25000);                               // a very slow device must not be locked out
Promise.resolve(document.fonts?.ready).then(() => requestAnimationFrame(() => setTimeout(async () => {      // show the text first, then prepare the machine
  try { S = await studio(); } catch (e) { console.warn('3D is not available', e); document.body.classList.add('flat'); report(1); canStart(); routes.slice(0, 2).forEach((r, k) => drills[k]({ dist: r.length, clock: r.length / speed + 4, done: 20, leg: 20, x: 0, y: 0, home: true }, 1)); return; }
  S.resize(); window.site = { S, films, SCENES, tour, TOUR, TOTAL, get sound() { return sound; } }; requestAnimationFrame((n) => { last = n; frame(n); const gl = S.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); document.body.classList.add('ready'); report(1); canStart(); });      // reading one pixel waits until the first picture is really finished
}, 30)));
