// Machine sounds for the website, made in the browser, so no sound files are needed.
// As loud as possible without distortion: everything goes through a limiter just below full volume.
export function createSound() {
  const a = new AudioContext(), gate = a.createGain(), press = a.createDynamicsCompressor(), boost = a.createGain(), clip = a.createWaveShaper(), t = () => a.currentTime;
  press.threshold.value = -20; press.ratio.value = 12; press.knee.value = 6; press.attack.value = 0.004; press.release.value = 0.14; boost.gain.value = 1.5;
  clip.curve = Float32Array.from({ length: 2049 }, (_, i) => 0.97 * Math.tanh((i / 1024 - 1) * 1.25)); gate.gain.value = 0; gate.connect(press).connect(boost).connect(clip).connect(a.destination);
  const buffer = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = buffer.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const gain = (v, to = gate) => { const g = a.createGain(); g.gain.value = v; g.connect(to); return g; }, filter = (type, hz, q, to) => { const f = a.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(to); return f; };
  const noise = (to, stop) => { const n = a.createBufferSource(); n.buffer = buffer; n.loop = true; n.connect(to); n.start(t(), Math.random()); if (stop) n.stop(stop); return n; }, tone = (type, hz, to, stop) => { const o = a.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(to); o.start(); if (stop) o.stop(stop); return o; };

  // sounds that run all the time and change with the machine
  const hall = gain(0.22); noise(filter('lowpass', 210, 0.4, hall)); tone('sine', 50, gain(0.25, hall)); tone('sine', 100.5, gain(0.16, hall));
  const spindle = gain(0), whine = [[445, 'sawtooth', 0.1], [890, 'triangle', 0.3], [1783, 'triangle', 0.13], [2670, 'sine', 0.07]].map(([hz, type, v]) => [tone(type, hz, gain(v, filter('lowpass', 3600, 0.3, spindle))), hz]);
  const servo = gain(0), servoFilter = filter('lowpass', 900, 2, servo), motor = tone('sawtooth', 90, servoFilter); noise(gain(0.25, servoFilter));
  const cut = gain(0); noise(filter('bandpass', 3100, 0.8, gain(1.6, cut))); tone('sawtooth', 232, filter('lowpass', 1300, 1, gain(0.4, cut)));

  const env = (v, attack, length, to = gate) => { const g = gain(0, to), n = t(); g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(v, n + attack); g.gain.exponentialRampToValueAtTime(0.0001, n + length); return g; };
  const play = {
    hit(pan = 0) { const p = a.createStereoPanner(); p.pan.value = pan; p.connect(gate); const end = t() + 0.3; noise(filter('highpass', 1700, 0.5, env(0.75, 0.002, 0.11, p)), end); const o = tone('sine', 170, env(1, 0.002, 0.16, p), end); o.frequency.exponentialRampToValueAtTime(55, t() + 0.14); },
    whoosh() { const f = filter('bandpass', 260, 1.1, env(1.3, 0.35, 1.2)); f.frequency.exponentialRampToValueAtTime(1700, t() + 0.55); f.frequency.exponentialRampToValueAtTime(240, t() + 1.2); noise(f, t() + 1.25); },
    good() { [659, 880, 1319].forEach((hz, i) => setTimeout(() => { const g = env(0.5, 0.008, 0.9); tone('triangle', hz, g, t() + 1); tone('sine', hz * 2, gain(0.3, g), t() + 1); }, i * 120)); },
    late() { [0, 260].forEach((ms) => setTimeout(() => { const f = filter('lowpass', 900, 1, env(0.7, 0.01, 0.24)); tone('sawtooth', 196, f, t() + 0.3); tone('sawtooth', 147, f, t() + 0.3); }, ms)); },
    tick(hz = 1100) { tone('triangle', hz, env(0.45, 0.002, 0.06), t() + 0.08); },
  };
  const last = {}, limit = { hit: 0.05, tick: 0.045, whoosh: 0.6, good: 0.5, late: 0.5 }; let muted = false, active = false;
  return {
    context: a, output: clip, get muted() { return muted; }, set muted(v) { muted = v; }, resume: () => a.resume(),
    play(name, ...x) { if (muted || !active || a.state !== 'running' || t() - (last[name] ?? -9) < limit[name]) return; last[name] = t(); play[name](...x); },
    update({ on, spin = 0, speed = 0, cutting = 0 }) {            // speed in mm of travel for each second on screen
      active = on; const n = t(), go = Math.min(1, speed / 70); gate.gain.setTargetAtTime(on && !muted ? 1 : 0, n, on && !muted ? 0.05 : 0.09); spindle.gain.setTargetAtTime(spin * (0.42 + cutting * 0.25), n, 0.08); whine.forEach(([o, hz]) => o.frequency.setTargetAtTime(hz * (1 - cutting * 0.09), n, 0.025));
      servo.gain.setTargetAtTime(go * 0.5, n, 0.03); motor.frequency.setTargetAtTime(80 + Math.min(260, speed * 1.7), n, 0.04); servoFilter.frequency.setTargetAtTime(500 + Math.min(1800, speed * 9), n, 0.04); cut.gain.setTargetAtTime(cutting * 0.85, n, 0.012);
    },
  };
}
