// The factory around the machines: floor, walls, columns, ceiling lights, pipes, racks, trolleys and more machines.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { random } from './board.js';
import { Builder, label } from './surfaces.js';
import { FLOOR } from './machine.js';

const cube = (w, h, d) => new THREE.BoxGeometry(w, h, d), box = (w, h, d, r = 0.6) => new RoundedBoxGeometry(w, h, d, 2, r), tube = (a, b, h, n = 24) => new THREE.CylinderGeometry(a, b, h, n), Q = Math.PI / 2;
export const HALL = { x: 900, back: -640, front: 620, top: 330 };

// Floor: worn epoxy paint, with aisle lines, joints, scuffs and wheel marks
function floorTextures() {
  const S = 4096, rnd = random(51), W = HALL.x * 2, D = HALL.front - HALL.back, make = (c) => { const q = document.createElement('canvas'); q.width = S; q.height = Math.round((S * D) / W); const g = q.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, q.width, q.height); g.scale(S / W, S / W); g.translate(HALL.x, -HALL.back); return g; };
  const c = make('#6d7472'), r = make('rgb(0,88,0)'), both = (f) => { f(c, 0); f(r, 1); };
  for (let i = 0; i < 1500; i++) { const x = (rnd() - 0.5) * W, y = HALL.back + rnd() * D, s = 15 + rnd() * 110, v = rnd() > 0.5; both((g, k) => { const q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, k ? (v ? 'rgba(0,150,0,.16)' : 'rgba(0,45,0,.16)') : v ? 'rgba(140,146,142,.07)' : 'rgba(52,56,54,.09)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, 2 * s, 2 * s); }); }
  for (let x = -840; x <= 840; x += 240) both((g, k) => { g.strokeStyle = k ? 'rgb(0,170,0)' : 'rgba(38,42,41,.75)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, HALL.back); g.lineTo(x, HALL.front); g.stroke(); }); for (let y = -560; y <= 600; y += 240) both((g, k) => { g.strokeStyle = k ? 'rgb(0,170,0)' : 'rgba(38,42,41,.75)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-HALL.x, y); g.lineTo(HALL.x, y); g.stroke(); });
  c.fillStyle = '#5c6966'; for (const y of [150, -270]) c.fillRect(-HALL.x, y, W, 118);                      // walkways
  c.fillStyle = '#b8921d'; for (const y of [146, 264, -274, -156]) for (let x = -HALL.x; x < HALL.x; x += 6) { c.globalAlpha = 0.72 + rnd() * 0.28; c.fillRect(x, y, 6.2, 7); } c.globalAlpha = 1;
  for (let i = 0; i < 520; i++) { const x = (rnd() - 0.5) * W, y = HALL.back + rnd() * D, a = rnd() > 0.4 ? (rnd() - 0.5) * 0.5 : rnd() * 6, l = 8 + rnd() * 60; both((g, k) => { g.strokeStyle = k ? 'rgba(0,190,0,.3)' : `rgba(28,30,30,${0.08 + rnd() * 0.2})`; g.lineWidth = 0.4 + rnd() * 1.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }); }
  for (const y of [185, 230, -235, -195]) both((g, k) => { g.strokeStyle = k ? 'rgba(0,60,0,.35)' : 'rgba(30,33,33,.16)'; g.lineWidth = 7; g.beginPath(); for (let x = -HALL.x; x < HALL.x; x += 40) g.lineTo(x, y + Math.sin(x / 130) * 6 + rnd() * 2); g.stroke(); });
  for (const z of [0, -430]) for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 240; c.save(); c.translate(x, z - 10); c.filter = 'blur(26px)'; c.fillStyle = 'rgba(14,16,16,.86)'; c.fillRect(-80, -93, 160, 186); c.restore(); }   // soft shadow under each machine
  return [c, r].map((g, i) => { const t = new THREE.CanvasTexture(g.canvas); t.anisotropy = 16; if (!i) t.colorSpace = THREE.SRGBColorSpace; return t; });
}

export function buildHall(scene, kit, gap) {
  const M = kit.M, b = new Builder(), rnd = random(88), X = HALL.x, top = HALL.top, W = X * 2, D = HALL.front - HALL.back, mid = (HALL.front + HALL.back) / 2;
  // floor with a real mirror image that gets softer with distance from the object
  const [map, rough] = floorTextures(), floorMat = new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1, metalness: 0 }), mirror = { tMirror: { value: null }, uMirror: { value: new THREE.Matrix4() }, uOn: { value: 0 }, uSeed: { value: 0 } };
  floorMat.envMapIntensity = 0.75;
  floorMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, mirror);
    s.vertexShader = 'uniform mat4 uMirror; varying vec4 vMirror; varying vec3 vPlace;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz; vMirror = uMirror * vec4(vPlace, 1.0);');
    s.fragmentShader = 'uniform sampler2D tMirror; uniform float uOn, uSeed; varying vec4 vMirror; varying vec3 vPlace;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
      if (uOn > 0.0) {
        vec2 at = vMirror.xy / vMirror.w; vec3 sum = vec3(0.0); float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSeed * 5.588, vec2(0.06711056, 0.00583715))));
        float soft = (0.004 + 0.03 * roughnessFactor * roughnessFactor);
        for (int i = 0; i < 10; i++) { float r = sqrt((float(i) + n) / 10.0), a = (float(i) + n) * 2.39996; sum += min(texture2D(tMirror, at + vec2(cos(a) * 0.45, sin(a) * 1.5) * r * soft).rgb, vec3(6.0)); }
        float edge = 1.0 - max(dot(normalize(cameraPosition - vPlace), vec3(0.0, 1.0, 0.0)), 0.0), f = 0.035 + 0.75 * pow(edge, 4.5);
        outgoingLight = mix(outgoingLight, sum / 10.0, f * uOn * (1.0 - roughnessFactor * 0.6));
      }
      #include <opaque_fragment>`);
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Q), floorMat); floor.position.set(0, FLOOR, mid); floor.receiveShadow = true; scene.add(floor);

  const h = top - FLOOR, cy = (top + FLOOR) / 2;
  b.add(cube(W, h, 4), M.wall, 0, cy, HALL.back - 2, 0, 0, 0, 160); b.add(cube(W, h, 4), M.wall, 0, cy, HALL.front + 2, 0, 0, 0, 160); for (const s of [-1, 1]) b.add(cube(4, h, D), M.wall, s * (X + 2), cy, mid, 0, 0, 0, 160);
  b.add(cube(W, 110, 1.4), M.wallLow, 0, FLOOR + 55, HALL.back + 0.8, 0, 0, 0, 120); b.add(cube(W, 14, 2.4), M.rubber, 0, FLOOR + 7, HALL.back + 1.4); b.add(cube(W, 3, 2), M.galvanised, 0, FLOOR + 111, HALL.back + 1.4);
  for (let x = -X; x <= X; x += 120) b.add(cube(1.2, h, 1), M.galvanised, x, cy, HALL.back + 0.4);
  // high windows on the back wall
  for (let x = -780; x <= 780; x += 240) { b.add(cube(150, 66, 1), M.sky, x, 200, HALL.back + 0.6); for (const k of [-75, -37.5, 0, 37.5, 75]) b.add(cube(3, 70, 4), M.anodised, x + k, 200, HALL.back + 2); for (const y of [165, 200, 235]) b.add(cube(154, 3, 4), M.anodised, x, y, HALL.back + 2); }
  // columns with safety paint
  for (const z of [-330, 330]) for (let x = -720; x <= 720; x += 240) { b.add(box(34, h, 34, 1.5), M.concrete, x, cy, z, 0, 0, 0, 70); b.add(box(35, 26, 35, 1.5), M.yellow, x, FLOOR + 13, z); b.add(cube(35.3, 6, 35.3), M.rubber, x, FLOOR + 17, z); }
  // ceiling, light panels, beams, ducts, cable trays and sprinkler pipes
  b.add(cube(W, 3, D), M.ceiling, 0, top + 2, mid, 0, 0, 0, 200); for (let x = -720; x <= 720; x += 240) b.add(cube(12, 24, D), M.galvanised, x, top - 12, mid);
  for (let z = -560; z <= 540; z += 110) for (let x = -840; x <= 840; x += 120) { b.add(cube(82, 1.2, 22), M.panel, x, top - 34, z); b.add(cube(86, 5, 26), M.paint, x, top - 30.6, z); }
  for (const z of [-390, 95]) { b.add(tube(21, 21, W, 40), M.galvanised, 0, top - 72, z, 0, 0, Q, 60); for (let x = -X; x < X; x += 60) b.add(new THREE.TorusGeometry(21.4, 1.1, 8, 40), M.galvanised, x, top - 72, z, 0, Q); }
  for (const z of [-86, -470]) { for (const k of [-14, 14]) b.add(cube(W, 7, 1), M.galvanised, 0, top - 118, z + k); for (let x = -X; x < X; x += 14) b.add(cube(1.6, 0.8, 28), M.galvanised, x, top - 121, z); for (let k = 0; k < 7; k++) b.add(tube(1.5, 1.5, W, 8), k % 3 ? M.rubber : M.blueHose, 0, top - 118.6, z - 10 + k * 3.2, 0, 0, Q); }
  for (const z of [-250, 210]) { b.add(tube(3, 3, W, 16), M.pipe, 0, top - 52, z, 0, 0, Q); for (let x = -780; x < X; x += 120) b.add(tube(0.9, 0.9, 9, 8), M.pipe, x, top - 57, z); }
  // storage racks along the back wall
  for (let k = -3; k <= 3; k++) { const x = k * 240 + 120, z = HALL.back + 42; for (const s of [-92, 0, 92]) for (const d of [-26, 26]) b.add(cube(5, 190, 5), M.rack, x + s, FLOOR + 95, z + d); for (let j = 0; j < 4; j++) { const y = FLOOR + 14 + j * 52; for (const d of [-26, 26]) b.add(cube(186, 7, 3), M.yellow, x, y, z + d); b.add(cube(184, 1.5, 52), M.galvanised, x, y + 4, z); let u = -84; while (u < 74) { const w = 16 + rnd() * 24, t = 13 + rnd() * 24; if (rnd() > 0.16) b.add(box(w, t, 28 + rnd() * 16, 0.5), rnd() > 0.72 ? M.graphite : rnd() > 0.85 ? M.accent : M.carton, u + w / 2, y + 5 + t / 2, z + rnd() * 5, 0, (rnd() - 0.5) * 0.1, 0, 60); u += w + 2 + rnd() * 9; } } }
  // trolleys with stacks of circuit boards waiting to be drilled
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * gap - 112, z = 58 + (i % 2) * 12; for (const y of [-88, -48, -8]) { b.add(box(44, 2.4, 60, 0.8), M.alu, x, y, z); for (const s of [-1, 1]) b.add(cube(1, 4, 60), M.steel, x + s * 21.6, y + 2, z); } for (const s of [-20, 20]) for (const d of [-27, 27]) { b.add(tube(1.3, 1.3, 98, 14), M.steel, x + s, -46, z + d); b.add(tube(4.4, 4.4, 2.6, 24), M.rubber, x + s, -95.5, z + d, 0, 0, Q); }
    for (const [y, n] of [[-6.7, 26 + i * 6], [-46.7, 40], [-86.7, 18]]) for (let k = 0; k < n; k++) b.add(cube(18.4, 0.15, 20.4), k % 4 === 3 ? M.edge : M.pcbStack, x - 8 + (rnd() - 0.5) * 0.3, y + 0.1 + k * 0.18, z - 12 + (rnd() - 0.5) * 0.3, 0, (rnd() - 0.5) * 0.015); b.add(box(20, 9, 26, 0.6), M.carton, x + 9, -2, z + 13, 0, 0.12); }
  // electrical cabinets, tool cupboards, a workbench and fire extinguishers
  for (const x of [-X + 30, -X + 98, X - 30, X - 98]) for (const z of [-600, -90]) { b.add(box(62, 190, 48, 1.4), M.paint, x, FLOOR + 97, z); b.add(cube(1.4, 14, 2), M.anodised, x + 24, FLOOR + 100, z + 25); b.add(cube(0.5, 180, 0.4), M.rubber, x, FLOOR + 97, z + 24.2); }
  for (const x of [-600, 0, 600]) { b.add(box(190, 5, 66, 1), M.wood, x, FLOOR + 86, 400, 0, 0, 0, 90); for (const s of [-88, 88]) for (const d of [-26, 26]) b.add(cube(6, 84, 6), M.rack, x + s, FLOOR + 42, 400 + d); b.add(box(44, 32, 30, 1), M.graphite, x - 48, FLOOR + 105, 398); b.add(box(28, 40, 24, 2), M.paint, x + 34, FLOOR + 109, 396); }
  for (const x of [-480, 0, 480]) { b.add(tube(7.5, 7.5, 40, 28), M.red, x + 21, FLOOR + 72, -318); b.add(tube(2, 6, 7, 20), M.rubber, x + 21, FLOOR + 96, -318); }
  // dust extraction units behind the machines
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * gap + 34; b.add(box(56, 104, 50, 2), M.accent, x, FLOOR + 56, -150); b.add(tube(9, 9, 16, 28), M.galvanised, x, FLOOR + 114, -150); }
  scene.add(b.build());
  const sign = label(120, 22, (g) => { g.fillStyle = '#1c4a55'; g.fillRect(0, 0, 120, 22); g.fillStyle = '#eef2f0'; g.font = '700 13px Bahnschrift, Arial'; g.textBaseline = 'middle'; g.fillText('DRILLING CELL 1', 8, 12); }, 10);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(150, 27.5), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.5 })); s.position.set(0, 132, HALL.back + 2.2); scene.add(s);
  // a second row of the same machines
  for (let i = 0; i < 4; i++) for (const part of [kit.body, kit.table, kit.carriage, kit.z]) { const c = part.clone(); c.position.x += (i - 1.5) * gap; c.position.z += -430; c.traverse((o) => { if (o.isMesh) o.castShadow = false; }); scene.add(c); }
  return { floor, mirror };
}
