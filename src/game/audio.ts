// Procedural Web Audio sound effects + the "Huss Huss Huss" chant.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let enabled = true;
let voice = true;

export function initAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* no audio */ }
}

export function setAudio(on: boolean, voiceOn: boolean) {
  enabled = on;
  voice = voiceOn;
  if (master) master.gain.value = on ? 0.55 : 0;
  if (!on && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

function ok() { return enabled && ctx && master && noise; }

function env(g: GainNode, t: number, a: number, peak: number, hold: number, r: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setValueAtTime(peak, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
}

function noiseSrc(t: number, dur: number) {
  const s = ctx!.createBufferSource();
  s.buffer = noise!;
  s.loop = true;
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.05);
  return s;
}

/** One shouted "HUSS" syllable from a small crowd. */
function huss(t: number, pitch: number, vol: number) {
  const c = ctx!;
  const out = c.createGain();
  out.gain.value = vol;
  out.connect(master!);

  // "H" – breathy onset
  const h = noiseSrc(t, 0.08);
  const hf = c.createBiquadFilter();
  hf.type = 'bandpass'; hf.frequency.value = 1400; hf.Q.value = 0.8;
  const hg = c.createGain();
  env(hg, t, 0.01, 0.35, 0.03, 0.04);
  h.connect(hf).connect(hg).connect(out);

  // "UH" vowel – sawtooth crowd through formant filters
  const vg = c.createGain();
  env(vg, t + 0.035, 0.025, 0.5, 0.1, 0.06);
  const formants: [number, number, number][] = [[680, 7, 1], [1200, 9, 0.55], [2550, 12, 0.22]];
  for (const [f, q, g] of formants) {
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
    const gg = c.createGain(); gg.gain.value = g * 3;
    vg.connect(bp).connect(gg).connect(out);
  }
  for (let i = 0; i < 6; i++) {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    const p = pitch * (i < 2 ? 0.5 : 1) * (1 + (Math.random() - 0.5) * 0.09);
    o.frequency.setValueAtTime(p * 1.08, t + 0.03);
    o.frequency.exponentialRampToValueAtTime(p * 0.9, t + 0.22);
    o.connect(vg);
    o.start(t + 0.03 + Math.random() * 0.015);
    o.stop(t + 0.3);
  }

  // "SS" – hiss tail
  const s = noiseSrc(t + 0.17, 0.3);
  const sf = c.createBiquadFilter();
  sf.type = 'highpass'; sf.frequency.value = 4300;
  const sp = c.createBiquadFilter();
  sp.type = 'peaking'; sp.frequency.value = 6500; sp.gain.value = 8;
  const sg = c.createGain();
  env(sg, t + 0.17, 0.03, 0.5, 0.12, 0.1);
  s.connect(sf).connect(sp).connect(sg).connect(out);
}

export function chant(times = 3) {
  if (!ok()) return;
  const t = ctx!.currentTime + 0.05;
  for (let i = 0; i < times; i++) huss(t + i * 0.4, i === times - 1 ? 150 : 130, i === times - 1 ? 1 : 0.85);
  if (voice && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(Array(times).fill('Huss!').join(' '));
      u.rate = 1.25; u.pitch = 0.4; u.volume = 0.9;
      window.speechSynthesis.speak(u);
    } catch { /* ignore */ }
  }
}

export function hussOnce() {
  if (!ok()) return;
  huss(ctx!.currentTime + 0.02, 140, 0.8);
}

function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
  if (!ok()) return;
  const c = ctx!;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = c.createGain();
  env(g, t, 0.005, vol, dur * 0.3, dur * 0.7);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export function whoosh(strong = 1) {
  if (!ok()) return;
  const c = ctx!;
  const t = c.currentTime;
  const s = noiseSrc(t, 0.35);
  const f = c.createBiquadFilter();
  f.type = 'bandpass'; f.Q.value = 1.2;
  f.frequency.setValueAtTime(350, t);
  f.frequency.exponentialRampToValueAtTime(2600, t + 0.12);
  f.frequency.exponentialRampToValueAtTime(600, t + 0.32);
  const g = c.createGain();
  env(g, t, 0.03, 0.55 * strong, 0.08, 0.22);
  s.connect(f).connect(g).connect(master!);
}

function ankleBreakSfx() {
  if (!ok()) return;
  const c = ctx!;
  const t = c.currentTime;
  // 1. Court sneaker screech / skid
  const sq = c.createOscillator();
  sq.type = 'sawtooth';
  sq.frequency.setValueAtTime(1950, t);
  sq.frequency.exponentialRampToValueAtTime(2900, t + 0.06);
  sq.frequency.exponentialRampToValueAtTime(1350, t + 0.14);
  const sf = c.createBiquadFilter();
  sf.type = 'bandpass'; sf.frequency.value = 2300; sf.Q.value = 6;
  const sg = c.createGain();
  env(sg, t, 0.008, 0.28, 0.05, 0.08);
  sq.connect(sf).connect(sg).connect(master!);
  sq.start(t); sq.stop(t + 0.18);

  // 2. Crisp ankle SNAP / crack
  const cr = noiseSrc(t + 0.045, 0.07);
  const cf = c.createBiquadFilter();
  cf.type = 'bandpass'; cf.frequency.value = 1750; cf.Q.value = 2.4;
  const cg = c.createGain();
  env(cg, t + 0.045, 0.003, 0.85, 0.015, 0.05);
  cr.connect(cf).connect(cg).connect(master!);
  tone('triangle', 260, 75, 0.09, 0.35, 0.045);

  // 3. Hype crowd "OHHH!" + slick brass/synth stinger
  const og = c.createGain();
  env(og, t + 0.08, 0.04, 0.32, 0.18, 0.26);
  for (const [f, q, g] of [[440, 6, 1], [860, 8, 0.65], [2200, 10, 0.2]] as [number, number, number][]) {
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
    const gg = c.createGain(); gg.gain.value = g * 2.2;
    og.connect(bp).connect(gg).connect(master!);
  }
  for (let i = 0; i < 5; i++) {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    const p = 165 * (1 + (Math.random() - 0.5) * 0.12);
    o.frequency.setValueAtTime(p * 1.12, t + 0.08);
    o.frequency.exponentialRampToValueAtTime(p * 0.86, t + 0.52);
    o.connect(og);
    o.start(t + 0.08); o.stop(t + 0.58);
  }
  // Hype rising chime
  tone('triangle', 587, 587, 0.11, 0.18, 0.07);
  tone('triangle', 880, 880, 0.22, 0.2, 0.14);
}

export const sfx = {
  coin: () => { tone('square', 988, 988, 0.07, 0.12); tone('square', 1319, 1319, 0.18, 0.12, 0.07); },
  jump: () => tone('sine', 280, 620, 0.12, 0.18),
  djump: () => { tone('sine', 420, 960, 0.14, 0.18); whoosh(0.45); },
  beep: (hi = false) => tone('sine', hi ? 1046 : 660, hi ? 1046 : 660, hi ? 0.35 : 0.14, 0.22),
  tag: () => { tone('sawtooth', 520, 140, 0.25, 0.18); hussOnce(); },
  tagged: () => { tone('sawtooth', 300, 60, 0.6, 0.25); tone('square', 150, 50, 0.6, 0.12); },
  safe: () => { [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f, 0.15, 0.2, i * 0.08)); },
  launch: () => { tone('sine', 160, 980, 0.36, 0.26); tone('triangle', 330, 1320, 0.28, 0.16, 0.04); whoosh(1.0); },
  slam: () => { tone('sine', 140, 32, 0.35, 0.38); tone('sawtooth', 95, 35, 0.26, 0.22); whoosh(0.9); },
  invis: () => { tone('sine', 1100, 240, 0.48, 0.16); tone('triangle', 660, 1320, 0.32, 0.12, 0.05); whoosh(0.6); },
  decoy: () => { tone('square', 440, 880, 0.12, 0.14); tone('triangle', 660, 1180, 0.18, 0.14, 0.06); },
  decoyPop: () => { tone('sawtooth', 1400, 180, 0.28, 0.22); tone('square', 920, 260, 0.22, 0.16, 0.03); whoosh(1.0); },
  shock: () => { tone('sine', 130, 28, 0.55, 0.42); tone('sawtooth', 160, 38, 0.5, 0.28); whoosh(1.3); },
  impulse: (pull = false) => {
    tone('sine', pull ? 720 : 180, pull ? 160 : 760, 0.28, 0.28);
    tone('triangle', pull ? 440 : 280, pull ? 140 : 940, 0.22, 0.18, 0.03);
    whoosh(1.1);
  },
  ankleBreak: ankleBreakSfx,
  levelUp: () => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone('square', f, f, 0.18, 0.12, i * 0.1)); },
  champion: () => {
    [523, 659, 784, 1046, 784, 1046, 1318, 1568].forEach((f, i) => tone('triangle', f, f, 0.24, 0.2, i * 0.09));
    [261, 329, 392, 523].forEach((f, i) => tone('sawtooth', f, f, 0.35, 0.12, i * 0.18));
  },
  dunk: () => { tone('sine', 240, 55, 0.3, 0.4); tone('square', 880, 440, 0.12, 0.12, 0.02); whoosh(0.9); },
  chrono: () => { tone('sine', 1500, 300, 0.55, 0.2); tone('triangle', 900, 180, 0.5, 0.16, 0.05); tone('sine', 2200, 2200, 0.08, 0.1, 0.02); whoosh(1.1); },
  windup: () => { tone('sawtooth', 95, 230, 0.36, 0.18); tone('sine', 180, 420, 0.32, 0.14); },
  swat: () => { tone('sawtooth', 260, 58, 0.28, 0.32); whoosh(1.45); },
  step: () => { tone('sine', 78, 26, 0.22, 0.22); },
  chain: () => { tone('square', 640, 310, 0.18, 0.14); tone('sawtooth', 980, 480, 0.22, 0.12, 0.05); },
  chainSnap: () => { tone('triangle', 880, 1760, 0.14, 0.2); tone('square', 1320, 660, 0.1, 0.14, 0.03); whoosh(0.6); },
  heal: () => { [523, 659, 784, 1046, 1319].forEach((f, i) => tone('triangle', f, f * 1.02, 0.18, 0.18, i * 0.065)); },
  buy: () => { tone('square', 784, 784, 0.08, 0.12); tone('square', 1175, 1175, 0.2, 0.12, 0.08); },
};
