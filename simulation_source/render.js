// Realistic picture pipeline:
//   one picture = many slightly different renders averaged together (soft shadows, lens blur, motion blur, smooth edges),
//   plus ambient occlusion, floor reflections, glow, film colour and small lens faults.
// While playing it uses one render per picture, so it stays smooth. When paused or saved it uses many.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FLOOR } from './machine.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = `uniform sampler2D tDepth; uniform mat4 uInv; uniform vec2 uSize;
  vec3 place(vec2 uv){ vec4 p = uInv * vec4(vec3(uv, texture2D(tDepth, uv).x) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
  float dither(vec2 p, float s){ return fract(52.9829189 * fract(dot(p + s * 5.588238, vec2(0.06711056, 0.00583715)))); }`;
const pass = (uniforms, fragmentShader, extra = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra }));
const halton = (i, b) => { let f = 1, r = 0; for (i++; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };

export class Picture {
  constructor(renderer, scene, stage) {
    this.r = renderer; this.scene = scene; this.stage = stage; const H = THREE.HalfFloatType, rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: H, ...o });
    this.colour = rt({ samples: 4 }); this.colour.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType); this.ao = rt({ type: THREE.UnsignedByteType }); this.lit = rt(); this.sum = rt(); this.mirror = rt({ samples: 0 });
    const u = () => ({ tDepth: { value: this.colour.depthTexture }, uInv: { value: new THREE.Matrix4() }, uSize: { value: new THREE.Vector2() }, uSeed: { value: 0 } });
    // ambient occlusion: how much of the sky each point can see, at a large and a small scale
    this.aoPass = pass({ ...u(), uScale: { value: 1 } }, `varying vec2 vUv; uniform float uSeed, uScale; ${DEPTH}
      void main(){
        float d = texture2D(tDepth, vUv).x; if (d >= 1.0) { gl_FragColor = vec4(1.0); return; }
        vec3 p = place(vUv); vec2 e = 1.0 / uSize; vec3 r = place(vUv + vec2(e.x, 0.)) - p, l = p - place(vUv - vec2(e.x, 0.)), t = place(vUv + vec2(0., e.y)) - p, b = p - place(vUv - vec2(0., e.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
        float noise = dither(gl_FragCoord.xy, uSeed), z = -p.z, both = 0.0;
        for (int k = 0; k < 2; k++) {
          float R = k == 0 ? clamp(z * 0.11, 0.5, 26.0) : clamp(z * 0.022, 0.12, 5.0), px = R * uScale / z, occ = 0.0;
          for (int i = 0; i < 11; i++) { float a = (float(i) + noise) * 2.39996 + float(k), q = (float(i) + 0.5 + noise * 0.5) / 11.5; vec3 v = place(vUv + vec2(cos(a), sin(a) * uSize.x / uSize.y) * q * px) - p; float m = dot(v, v); occ += max(0.0, dot(v, n) - 0.012 * z * 0.12 - 0.02 * R) / (m + 0.02 * R * R) * R * smoothstep(1.0, 0.25, m / (R * R)); }
          both += occ / 11.0 * (k == 0 ? 0.95 : 0.8);
        }
        gl_FragColor = vec4(vec3(clamp(exp(-both * 1.15), 0.0, 1.0)), 1.0); }`);
    this.mix = pass({ ...u(), tColour: { value: this.colour.texture }, tAO: { value: this.ao.texture }, uWeight: { value: 1 }, uFocus: { value: 0 }, uBlur: { value: 0 }, uFog: { value: 0 } }, `varying vec2 vUv; uniform sampler2D tColour, tAO; uniform float uWeight, uSeed, uFog; ${DEPTH}
      void main(){
        vec4 c = texture2D(tColour, vUv); float z = -place(vUv).z, w = 0.0, ao = 0.0; vec2 e = 1.0 / uSize;
        for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) { vec2 q = vUv + vec2(x, y) * e; float k = exp(-abs(-place(q).z - z) * 18.0 / z); ao += texture2D(tAO, q).x * k; w += k; }
        ao /= max(w, 1e-4); float bright = max(c.r, max(c.g, c.b)); ao = mix(ao, 1.0, smoothstep(1.6, 3.5, bright));
        vec3 tint = clamp(c.rgb / max(bright, 1e-3), 0.0, 1.0); vec3 shade = mix(vec3(ao), pow(vec3(ao), 1.0 - tint * 0.35), 0.8);   // shaded coloured surfaces keep a little of their own colour
        vec3 col = min(c.rgb, vec3(14.0)) * shade; col = mix(col, vec3(0.34, 0.38, 0.40), (1.0 - exp(-max(z - 120.0, 0.0) * uFog)));
        gl_FragColor = vec4(col * uWeight, uWeight); }`);
    // fast lens blur, only used while playing
    this.lens = pass({ ...u(), tColour: { value: null }, uFocus: { value: 10 }, uBlur: { value: 0 } }, `varying vec2 vUv; uniform sampler2D tColour; uniform float uFocus, uBlur, uSeed; ${DEPTH}
      float coc(vec2 q){ float z = min(-place(q).z, 3000.0); return clamp(abs(1.0 - uFocus / z) * uBlur, 0.0, 0.011); }
      void main(){ float own = coc(vUv), z = -place(vUv).z, noise = dither(gl_FragCoord.xy, uSeed); vec3 s = texture2D(tColour, vUv).rgb; float w = 1.0; float R = max(own, uBlur * 0.35);
        for (int i = 0; i < 26; i++) { float r = sqrt((float(i) + noise) / 26.0) * R, a = (float(i) + noise) * 2.39996; vec2 q = vUv + vec2(cos(a), sin(a) * uSize.x / uSize.y) * r; float c = coc(q), zq = -place(q).z, k = smoothstep(r * 0.7, r * 1.1 + 1e-5, zq > z ? min(c, own) : c); s += min(texture2D(tColour, q).rgb, vec3(9.0)) * k; w += k; }
        gl_FragColor = vec4(s / w, 1.0); }`);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.16, 0.65, 1.15);
    this.final = pass({ tColour: { value: null }, toneMappingExposure: { value: 1 }, uTime: { value: 0 }, uGrain: { value: 1 }, uShape: { value: 1 } }, `varying vec2 vUv; uniform sampler2D tColour; uniform float uTime, uGrain, uShape;
      #include <tonemapping_pars_fragment>
      float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){
        vec2 c = vUv - 0.5; float r2 = dot(c, c); vec2 bend = c * (1.0 - 0.022 * uShape * (0.5 - r2));             // slight wide-lens curve
        vec2 split = c * r2 * 0.0042 * uShape; vec3 col = vec3(texture2D(tColour, 0.5 + bend + split).r, texture2D(tColour, 0.5 + bend).g, texture2D(tColour, 0.5 + bend - split).b);
        col *= 1.0 - 0.62 * uShape * smoothstep(0.12, 0.62, r2); col = AgXToneMapping(col);
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = mix(vec3(l), col, 1.22); col = pow(max(col, 0.0), vec3(1.26)) * 1.13; col += vec3(-0.004, 0.0, 0.006) * (1.0 - l);   // film contrast, cooler shadows
        col = sRGBTransferOETF(vec4(clamp(col, 0.0, 1.0), 1.0)).rgb; float g = hash(gl_FragCoord.xy + fract(uTime * 7.13) * 611.0) + hash(gl_FragCoord.xy * 1.31 + fract(uTime * 3.77) * 419.0) - 1.0;
        gl_FragColor = vec4(col + g * 0.014 * uGrain * (1.0 - 0.6 * l), 1.0); }`);
    this.eye = new THREE.PerspectiveCamera(); this.w = this.h = 0;
  }
  setSize(w, h) { if (w === this.w && h === this.h) return; this.w = w; this.h = h; for (const t of [this.colour, this.ao, this.lit, this.sum]) t.setSize(w, h); this.mirror.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.bloom.setSize(w, h); for (const p of [this.aoPass, this.mix, this.lens]) p.material.uniforms.uSize.value.set(w, h); }

  // asks the graphics card to prepare every effect in the background, before the first picture
  async warm() {
    const b = this.bloom, make = (list) => { const g = new THREE.Group(); for (const m of list) g.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); return this.r.compileAsync(g, this.eye); };
    this.r.setRenderTarget(this.lit); const inner = make([this.aoPass.material, this.mix.material, this.lens.material, b.materialHighPassFilter, ...b.separableBlurMaterials, b.compositeMaterial, b.blendMaterial]); this.r.setRenderTarget(null); await Promise.all([inner, make([this.final.material])]);
  }

  // floor reflection: look at the scene from below the floor
  reflect(camera, seed) {
    const { mirror, floor } = this.stage.hall, e = this.eye, on = camera.position.distanceTo(this.focus) > 45; mirror.uOn.value = on ? 1 : 0; mirror.uSeed.value = seed; if (!on) return;
    e.copy(camera, false); const dir = camera.getWorldDirection(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion), y = 2 * FLOOR - camera.position.y;
    e.position.set(camera.position.x, y, camera.position.z); e.up.set(up.x, -up.y, up.z); e.lookAt(e.position.x + dir.x, y - dir.y, e.position.z + dir.z); e.updateMatrixWorld(); e.projectionMatrix.copy(camera.projectionMatrix);
    mirror.uMirror.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(e.projectionMatrix).multiply(e.matrixWorldInverse);
    const auto = this.r.shadowMap.autoUpdate; floor.visible = false; mirror.tMirror.value = null; this.r.shadowMap.autoUpdate = false; this.r.setRenderTarget(this.mirror); this.r.clear(); this.r.render(this.scene, e); this.r.shadowMap.autoUpdate = auto; floor.visible = true; mirror.tMirror.value = this.mirror.texture;
  }

  // setup(i, n) places everything for one of the n renders and returns { camera, focus, lens }
  // from/to: do only some of the n renders now, so the website can spread one picture over many frames
  draw(setup, n, time, view = null, shape = 1, from = 0, to = n) {
    const r = this.r; for (let i = from; i < to; i++) {
      const { camera, focus, lens } = setup(i, n); this.focus = focus; const dist = camera.position.distanceTo(focus);
      if (n > 1) {                               // move inside the lens and inside the pixel
        const a = halton(i, 2) * 6.2832, q = Math.sqrt(halton(i, 3)) * lens * dist * 0.5, right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
        camera.position.addScaledVector(right, Math.cos(a) * q).addScaledVector(up, Math.sin(a) * q); camera.lookAt(focus); camera.setViewOffset(this.w, this.h, halton(i, 5) - 0.5, halton(i, 7) - 0.5, this.w, this.h);
      } else camera.clearViewOffset();
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      if (this.stage.hall && !this.stage.noMirror) this.reflect(camera, i);
      r.setRenderTarget(this.colour); r.clear(); r.render(this.scene, camera);
      for (const p of [this.aoPass, this.mix, this.lens]) { p.material.uniforms.uInv.value.copy(camera.projectionMatrixInverse); p.material.uniforms.uSeed.value = i; }
      this.aoPass.material.uniforms.uScale.value = camera.projectionMatrix.elements[0] * 0.5; r.setRenderTarget(this.ao); this.aoPass.render(r);
      const m = this.mix.material; m.uniforms.uWeight.value = 1 / n; m.uniforms.uFog.value = 0.00022; m.blending = i ? THREE.CustomBlending : THREE.NoBlending; m.blendSrc = m.blendDst = THREE.OneFactor; m.blendEquation = THREE.AddEquation; r.autoClear = false; r.setRenderTarget(this.sum); this.mix.render(r); r.autoClear = true;
      if (i === n - 1) { let out = this.sum; if (n === 1 && lens > 0.004) { const u = this.lens.material.uniforms; u.tColour.value = this.sum.texture; u.uFocus.value = dist; u.uBlur.value = lens * 0.42; r.setRenderTarget(this.lit); this.lens.render(r); out = this.lit; }
        r.autoClear = false; this.bloom.renderToScreen = false; this.bloom.render(r, null, out, 0, false); r.autoClear = true;
        const u = this.final.material.uniforms; u.tColour.value = out.texture; u.uTime.value = time; u.uShape.value = shape; u.toneMappingExposure.value = this.stage.exposure; camera.clearViewOffset();
        r.setRenderTarget(null); if (view) { r.setViewport(...view); r.setScissor(...view); r.setScissorTest(true); r.autoClear = false; this.final.render(r); r.autoClear = true; r.setScissorTest(false); } else { r.setViewport(0, 0, this.w / r.getPixelRatio(), this.h / r.getPixelRatio()); this.final.render(r); } }
    }
  }
}
