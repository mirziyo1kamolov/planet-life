/**
 * SpaceAudio — zero-asset audio engine.
 *
 * Instead of shipping audio files we synthesise everything with the Web Audio
 * API: a slow evolving ambient pad for space, plus short UI blips for hover,
 * click and planet focus events.
 */
export class SpaceAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private padGain: GainNode | null = null;
  private nodes: OscillatorNode[] = [];
  private volume = 0.45;
  private muted = false;
  private started = false;

  private ensure() {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  /** Cinematic ambient drone: stacked detuned sines through a slow filter. */
  startAmbient() {
    if (this.started) return;
    const ctx = this.ensure();
    this.started = true;

    const pad = ctx.createGain();
    pad.gain.value = 0;
    pad.connect(this.master!);
    this.padGain = pad;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 620;
    filter.Q.value = 0.6;
    filter.connect(pad);

    // Root chord (A minor add9) an octave down — a warm space bed.
    for (const freq of [55, 82.4, 110, 164.8, 220, 246.9]) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = 0.12;
      // Slow LFO breathing so the pad never feels static
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.04 + Math.random() * 0.08;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.07;
      lfo.connect(lfoGain).connect(g.gain);
      osc.connect(g).connect(filter);
      osc.start();
      lfo.start();
      this.nodes.push(osc, lfo);
    }

    // Distant shimmer sweep
    const shimmer = ctx.createOscillator();
    shimmer.type = "triangle";
    shimmer.frequency.value = 880;
    const shGain = ctx.createGain();
    shGain.gain.value = 0.012;
    shimmer.connect(shGain).connect(pad);
    shimmer.start();
    this.nodes.push(shimmer);

    pad.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 6);
  }

  private blip(freq: number, duration: number, type: OscillatorType, gainValue: number) {
    if (this.muted) return;
    const ctx = this.ensure();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.6, ctx.currentTime + duration);
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(gainValue, ctx.currentTime + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(g).connect(this.master!);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.05);
  }

  hover() {
    this.blip(1180, 0.09, "sine", 0.05);
  }

  click() {
    this.blip(660, 0.2, "triangle", 0.12);
  }

  /** Deep sub "arrival" tone used when the camera locks onto a body. */
  focus() {
    this.blip(180, 0.9, "sine", 0.16);
    this.blip(360, 0.5, "sine", 0.06);
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master && !this.muted) this.master.gain.value = v;
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : this.volume;
  }

  dispose() {
    this.nodes.forEach((n) => {
      try {
        n.stop();
      } catch {
        /* already stopped */
      }
    });
    this.nodes = [];
    void this.ctx?.close();
    this.ctx = null;
    this.started = false;
  }
}
