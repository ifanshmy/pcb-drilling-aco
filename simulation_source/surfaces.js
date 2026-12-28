// Surface textures made by code: paint, metal, stone, floor. Small dirt and scratches make them look used.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { random } from './board.js';

// repeating cloud-like noise, 0 to 1 (u and v must not be negative)
function noise(seed, cells) {
  const r = random(seed), g = Float32Array.from({ length: cells * cells }, r), s = (t) => t * t * (3 - 2 * t);
  return (u, v) => {
    const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y), a = s(x - i), b = s(y - j), at = (p, q) => g[(q % cells) * cells + (p % cells)];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}
function clouds(seed, cells, layers) { const n = Array.from({ length: layers }, (_, i) => noise(seed + i * 7, cells << i)); return (u, v) => { let s = 0, w = 0.5, t = 0; for (const f of n) { s += f(u, v) * w; t += w; w *= 0.55; } return s / t; }; }

// the same clouds, worked out once for a whole picture, so several textures can share them
function sheet(seed, cells, layers, size) {
  const out = new Float32Array(size * size), s = (t) => t * t * (3 - 2 * t); let w = 0.5, total = 0; for (let l = 0; l < layers; l++, w *= 0.55) total += w; w = 0.5;
  for (let l = 0; l < layers; l++, w *= 0.55) {
    const n = cells << l, r = random(seed + l * 7), g = Float32Array.from({ length: n * n }, r), left = new Int32Array(size), right = new Int32Array(size), mixed = new Float32Array(size), k = w / total;
    for (let x = 0; x < size; x++) { const u = (x / size) * n; left[x] = Math.floor(u); right[x] = (left[x] + 1) % n; mixed[x] = s(u - left[x]); }
    for (let y = 0, at = 0; y < size; y++) { const a = left[y] * n, b = right[y] * n, q = mixed[y]; for (let x = 0; x < size; x++) { const i = left[x], j = right[x], p = mixed[x]; out[at++] += ((g[a + i] * (1 - p) + g[a + j] * p) * (1 - q) + (g[b + i] * (1 - p) + g[b + j] * p) * q) * k; } }
  }
  return (u, v) => out[Math.floor(v * size) * size + Math.floor(u * size)];
}

function paint(size, fn, srgb = false) {        // fn(u, v) returns [r, g, b] from 0 to 1
  const im = new ImageData(size, size), d = im.data;
  for (let y = 0, k = 0; y < size; y++) for (let x = 0; x < size; x++, k += 4) { const p = fn(x / size, y / size); d[k] = p[0] * 255; d[k + 1] = p[1] * 255; d[k + 2] = p[2] * 255; d[k + 3] = 255; }
  return finish(im, srgb);
}
function finish(c, srgb) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
function normals(size, height, power) {
  const h = new Float32Array(size * size); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height(x / size, y / size);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  return paint(size, (u, v) => { const x = Math.round(u * size), y = Math.round(v * size), a = (at(x - 1, y) - at(x + 1, y)) * power, b = (at(x, y + 1) - at(x, y - 1)) * power, l = Math.hypot(a, b, 1); return [a / l / 2 + 0.5, b / l / 2 + 0.5, 1 / l / 2 + 0.5]; });
}

export function label(w, h, draw, scale = 32) { const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale; const g = c.getContext('2d'); g.scale(scale, scale); draw(g, w, h); return finish(c, true); }

export function createMaterials() {
  const dirt = sheet(31, 4, 6, 1024), cloth = clouds(77, 24, 4), fine = sheet(77, 24, 4, 1024), rnd = random(9), V2 = (v) => new THREE.Vector2(v, v);
  const scratch = document.createElement('canvas'); scratch.width = scratch.height = 1024; { const g = scratch.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 420; i++) { g.strokeStyle = `rgba(255,255,255,${0.05 + rnd() * 0.3})`; g.lineWidth = 0.4 + rnd(); const x = rnd() * 1024, y = rnd() * 1024, a = rnd() * 6.28, l = 10 + rnd() * 130; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + rnd() * 9, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }
  const sd = scratch.getContext('2d').getImageData(0, 0, 1024, 1024).data, scr = (u, v) => sd[(Math.floor(v * 1024) * 1024 + Math.floor(u * 1024)) * 4] / 255;
  // roughness maps (stored in green): fingerprints, wiped dirt and scratches
  const wear = (base, spread, marks) => paint(1024, (u, v) => { const g = Math.min(1, Math.max(0.04, base + (dirt(u, v) - 0.5) * spread * 2 + (fine(u, v) - 0.5) * spread * 0.5 + scr(u, v) * marks)); return [1, g, 1]; });
  const peel = normals(512, sheet(5, 32, 3, 512), 1.6), rowNoise = Float32Array.from({ length: 1024 }, rnd), brushRow = (v) => rowNoise[Math.floor(v * 1024) % 1024], streak = noise(3, 16);
  const brush = normals(1024, (u, v) => brushRow(v) * 0.8 + streak(u, v) * 0.2, 0.5);
  const speck = random(4), stone = paint(1024, (u, v) => { const r = speck(), n = dirt(u, v), b = r > 0.965 ? 0.55 + speck() * 0.25 : r > 0.8 ? 0.27 : r > 0.45 ? 0.15 : 0.085; return [b * (0.85 + n * 0.25), b * (0.86 + n * 0.25), b * (0.9 + n * 0.25)]; }, true);
  const mdf = paint(512, (u, v) => { const n = cloth(u, v) * 0.5 + cloth(v * 3 % 1, u * 7 % 1) * 0.5, k = 0.72 + n * 0.5; return [0.47 * k, 0.36 * k, 0.245 * k]; }, true);
  const std = (o) => new THREE.MeshStandardMaterial(o), phys = (o) => new THREE.MeshPhysicalMaterial(o), smooth = wear(0.3, 0.16, 0.3), satin = wear(0.42, 0.14, 0.25), dull = wear(0.66, 0.14, 0.12);
  const M = {
    paint: phys({ color: '#c9cdcc', roughnessMap: satin, roughness: 1, normalMap: peel, normalScale: V2(0.1), clearcoat: 0.25, clearcoatRoughness: 0.35 }),
    graphite: phys({ color: '#23272a', roughnessMap: satin, roughness: 1, normalMap: peel, normalScale: V2(0.16), clearcoat: 0.15, clearcoatRoughness: 0.4 }),
    accent: phys({ color: '#0f4350', roughnessMap: satin, roughness: 0.9, normalMap: peel, normalScale: V2(0.1), clearcoat: 0.4, clearcoatRoughness: 0.3 }),
    alu: std({ color: '#b4b8ba', metalness: 1, roughnessMap: satin, roughness: 0.95, normalMap: brush, normalScale: V2(0.22) }),
    plate: std({ color: '#85898b', metalness: 1, roughnessMap: satin, roughness: 1.05, normalMap: brush, normalScale: V2(0.3) }),
    anodised: std({ color: '#181a1d', metalness: 0.7, roughnessMap: dull, roughness: 0.8, normalMap: brush, normalScale: V2(0.12) }),
    steel: std({ color: '#cfd2d4', metalness: 1, roughnessMap: smooth, roughness: 0.62 }),
    chrome: std({ color: '#e2e5e8', metalness: 1, roughness: 0.09 }), carbide: std({ color: '#80858a', metalness: 1, roughness: 0.2 }),
    granite: phys({ map: stone, roughnessMap: smooth, roughness: 0.75, clearcoat: 0.3, clearcoatRoughness: 0.12 }),
    rubber: std({ color: '#101113', roughnessMap: dull, roughness: 1 }), plastic: std({ color: '#26292c', roughnessMap: satin, roughness: 1.1 }),
    backup: std({ map: mdf, roughness: 0.88 }), brass: std({ color: '#b58a3c', metalness: 1, roughness: 0.28 }),
    red: phys({ color: '#a4130e', roughness: 0.32, clearcoat: 0.6 }), yellow: std({ color: '#c79a12', roughnessMap: satin, roughness: 1.1 }),
    blueHose: phys({ color: '#0e3a86', roughness: 0.3, clearcoat: 0.4 }), redHose: phys({ color: '#8c1a17', roughness: 0.3, clearcoat: 0.4 }),
    clear: phys({ color: '#dfeaf0', roughness: 0.06, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, specularIntensity: 1 }),
    tape: phys({ color: '#b8690c', roughness: 0.18, transparent: true, opacity: 0.62, clearcoat: 1, clearcoatRoughness: 0.1 }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.3, 5.7) }), lampGreen: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 3.2, 0.7) }), lampAmber: phys({ color: '#7a4a08', roughness: 0.25 }), lampRed: phys({ color: '#5e0f0c', roughness: 0.25 }),
    edge: std({ color: '#a59a63', roughness: 0.7 }), barrel: std({ color: '#b9754a', metalness: 0.85, roughness: 0.35, side: THREE.DoubleSide }), under: std({ color: '#241609', roughness: 1 }), chip: std({ color: '#ffffff', roughness: 0.5, metalness: 0.3 }), ring: std({ color: '#ffffff', roughness: 0.38 }),
    // building
    wall: std({ color: '#b3b6b3', roughnessMap: dull, roughness: 1.15 }), wallLow: std({ color: '#59696b', roughnessMap: dull, roughness: 0.95 }), concrete: std({ color: '#8d8c87', roughnessMap: dull, roughness: 1.3, bumpMap: dull, bumpScale: 2 }), ceiling: std({ color: '#75797a', roughness: 0.95 }),
    galvanised: std({ color: '#9ea4a6', metalness: 0.9, roughnessMap: satin, roughness: 1.05 }), pipe: std({ color: '#8f1a14', roughness: 0.45 }), carton: std({ color: '#8f6c45', roughnessMap: dull, roughness: 1.25 }), rack: std({ color: '#24425f', roughnessMap: satin, roughness: 1 }), pcbStack: std({ color: '#0d4029', roughness: 0.4 }), wood: std({ map: mdf, roughness: 0.9 }),
    panel: new THREE.MeshBasicMaterial({ color: new THREE.Color(7.4, 7.7, 8) }), sky: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 4.4, 5.4) }),
  };
  M.tiles = { ring: 1 };
  return M;
}

// Collects many shapes and joins them by material, so the computer draws them quickly.
export class Builder {
  constructor() { this.sets = new Map(); }
  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, tile = 24) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.clearGroups(); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
    const p = g.attributes.position, uv = new Float32Array(p.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();   // textures keep their real size on every part
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c); const X = Math.abs(b.x), Y = Math.abs(b.y), Z = Math.abs(b.z);
      for (let k = i; k < i + 3; k++) { const px = p.getX(k), py = p.getY(k), pz = p.getZ(k); uv[k * 2] = (X > Y && X > Z ? pz : px) / tile; uv[k * 2 + 1] = (Y >= X && Y >= Z ? pz : py) / tile; }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (!this.sets.has(mat)) this.sets.set(mat, []); this.sets.get(mat).push(g); return this;
  }
  build() { const out = new THREE.Group(); for (const [mat, list] of this.sets) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = !mat.isMeshBasicMaterial && !mat.transparent; m.receiveShadow = !mat.isMeshBasicMaterial; out.add(m); } return out; }
}
