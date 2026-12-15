/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Ambiances PLUME generees en direct par le telephone (Web Audio) : aucun
 * fichier a telecharger, aucun droit d'auteur, fonctionne hors ligne.
 * Chaque ambiance est un petit graphe de bruits filtres et d'oscillateurs,
 * avec des evenements aleatoires (gouttes, craquements, tonnerre, grillons).
 */

import type { AmbientId } from './soundtrack';

const FADE_S = 1.6;
const NOISE_SECONDS = 4;

type Ctx = AudioContext;
interface Voice { stop: () => void }

function noiseBuffer(ctx: Ctx, kind: 'white' | 'pink' | 'brown'): AudioBuffer {
  const len = ctx.sampleRate * NOISE_SECONDS;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'white') d[i] = w;
    else if (kind === 'pink') {
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
    } else {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.2;
    }
  }
  return buf;
}

class Graph {
  readonly nodes: AudioNode[] = [];
  readonly sources: (AudioScheduledSourceNode)[] = [];
  readonly timers: ReturnType<typeof setInterval>[] = [];
  constructor(readonly ctx: Ctx, readonly out: AudioNode, private buffers: Map<string, AudioBuffer>) {}

  noise(kind: 'white' | 'pink' | 'brown'): AudioBufferSourceNode {
    let buf = this.buffers.get(kind);
    if (!buf) { buf = noiseBuffer(this.ctx, kind); this.buffers.set(kind, buf); }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = Math.random() * (NOISE_SECONDS - 1);
    this.sources.push(src);
    return src;
  }
  filter(type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    this.nodes.push(f);
    return f;
  }
  gain(v: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = v;
    this.nodes.push(g);
    return g;
  }
  osc(type: OscillatorType, freq: number): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.value = freq;
    this.sources.push(o);
    return o;
  }
  /** Oscillation lente d'un parametre (vagues, rafales). */
  lfo(param: AudioParam, rate: number, depth: number) {
    const o = this.osc('sine', rate);
    const g = this.gain(depth);
    o.connect(g).connect(param);
    o.start();
  }
  chain(...nodes: AudioNode[]): AudioNode {
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
    return nodes[nodes.length - 1];
  }
  every(ms: number, fn: () => void) {
    this.timers.push(setInterval(fn, ms));
  }
  /** Bref eclat de bruit (goutte, craquement). */
  burst(kind: 'white' | 'pink' | 'brown', freq: number, peak: number, dur: number, type: BiquadFilterType = 'bandpass') {
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.get(kind) || noiseBuffer(this.ctx, kind);
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.01, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.out);
    src.start(t, Math.random() * (NOISE_SECONDS - 1));
    src.stop(t + dur + 0.05);
  }
  stop() {
    this.timers.forEach(clearInterval);
    for (const s of this.sources) { try { s.stop(); } catch { /* deja arrete */ } }
    for (const n of this.nodes) { try { n.disconnect(); } catch { /* ignore */ } }
  }
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

const BUILDERS: Record<AmbientId, (g: Graph) => void> = {
  rain: (g) => {
    const n = g.noise('pink');
    const bed = g.gain(0.55);
    g.chain(n, g.filter('highpass', 500), g.filter('lowpass', 7000), bed, g.out);
    g.lfo(bed.gain, 0.07, 0.08);
    n.start();
    g.every(90, () => { if (Math.random() < 0.55) g.burst('white', rand(2500, 6000), rand(0.03, 0.09), rand(0.02, 0.05)); });
  },
  storm: (g) => {
    BUILDERS.rain(g);
    const rumble = g.noise('brown');
    const rg = g.gain(0.0001);
    g.chain(rumble, g.filter('lowpass', 140), rg, g.out);
    rumble.start();
    g.every(5000, () => {
      if (Math.random() > 0.45) return;
      const t = g.ctx.currentTime;
      const peak = rand(0.6, 1.1);
      rg.gain.cancelScheduledValues(t);
      rg.gain.setValueAtTime(0.0001, t);
      rg.gain.exponentialRampToValueAtTime(peak, t + rand(0.08, 0.4));
      rg.gain.exponentialRampToValueAtTime(0.0001, t + rand(3, 6));
    });
  },
  wind: (g) => {
    const n = g.noise('brown');
    const bp = g.filter('bandpass', 500, 0.9);
    const amp = g.gain(0.7);
    g.chain(n, bp, amp, g.out);
    g.lfo(bp.frequency, 0.05, 260);
    g.lfo(amp.gain, 0.08, 0.35);
    n.start();
  },
  ocean: (g) => {
    const n = g.noise('brown');
    const lp = g.filter('lowpass', 900);
    const amp = g.gain(0.55);
    g.chain(n, lp, amp, g.out);
    g.lfo(amp.gain, 0.11, 0.45);
    g.lfo(lp.frequency, 0.11, 500);
    const foam = g.noise('pink');
    const fg = g.gain(0.08);
    g.chain(foam, g.filter('highpass', 2500), fg, g.out);
    g.lfo(fg.gain, 0.11, 0.07);
    n.start(); foam.start();
  },
  fire: (g) => {
    const n = g.noise('brown');
    g.chain(n, g.filter('lowpass', 380), g.gain(0.6), g.out);
    n.start();
    g.every(70, () => {
      if (Math.random() < 0.3) g.burst('white', rand(1500, 5000), rand(0.05, 0.25), rand(0.008, 0.03), 'highpass');
    });
  },
  night: (g) => {
    const n = g.noise('brown');
    g.chain(n, g.filter('lowpass', 300), g.gain(0.25), g.out);
    n.start();
    const cricket = g.osc('sine', 4300);
    const cg = g.gain(0);
    g.chain(cricket, cg, g.out);
    cricket.start();
    g.every(1400, () => {
      if (Math.random() < 0.35) return;
      const t0 = g.ctx.currentTime;
      cricket.frequency.setValueAtTime(rand(4000, 4700), t0);
      for (let i = 0; i < 3; i++) {
        const t = t0 + i * 0.09;
        cg.gain.setValueAtTime(0, t);
        cg.gain.linearRampToValueAtTime(0.035, t + 0.015);
        cg.gain.linearRampToValueAtTime(0, t + 0.06);
      }
    });
  },
  tension: (g) => {
    const lp = g.filter('lowpass', 320, 2);
    const amp = g.gain(0.22);
    g.chain(lp, amp, g.out);
    for (const [f, d] of [[55, 0], [55, 6], [82.4, -4], [116.5, 3]]) {
      const o = g.osc('sawtooth', f);
      o.detune.value = d;
      o.connect(lp);
      o.start();
    }
    g.lfo(lp.frequency, 0.04, 180);
    const pulse = g.osc('sine', 41);
    const pg = g.gain(0);
    g.chain(pulse, pg, g.out);
    pulse.start();
    g.every(1700, () => {
      const t = g.ctx.currentTime;
      pg.gain.setValueAtTime(0, t);
      pg.gain.linearRampToValueAtTime(0.35, t + 0.05);
      pg.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    });
  },
  dream: (g) => {
    const CHORDS = [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 392]];
    const lp = g.filter('lowpass', 1800);
    const delay = g.ctx.createDelay(1);
    delay.delayTime.value = 0.42;
    const fb = g.gain(0.35);
    g.nodes.push(delay);
    lp.connect(g.out);
    lp.connect(delay).connect(fb).connect(delay);
    fb.connect(g.out);
    const voices = CHORDS[0].map((f) => {
      const o = g.osc('triangle', f);
      const v = g.gain(0.05);
      o.connect(v).connect(lp);
      o.start();
      return { o, v };
    });
    let step = 0;
    g.every(6000, () => {
      step = (step + 1) % CHORDS.length;
      const t = g.ctx.currentTime;
      voices.forEach(({ o, v }, i) => {
        v.gain.setTargetAtTime(0.012, t, 0.4);
        o.frequency.setTargetAtTime(CHORDS[step][i], t + 0.8, 0.3);
        v.gain.setTargetAtTime(0.05, t + 1.2, 0.8);
      });
    });
  },
};

/** Lecteur d'ambiances : une seule a la fois, fondus entre elles. */
export class AmbientPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private current: { id: AmbientId; voice: Voice; bus: GainNode } | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private volume = 0.7;

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
    if (!Ctor) return null;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  /** Lance une ambiance ; renvoie false si le navigateur bloque le son. */
  async play(id: AmbientId): Promise<boolean> {
    const ctx = this.ensure();
    if (!ctx || !this.master) return false;
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch { /* bloque */ } }
    if (this.current?.id === id) return ctx.state === 'running';
    this.fadeOutCurrent();
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bus.gain.exponentialRampToValueAtTime(1, ctx.currentTime + FADE_S);
    bus.connect(this.master);
    const graph = new Graph(ctx, bus, this.buffers);
    BUILDERS[id](graph);
    this.current = { id, voice: graph, bus };
    return ctx.state === 'running';
  }

  private fadeOutCurrent() {
    const cur = this.current;
    if (!cur || !this.ctx) return;
    const t = this.ctx.currentTime;
    cur.bus.gain.cancelScheduledValues(t);
    cur.bus.gain.setValueAtTime(Math.max(0.0001, cur.bus.gain.value), t);
    cur.bus.gain.exponentialRampToValueAtTime(0.0001, t + FADE_S);
    setTimeout(() => { cur.voice.stop(); try { cur.bus.disconnect(); } catch { /* ignore */ } }, FADE_S * 1000 + 100);
    this.current = null;
  }

  stop() { this.fadeOutCurrent(); }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.25);
  }

  get blocked(): boolean { return this.ctx?.state === 'suspended'; }

  dispose() {
    this.current?.voice.stop();
    this.current = null;
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.master = null;
  }
}
