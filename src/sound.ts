// A low night drone and, on each Tezos block, a distant bell under a roll of thunder.
// Synthesized in the browser; silent until the visitor turns it on.
export function createSound() {
  let ctx: AudioContext | undefined, master: GainNode | undefined, enabled = false;
  let noise: AudioBuffer | undefined;

  function build() {
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    master.connect(comp); comp.connect(ctx.destination);

    // Drone: D minor, open fifths low down, breathing slowly through a low-pass filter.
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 620; filter.Q.value = 0.7;
    const lfo = ctx.createOscillator(), lfoGain = ctx.createGain(); lfo.frequency.value = 0.035; lfoGain.gain.value = 360;
    lfo.connect(lfoGain); lfoGain.connect(filter.frequency); lfo.start();
    const pad = ctx.createGain(); pad.gain.value = 0.05; filter.connect(pad); pad.connect(master);
    for (const [f, detune] of [[36.71, 0], [73.42, -5], [110, 4], [174.61, -7], [220, 6]] as const) {
      for (const type of ['sawtooth', 'triangle'] as const) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.value = f; o.detune.value = type === 'sawtooth' ? detune : -detune;
        g.gain.value = type === 'sawtooth' ? 0.14 : 0.34;
        o.connect(g); g.connect(filter); o.start();
      }
    }

    // Two seconds of brown noise for the thunder.
    const len = ctx.sampleRate * 2;
    noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; data[i] = last * 3.5; }
  }

  async function setEnabled(value: boolean) {
    if (value && !ctx) build();
    if (!ctx || !master) return false;
    if (value) await ctx.resume();
    enabled = value;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(value ? 0.6 : 0, now, value ? 1.2 : 0.15);
    return enabled;
  }

  // A low bell (D4, with an inharmonic overtone) and thunder rolling in a moment later.
  function toll() {
    if (!enabled || !ctx || !master || ctx.state !== 'running') return;
    const c = ctx, out = master, now = c.currentTime;
    for (const [f, peak] of [[293.66, 0.07], [293.66 * 2.76, 0.018], [146.83, 0.04]] as const) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(peak, now + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, now + 3.6);
      o.connect(g); g.connect(out); o.start(now); o.stop(now + 3.7);
      o.onended = () => { o.disconnect(); g.disconnect(); };
    }
    if (!noise) return;
    const src = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain(), t = now + 0.35;
    src.buffer = noise; lp.type = 'lowpass'; lp.frequency.value = 160;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
    src.connect(lp); lp.connect(g); g.connect(out); src.start(t); src.stop(t + 2);
    src.onended = () => { src.disconnect(); lp.disconnect(); g.disconnect(); };
  }

  // Holding the fork: two detuned voices pulling apart, and static, rising with the hold.
  let forkV: { a: OscillatorNode; b: OscillatorNode; src: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode } | undefined;
  function fork(level: number) {
    if (!ctx || !master) return;
    const c = ctx, now = c.currentTime;
    if (!forkV && level > 0.01 && enabled && noise) {
      const a = c.createOscillator(), b = c.createOscillator(), src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      a.type = 'sawtooth'; b.type = 'sawtooth'; a.frequency.value = 73.42; b.frequency.value = 73.42; src.buffer = noise; src.loop = true;
      f.type = 'bandpass'; f.Q.value = 1.4; g.gain.value = 0; a.connect(f); b.connect(f); src.connect(f); f.connect(g); g.connect(master);
      a.start(); b.start(); src.start(); forkV = { a, b, src, f, g };
    }
    if (!forkV) return;
    forkV.g.gain.setTargetAtTime(enabled ? level * 0.16 : 0, now, 0.05);
    forkV.a.detune.setTargetAtTime(-level * 700, now, 0.05); forkV.b.detune.setTargetAtTime(level * 900, now, 0.05);
    forkV.f.frequency.setTargetAtTime(180 + level * 2600, now, 0.05);
    if (level <= 0.01) { const v = forkV; forkV = undefined; v.g.gain.setTargetAtTime(0, now, 0.04); window.setTimeout(() => { for (const n of [v.a, v.b, v.src]) { try { n.stop(); } catch { /* already stopped */ } n.disconnect(); } v.f.disconnect(); v.g.disconnect(); }, 400); }
  }
  // Consensus snaps the chains back together: one bright D major chord.
  function snap() {
    if (!enabled || !ctx || !master || ctx.state !== 'running') return;
    const c = ctx, out = master, now = c.currentTime;
    for (const [f, p] of [[587.33, 0.05], [739.99, 0.04], [880, 0.04], [1174.66, 0.03]] as const) {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(p, now + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
      o.connect(g); g.connect(out); o.start(now); o.stop(now + 2.3); o.onended = () => { o.disconnect(); g.disconnect(); };
    }
  }

  return {
    setEnabled, toll, fork, snap,
    get enabled() { return enabled; },
    suspend() { void ctx?.suspend(); },
    resume() { if (enabled) void ctx?.resume(); },
  };
}
