// One CNC circuit-board drilling machine at real size. 1 scene unit = 10 mm.
// Overall size follows a real single-station machine (Schmoll MX1: 1570 x 1920 x 1722 mm, 2072 mm with signal light).
// As on the real machine, the table carries the board front to back and the spindle moves left to right on a fixed granite bridge.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BOARD, boardTextures, random } from './board.js';
import { Builder, createMaterials, label } from './surfaces.js';

export const wx = (x) => (x - 80) / 10, wz = (y) => -(y - 90) / 10;
export const FLOOR = -100, SAFE = 0.5, PLUNGE = -0.3, BIT = 0.15, LOAD = 36;

const box = (w, h, d, r = 0.12, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), tube = (a, b, h, n = 40, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open), H = Math.PI / 2;
const pipe = (pts, r, n = 60) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, 14);

function drillBit(radius, length, turns) {       // two-flute twist drill
  const A = 48, V = 110, pos = [], idx = [];
  for (let j = 0; j <= V; j++) { const v = j / V, tip = Math.min(1, (v * length) / (radius * 0.7)); for (let i = 0; i <= A; i++) { const a = (i / A) * Math.PI * 2, f = Math.abs(Math.cos(a)), r = radius * tip * (0.48 + 0.52 * Math.min(1, Math.pow(f, 0.5) * 1.12)), b = a + v * turns * Math.PI * 2; pos.push(Math.cos(b) * r, v * length, Math.sin(b) * r); if (i < A && j < V) { const k = j * (A + 1) + i; idx.push(k, k + A + 1, k + 1, k + 1, k + A + 1, k + A + 2); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function createKit(points, M = createMaterials(), [map, surface, height] = boardTextures(points)) {
  const bit = drillBit(BIT, 1.9, 3.1), B = () => new Builder();
  const FONT = 'Bahnschrift, "DIN Alternate", Arial, sans-serif';

  // ---- fixed body: covers, granite, bridge ----
  const s = B();
  s.add(box(150, 74, 176, 3, 4), M.paint, 0, -57, -10); s.add(box(144, 7, 170, 0.6), M.graphite, 0, -95.5, -10); s.add(box(150.6, 1.6, 176.6, 0.5), M.accent, 0, -24, -10);
  for (const x of [-60, 60]) for (const z of [-80, 62]) s.add(tube(4, 5, 4), M.rubber, x, -98, z);
  for (const x of [-37.2, 37.2]) { s.add(box(71, 62, 1.2, 0.8, 3), M.paint, x, -58, 78.2); s.add(box(1.4, 11, 1.6, 0.6, 3), M.anodised, x * 0.12, -48, 79.6); for (const y of [-80, -36]) s.add(tube(0.7, 0.7, 0.5, 16), M.steel, x + Math.sign(x) * 32, y, 79, H); }
  for (let i = 0; i < 12; i++) for (const x of [-1, 1]) s.add(box(0.8, 1, 40, 0.3), M.anodised, x * 75.2, -76 + i * 2.6, -48);
  s.add(box(124, 20, 168, 0.5, 3), M.granite, 0, -20, -12, 0, 0, 0, 40);
  // table rails with bolt holes, and the magnet track of the linear motor
  for (const x of [-21, 21]) { s.add(box(3.4, 2.6, 160, 0.25), M.steel, x, -8.7, -12); for (let z = -88; z < 66; z += 6) s.add(tube(0.55, 0.55, 0.1, 16), M.anodised, x, -7.38, z); }
  s.add(box(13, 0.8, 156, 0.1), M.anodised, 0, -9.6, -12); for (let z = -86; z < 64; z += 4) s.add(box(12, 0.5, 3.6, 0.12), M.chrome, 0, -9, z);
  // bridge
  for (const x of [-52, 52]) { s.add(box(15, 26, 28, 0.5, 3), M.granite, x, 3, -21, 0, 0, 0, 40); s.add(box(16, 30, 3, 0.6, 3), M.paint, x, 3, -5.8); s.add(box(1.2, 24, 0.5, 0.2), M.accent, x + Math.sign(x) * 6, 3, -4.2); }
  s.add(box(122, 22, 24, 0.5, 3), M.granite, 0, 26, -22, 0, 0, 0, 40);
  for (const y of [18.5, 33]) { s.add(box(104, 2.8, 2, 0.2), M.steel, 0, y, -9.2); for (let x = -49; x <= 49; x += 5) s.add(tube(0.5, 0.5, 0.1, 16), M.anodised, x, y, -8.18, H); }
  s.add(box(102, 8, 0.7, 0.1), M.anodised, 0, 25.7, -9.7); for (let x = -49; x <= 49; x += 3.5) s.add(box(3.1, 7, 0.4, 0.1), M.chrome, x, 25.7, -9.2);
  s.add(box(126, 20, 40, 2.4, 4), M.paint, 0, 52, -34); s.add(box(126.5, 1.4, 40.5, 0.4), M.accent, 0, 44.6, -34); s.add(box(110, 1, 13, 0.2), M.galvanised, 0, 38, -9.5);
  s.add(box(96, 1.1, 1.6, 0.3), M.anodised, 0, 14.6, -8.6); s.add(box(92, 0.3, 0.9, 0.1), M.led, 0, 14, -8.5);
  for (const x of [-68, 68]) { s.add(box(9, 66, 60, 1.6, 4), M.paint, x, 12, -46); s.add(box(9.4, 1.4, 60.4, 0.4), M.accent, x, 30, -46); }
  // yellow light-curtain posts, emergency stop, signal light
  for (const x of [-71, 71]) { s.add(box(4, 13, 4, 0.5), M.yellow, x, -13.6, 70); s.add(box(1.6, 9, 0.4, 0.1), M.plastic, x - Math.sign(x) * 2, -13, 70, 0, H); }
  s.add(tube(3.2, 3.2, 2, 32), M.yellow, 55, -30, 79, H); s.add(tube(2.3, 2, 2.2, 32), M.red, 55, -30, 81, H); for (const [x, m] of [[46, M.plastic], [40, M.lampGreen], [34, M.plastic]]) s.add(tube(1.3, 1.3, 1.2, 24), m, x, -30, 79, H);
  s.add(tube(0.9, 0.9, 16, 16), M.steel, 55, 69, -44); [[M.lampGreen, 79], [M.lampAmber, 86], [M.lampRed, 93]].forEach(([m, y]) => { s.add(tube(3, 3, 6.4, 32), m, 55, y, -44); s.add(tube(3.15, 3.15, 0.5, 32), M.plastic, 55, y + 3.4, -44); }); s.add(tube(3.1, 2.4, 1.6, 32), M.plastic, 55, 97.4, -44);
  // extraction pipe and cable tray at the back, as every drilling machine needs dust extraction
  s.add(pipe([[-30, 58, -50], [-30, 84, -60], [-34, 120, -74], [-34, 210, -78]], 6, 50), M.galvanised); for (let y = 100; y < 206; y += 26) s.add(new THREE.TorusGeometry(6.2, 0.5, 8, 28), M.galvanised, -34, y, -77.5, H);
  // operator console
  s.add(box(26, 2, 26, 0.6), M.graphite, 104, -98.6, 40); s.add(box(6, 92, 6, 0.8), M.graphite, 104, -52, 34); s.add(box(40, 2.2, 18, 0.7), M.graphite, 100, -8, 44, 0.12, -0.35); s.add(box(33, 0.9, 11, 0.3), M.plastic, 100.4, -6.3, 45, 0.12, -0.35);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 14; k++) { const u = (k - 6.5) * 2.2, v = (r - 1.5) * 2.3; s.add(box(1.8, 0.6, 1.8, 0.2, 1), M.anodised, 100.4 + u * Math.cos(0.35) - v * Math.sin(0.35), -5.7 - v * 0.12, 45 + u * Math.sin(0.35) + v * Math.cos(0.35), 0.12, -0.35); }
  s.add(box(46, 29, 3, 0.9, 3), M.graphite, 101, 16, 37, -0.12, -0.35);

  // ---- moving table ----
  const t = B();
  t.add(box(50, 3, 60, 0.3), M.anodised, 0, -5.7, 0); for (const x of [-21, 21]) for (const z of [-22, 22]) t.add(box(8, 2.6, 11, 0.4), M.steel, x, -7.6, z);
  t.add(box(62, 3.8, 72, 0.35, 3), M.plate, 0, -2.31, 0, 0, 0, 0, 30);
  for (let x = -28; x <= 28; x += 4) for (let z = -33; z <= 33; z += 4.4) if (Math.abs(x) > 11 || Math.abs(z) > 12) t.add(tube(0.32, 0.32, 0.04, 14), M.rubber, x, -0.41, z);
  for (const x of [-10.9, 10.9]) t.add(box(0.7, 0.06, 71.9, 0.02), M.rubber, x, -0.42, 0);
  t.add(box(20.4, 0.25, 22.4, 0.04), M.backup, 0, -0.285, 0, 0, 0, 0, 8);
  for (const z of [-11.9, 11.9]) { t.add(box(7, 0.55, 1.1, 0.1), M.anodised, 0, -0.14, z); t.add(tube(0.24, 0.24, 1, 24), M.chrome, 0, 0.1, z); }
  for (const x of [-9.3, 9.3]) for (const z of [-6.4, 6.2]) t.add(box(2.4, 0.014, 1.7, 0.005, 1), M.tape, x, 0.012, z);
  // tool cassettes: rows of spare drill bits with coloured depth rings
  const rnd = random(15), bits = [], colours = ['#b51f1a', '#1c4fa8', '#d8a511', '#1d7d43', '#d9d9d6', '#c55a12', '#5a2d82'];
  for (const cz of [-17, 1, 19]) { t.add(box(13, 2.4, 16, 0.25, 3), M.plastic, 21.5, 0.8, cz); t.add(box(13.2, 0.3, 16.2, 0.1), M.anodised, 21.5, 1.9, cz); for (let i = 0; i < 7; i++) for (let j = 0; j < 9; j++) if (rnd() > 0.06) bits.push([16.1 + i * 1.8, cz - 6.8 + j * 1.7, colours[(i + (cz > 10 ? 3 : cz > 0 ? 5 : 0)) % 7]]); }
  // laser gauge that measures each drill, and a cleaning brush
  t.add(box(7, 3.4, 5, 0.4, 3), M.graphite, -22, 1.3, -14); t.add(box(1.4, 1.6, 5.1, 0.1), M.rubber, -22, 2.4, -14); t.add(tube(0.5, 0.5, 0.2, 20), M.red, -24, 3.1, -14); t.add(box(8, 1.6, 4, 0.3), M.anodised, -22, 0.4, -4);

  // ---- carriage and spindle ----
  const c = B(); c.add(box(22, 24, 2.6, 0.4, 3), M.alu, 0, 26, -6.6); for (const x of [-9, 9]) for (const y of [16.5, 23, 29, 35.5]) { c.add(tube(0.75, 0.75, 0.5, 6), M.anodised, x, y, -5.2, H); } for (const x of [-5.8, 5.8]) c.add(box(1.6, 22, 1.4, 0.15), M.steel, x, 26, -4.7);
  c.add(box(12, 9, 9, 0.8, 3), M.graphite, 0, 41, -3); c.add(box(12.2, 0.8, 9.2, 0.2), M.accent, 0, 39, -3);
  const z = B(); z.add(box(15, 12, 2, 0.4, 3), M.anodised, 0, 19, -3.2); z.add(box(9.4, 9, 4.4, 0.8, 3), M.alu, 0, 19, -1.4); for (const x of [-3.9, 3.9]) for (const y of [16, 22]) z.add(tube(0.45, 0.45, 0.4, 6), M.anodised, x, y, 0.9, H);
  z.add(tube(3.1, 3.1, 21, 72), M.steel, 0, 16.2, 0); for (const y of [7.4, 9.2, 11, 25.6]) z.add(tube(3.18, 3.18, 0.35, 72), M.anodised, 0, y, 0); z.add(tube(3.2, 3.2, 2.6, 72), M.accent, 0, 13.1, 0); z.add(tube(2.5, 3.1, 1.4, 72), M.anodised, 0, 27.4, 0);
  z.add(tube(3.1, 2.1, 1.7, 72), M.alu, 0, 4.85, 0); z.add(tube(2.1, 1.2, 0.8, 72), M.steel, 0, 3.6, 0); for (let i = 0; i < 6; i++) z.add(tube(0.22, 0.22, 0.12, 12), M.anodised, Math.cos(i * 1.047) * 2.62, 4.75, Math.sin(i * 1.047) * 2.62);
  z.add(pipe([[1.4, 28, 0.6], [2.2, 34, 0.4], [4, 38, -1.4], [3.4, 42, -4]], 0.42), M.blueHose); z.add(pipe([[-1.4, 28, 0.6], [-2.2, 34, 0.4], [-4, 38, -1.4], [-3.4, 42, -4]], 0.42), M.redHose); z.add(pipe([[0, 28, -0.8], [0, 34, -1], [0.4, 38, -2], [0, 42, -4]], 0.6), M.rubber);
  for (const x of [1.4, -1.4]) z.add(tube(0.6, 0.6, 1, 6), M.brass, x, 28.3, 0.6);
  const spin = B(); spin.add(tube(1.1, 0.86, 0.5, 48), M.chrome, 0, 2.95, 0); spin.add(tube(0.62, 0.42, 0.42, 48), M.steel, 0, 2.52, 0); spin.add(tube(0.159, 0.159, 0.62, 28), M.carbide, 0, 2.1, 0); spin.add(bit, M.carbide);
  // pressure foot: a clear ring that holds the board down, on two guide rods, with a vacuum pipe
  const foot = B(); foot.add(tube(1.62, 1.62, 0.85, 64, true), M.clear, 0, 0.45, 0); foot.add(tube(0.9, 0.9, 0.85, 48, true), M.clear, 0, 0.45, 0); foot.add(new THREE.TorusGeometry(1.62, 0.07, 10, 64), M.anodised, 0, 0.9, 0, H); foot.add(new THREE.TorusGeometry(1.26, 0.06, 8, 64).scale(1, 1, 0.6), M.rubber, 0, 0.04, 0, H);
  for (const x of [-1, 1]) { foot.add(box(1.9, 0.5, 1.2, 0.15), M.alu, x * 2.4, 0.95, 0); foot.add(tube(0.28, 0.28, 9, 24), M.chrome, x * 3.9, 5.2, -0.4); foot.add(box(1.5, 0.6, 1.8, 0.15), M.alu, x * 3.7, 0.95, -0.2); }
  foot.add(pipe([[-1.4, 0.7, -0.8], [-2.4, 1.2, -2], [-3.6, 4, -3], [-5.6, 11, -3.2], [-7, 24, -2], [-6.4, 38, -2.4]], 0.72), M.rubber, 0, 0, 0);
  const guide = B(); for (const x of [-1, 1]) { guide.add(tube(0.75, 0.75, 6, 32), M.anodised, x * 3.9, 10.5, -0.4); guide.add(box(2.2, 1.6, 2.6, 0.2), M.alu, x * 3.7, 12.8, -0.8); }
  const zGroup = z.build(); zGroup.add(guide.build());
  const led = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.075, 12, 64).rotateX(H), M.led); led.position.y = 4.0; zGroup.add(led);

  // labels and control screen
  const flat = (w, h, tex, x, y, zz, extra = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2, ...extra })); m.position.set(x, y, zz); m.receiveShadow = true; return m; };
  const body = s.build(), T = (g, str, x, y, size, col, w = 600, al = 'left') => { g.font = `${w} ${size}px ${FONT}`; g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(str, x, y); };
  body.add(flat(46, 8, label(46, 8, (g) => { T(g, 'PCB DRILL', 0, 4, 6.4, '#1b3037', 700); T(g, 'KKMM4843', 33, 4.6, 2.5, '#4c5c61'); }, 24), -36, 54, -13.9));
  body.add(flat(9, 8, label(9, 8, (g) => { g.fillStyle = '#e2b007'; g.beginPath(); g.moveTo(4.5, 0.4); g.lineTo(8.8, 7.6); g.lineTo(0.2, 7.6); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 0.5; g.stroke(); T(g, '!', 4.5, 5.2, 4.6, '#111', 700, 'center'); }), -62, -34, 78.95));
  body.add(flat(26, 5, label(26, 5, (g) => { T(g, 'ROTATING TOOL. KEEP HANDS CLEAR.', 0, 1.6, 1.45, '#22282a'); T(g, 'Air 6 bar   400 V   50 Hz   Class 1 laser gauge', 0, 3.6, 1.05, '#596164', 400); }), -42, -34, 78.95));
  const screen = label(42, 25, (g, w, h) => { g.fillStyle = '#0d1518'; g.fillRect(0, 0, w, h); g.fillStyle = '#15262b'; g.fillRect(0, 0, w, 2.6); T(g, 'DRILL PROGRAM  480 BOARDS', 1, 1.35, 1.25, '#dfe7e6'); T(g, 'RUNNING', w - 1, 1.35, 1.25, '#5fe0a0', 700, 'right'); g.fillStyle = '#0a3b28'; g.fillRect(1.4, 4, 17.6, 19.6); for (const [x, y] of points.slice(1)) { g.fillStyle = '#e4bd6a'; g.beginPath(); g.arc(2 + (x + 4) * 0.103, 23 - y * 0.108, 0.42, 0, 7); g.fill(); } [['Spindle', '160 000 rpm'], ['Tool', '3.00 mm'], ['Travel', '150 mm/s'], ['Drill time', '0.20 s'], ['Handling', '5.00 s'], ['Target', '15.00 s']].forEach(([a, b], i) => { T(g, a, 21.5, 5.6 + i * 3.2, 1.25, '#8fa3a5', 400); T(g, b, 40.4, 5.6 + i * 3.2, 1.5, '#eef3f1', 600, 'right'); }); }, 40);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(42, 25), new THREE.MeshBasicMaterial({ map: screen, color: new THREE.Color(1.15, 1.15, 1.15) })); scr.position.set(101 - Math.sin(0.35) * 1.6, 16.2, 37 + Math.cos(0.35) * 1.6); scr.rotation.set(-0.12, -0.35, 0, 'YXZ'); body.add(scr);

  return { M, map, surface, height, points, bits, body, table: t.build(), carriage: c.build(), z: zGroup, spin: spin.build(), foot: foot.build() };
}

export class Machine {
  constructor(kit, plan, colour, x) {
    const { M } = kit, root = (this.root = new THREE.Group()); root.position.x = x; this.plan = plan; this.kit = kit; root.add(kit.body.clone());
    const table = (this.table = new THREE.Group()); root.add(table); table.add(kit.table.clone());
    const spare = (geo, mat, dy, tint) => { const m = new THREE.InstancedMesh(geo, mat, kit.bits.length), p = new THREE.Matrix4(); kit.bits.forEach(([bx, bz, col], i) => { m.setMatrixAt(i, p.makeTranslation(bx, dy, bz)); if (tint) m.setColorAt(i, new THREE.Color(col)); }); m.castShadow = m.receiveShadow = true; table.add(m); };
    spare(tube(0.375, 0.375, 0.32, 20), M.ring, 2.35, true); spare(tube(0.159, 0.159, 1.7, 12), M.carbide, 3.1, false);

    // circuit board; the shader removes the surface wherever a hole has been drilled
    const w = (BOARD.x1 - BOARD.x0) / 10, d = (BOARD.y1 - BOARD.y0) / 10, holes = (this.holes = kit.points.slice(1).map(([a, b]) => new THREE.Vector3(a, b, 0)));
    const top = new THREE.MeshPhysicalMaterial({ map: kit.map, roughnessMap: kit.surface, metalnessMap: kit.surface, bumpMap: kit.height, bumpScale: 1.4, roughness: 1.05, metalness: 1, clearcoat: 0.35, clearcoatRoughness: 0.28 });
    top.onBeforeCompile = (q) => {
      q.uniforms.uHoles = { value: holes };
      q.fragmentShader = 'uniform vec3 uHoles[20];\n' + q.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        vec2 mm = vec2(vMapUv.x * ${(w * 10).toFixed(1)} - 12.0, vMapUv.y * ${(d * 10).toFixed(1)} - 12.0);
        for (int i = 0; i < 20; i++) { float q = distance(mm, uHoles[i].xy); if (q < uHoles[i].z) discard; if (uHoles[i].z > 0.0 && q < uHoles[i].z + 0.14) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95, .55, .32), .75); }`);
    };
    const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.receiveShadow = true; table.add(m); return m; };
    add(new THREE.PlaneGeometry(w, d).rotateX(-H), top, wx(80), 0, wz(90));
    for (const [bw, bd, px, pz] of [[w, 0.02, 0, d / 2], [w, 0.02, 0, -d / 2], [0.02, d, w / 2, 0], [0.02, d, -w / 2, 0]]) add(new THREE.BoxGeometry(bw, 0.158, bd), M.edge, px, -0.081, pz).castShadow = true;
    const barrels = new THREE.InstancedMesh(tube(BIT, BIT, 0.16, 28, true), M.barrel, 20), bottoms = new THREE.InstancedMesh(new THREE.CircleGeometry(BIT, 28).rotateX(-H), M.under, 20), m4 = new THREE.Matrix4();
    kit.points.slice(1).forEach(([a, b], i) => { barrels.setMatrixAt(i, m4.makeTranslation(wx(a), -0.081, wz(b))); bottoms.setMatrixAt(i, m4.makeTranslation(wx(a), -0.152, wz(b))); }); table.add(barrels, bottoms);

    this.carriage = new THREE.Group(); this.carriage.add(kit.carriage.clone()); root.add(this.carriage);
    this.zAxis = kit.z.clone(); this.spin = kit.spin.clone(); this.zAxis.add(this.spin); this.foot = kit.foot.clone(); this.carriage.add(this.zAxis, this.foot);
    this.links = new THREE.InstancedMesh(box(1.9, 1.5, 4.4, 0.3), M.rubber, 40); this.links.castShadow = this.links.receiveShadow = true; this.links.frustumCulled = false; root.add(this.links);

    const line = new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(1.25), transparent: true, opacity: 0.9 });
    this.legs = Array.from({ length: 21 }, () => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.012, 0.11), line); m.visible = false; table.add(m); return m; });

    // drilling chips: each one flies out, falls and stays on the board
    const rnd = random(77); this.perHole = 30; this.chips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 0.012, 0.024), M.chip, 20 * this.perHole); this.chips.frustumCulled = false; this.chips.castShadow = this.chips.receiveShadow = true; table.add(this.chips);
    this.chipData = Array.from({ length: 20 * this.perHole }, (_, i) => { const a = rnd() * 6.283, v = 1 + rnd() * rnd() * 5; this.chips.setColorAt(i, new THREE.Color(rnd() > 0.55 ? '#b9703f' : rnd() > 0.4 ? '#c9c394' : '#17603c')); return { vx: Math.cos(a) * v, vz: Math.sin(a) * v, up: 1.4 + rnd() * 3, wait: rnd() * 0.16, spin: rnd() * 20, tilt: rnd() * 3, s: 0.5 + rnd() }; });
    let t = 0; this.steps = []; const stops = [0, ...plan.route, 0];     // timetable for the whole route
    for (let i = 1; i < stops.length; i++) { const a = kit.points[stops[i - 1]], b = kit.points[stops[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), t1 = t + len / kit.speed; this.steps.push({ a, b, len, t0: t, t1, hole: stops[i] }); t = t1 + (stops[i] ? kit.drill : 0); }
    this.finish = t;
  }

  // Everything about the machine at one moment. Depends only on the clock, so the film can jump anywhere.
  at(clock) {
    const c = Math.max(0, Math.min(clock, this.finish)); let done = 0, dist = 0, x = 0, y = 0, z = SAFE, cutting = 0, leg = 0;
    for (const [i, s] of this.steps.entries()) {
      if (c < s.t0) break;
      leg = i; const p = s.t1 > s.t0 ? Math.min(1, (c - s.t0) / (s.t1 - s.t0)) : 1;
      x = s.a[0] + (s.b[0] - s.a[0]) * p; y = s.a[1] + (s.b[1] - s.a[1]) * p; dist += s.len * p; z = SAFE; cutting = 0;
      if (p === 1 && s.hole) { const q = Math.min(1, (c - s.t1) / this.kit.drill); if (q >= 1) done++; else { const e = q < 0.4 ? q / 0.4 : q < 0.6 ? 1 : (1 - q) / 0.4; z = SAFE + (PLUNGE - SAFE) * e * e * (3 - 2 * e); cutting = e; } }
    }
    return { x, y, z, done, dist, cutting, leg, home: clock >= this.finish, clock: c };
  }

  pose(clock, filmTime, park = 0, rate = 1) {
    const s = this.at(clock), k = this.kit, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    this.table.position.z = ((s.y - 90) / 10) * (1 - park) + LOAD * park; this.carriage.position.x = wx(s.x); this.zAxis.position.y = s.z + 1.4 * park; this.spin.rotation.y = -filmTime * 150; this.foot.position.y = 0.34 * (1 - Math.min(1, s.cutting * 3)) + 1.2 * park;
    this.steps.forEach((st, i) => {
      const leg = this.legs[i], p = Math.max(0, Math.min(1, (s.clock - st.t0) / (st.t1 - st.t0))); leg.visible = p > 0;
      if (p > 0) { const ex = st.a[0] + (st.b[0] - st.a[0]) * p, ey = st.a[1] + (st.b[1] - st.a[1]) * p; leg.position.set(wx((st.a[0] + ex) / 2), 0.022 + i * 0.0006, wz((st.a[1] + ey) / 2)); leg.scale.x = (st.len * p) / 10 + 0.001; leg.rotation.y = Math.atan2(st.b[1] - st.a[1], st.b[0] - st.a[0]); }
      if (!st.hole) return;
      this.holes[st.hole - 1].z = s.clock > st.t1 + k.drill * 0.3 ? BIT * 10 : 0;
      for (let j = 0; j < this.perHole; j++) {
        const n = i * this.perHole + j, c = this.chipData[n], age = (s.clock - st.t1 - k.drill * 0.3) / rate - c.wait;
        if (age <= 0) { this.chips.setMatrixAt(n, m4.makeScale(0, 0, 0)); continue; }
        const land = (c.up + Math.sqrt(c.up * c.up + 2 * 16 * 0.04)) / 16, a = Math.min(age, land), h = Math.max(0.018, 0.04 + c.up * a - 8 * a * a), stop = age >= land;
        q.setFromEuler(e.set(stop ? 0 : age * c.spin, c.tilt + (stop ? land : age) * 6, stop ? 0 : age * 9)); m4.compose(v.set(wx(st.b[0]) + c.vx * a, h, wz(st.b[1]) + c.vz * a), q, sc.setScalar(c.s)); this.chips.setMatrixAt(n, m4);
      }
    });
    this.chips.instanceMatrix.needsUpdate = true;
    const cx = wx(s.x), R = 2.5, L = 76, end = (cx + 24 + L - Math.PI * R) / 2;          // cable chain on the bridge
    for (let i = 0; i < 40; i++) { let d = (i / 39) * L, px, py, r; if (d < end) { px = d; py = 0; r = 0; } else if (d < end + Math.PI * R) { const a = (d - end) / R; px = end + Math.sin(a) * R; py = R - Math.cos(a) * R; r = a; } else { px = end - (d - end - Math.PI * R); py = 2 * R; r = Math.PI; } m4.makeRotationZ(r); m4.setPosition(px - 24, 39.4 + py, -10); this.links.setMatrixAt(i, m4); }
    this.links.instanceMatrix.needsUpdate = true; return s;
  }
}
