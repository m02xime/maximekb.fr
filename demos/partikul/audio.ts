/**
 * Moteur audio navigateur : morceau généré en Web Audio (kick, basse, nappe, charley, montée, drop)
 * ou fichier local de l'utilisateur, le tout analysé par un AnalyserNode. Rien ne passe par le réseau.
 *
 * Graphe : sources → bus → analyser (avant le volume : les visuels ne dépendent pas du volume)
 *                     bus → master (volume) → compresseur → sortie
 */

import { SONG, barSeconds } from "./analysis";

type Chord = { root: number; notes: readonly number[] };
/** La mineur – Fa – Do – Sol. */
const CHORDS: readonly Chord[] = [
  { root: 55, notes: [220, 261.63, 329.63] },
  { root: 43.65, notes: [174.61, 220, 261.63] },
  { root: 65.41, notes: [196, 261.63, 329.63] },
  { root: 49, notes: [196, 246.94, 293.66] },
];

class Sequencer {
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = SONG.startBar * SONG.stepsPerBar;
  private next = 0;
  private readonly noise: AudioBuffer;

  constructor(
    private readonly ctx: AudioContext,
    private readonly out: AudioNode,
  ) {
    const len = ctx.sampleRate; // 1 s de bruit blanc, réutilisé par toutes les percussions
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  get running() {
    return this.timer !== null;
  }

  start() {
    if (this.timer !== null) return;
    this.step = SONG.startBar * SONG.stepsPerBar;
    this.next = this.ctx.currentTime + 0.06;
    this.timer = setInterval(() => this.tick(), 25);
  }

  stop() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  private tick() {
    const now = this.ctx.currentTime;
    if (this.next < now - 0.2) this.next = now + 0.05; // rattrapage après une mise en veille
    const sixteenth = barSeconds() / SONG.stepsPerBar;
    while (this.next < now + 0.12) {
      this.schedule(this.step, this.next);
      this.next += sixteenth;
      this.step++;
    }
  }

  private schedule(step: number, time: number) {
    const bar = Math.floor(step / SONG.stepsPerBar);
    const s = step % SONG.stepsPerBar;
    const cb = bar % SONG.barsPerCycle;
    const build = cb >= SONG.buildFrom;
    const hot = cb < 8;
    const chord = CHORDS[bar % CHORDS.length];
    const barDur = barSeconds();

    if (s === 0) this.pad(chord, time, barDur, build ? (cb - SONG.buildFrom) / 4 : -1);
    if (s === 0 && cb === 0) this.crash(time);
    if (s === 0 && cb === SONG.buildFrom) this.riser(time, (SONG.barsPerCycle - SONG.buildFrom) * barDur);

    if (!build) {
      if (s % 4 === 0) this.kick(time);
      if (s % 4 === 2) this.bass(chord.root, time, 0.22);
      if (hot && s % 4 === 3) this.bass(chord.root * 2, time, 0.1);
      if (s % 4 === 2) this.hat(time, 0.09);
      else if (hot && s % 2 === 1) this.hat(time, 0.035);
    } else {
      const progress = (cb - SONG.buildFrom + s / SONG.stepsPerBar) / (SONG.barsPerCycle - SONG.buildFrom);
      const every = cb === SONG.buildFrom ? 4 : cb === SONG.buildFrom + 1 ? 2 : 1;
      const lastGap = cb === SONG.barsPerCycle - 1 && s >= 12; // silence juste avant le drop
      if (s % every === 0 && !lastGap) this.snare(time, 0.05 + 0.2 * progress);
    }
  }

  private env(time: number, peak: number, attack: number, decay: number) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(peak, time + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);
    return g;
  }

  private noiseSource(time: number, dur: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.start(time, Math.random() * 0.5);
    src.stop(time + dur);
    return src;
  }

  private kick(time: number) {
    const osc = this.ctx.createOscillator();
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
    const g = this.env(time, 0.95, 0.004, 0.4);
    osc.connect(g).connect(this.out);
    osc.start(time);
    osc.stop(time + 0.45);
  }

  private bass(freq: number, time: number, level: number) {
    const osc = this.ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(freq, time);
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 6;
    f.frequency.setValueAtTime(900, time);
    f.frequency.exponentialRampToValueAtTime(160, time + 0.18);
    const g = this.env(time, level, 0.005, 0.22);
    osc.connect(f).connect(g).connect(this.out);
    osc.start(time);
    osc.stop(time + 0.3);
  }

  /** `open` ∈ [0,1] pendant la montée (le filtre s'ouvre), -1 sinon. */
  private pad(chord: Chord, time: number, dur: number, open: number) {
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 2;
    if (open < 0) f.frequency.setValueAtTime(900, time);
    else {
      f.frequency.setValueAtTime(700 + 3000 * open, time);
      f.frequency.exponentialRampToValueAtTime(700 + 3000 * Math.min(1, open + 0.25), time + dur);
    }
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.05, time + 0.35);
    g.gain.setValueAtTime(0.05, time + dur - 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.15);
    f.connect(g).connect(this.out);
    for (const n of chord.notes) {
      for (const detune of [-7, 7]) {
        const osc = this.ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(n, time);
        osc.detune.setValueAtTime(detune, time);
        osc.connect(f);
        osc.start(time);
        osc.stop(time + dur + 0.2);
      }
    }
  }

  private hat(time: number, level: number) {
    const f = this.ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 7000;
    const g = this.env(time, level, 0.002, 0.05);
    this.noiseSource(time, 0.08).connect(f).connect(g).connect(this.out);
  }

  private snare(time: number, level: number) {
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 1800;
    f.Q.value = 0.8;
    const g = this.env(time, level, 0.002, 0.12);
    this.noiseSource(time, 0.16).connect(f).connect(g).connect(this.out);
  }

  private riser(time: number, dur: number) {
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 3;
    f.frequency.setValueAtTime(300, time);
    f.frequency.exponentialRampToValueAtTime(7000, time + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.16, time + dur - 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    this.noiseSource(time, dur).connect(f).connect(g).connect(this.out);
  }

  private crash(time: number) {
    const f = this.ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 3500;
    const g = this.env(time, 0.22, 0.003, 1.8);
    this.noiseSource(time, 2).connect(f).connect(g).connect(this.out);
  }
}

type Media = { el: HTMLAudioElement; src: MediaElementAudioSourceNode; url: string; onError: () => void };

export class AudioEngine {
  readonly ctx: AudioContext;
  private readonly bus: GainNode;
  private readonly master: GainNode;
  private readonly analyser: AnalyserNode;
  private readonly freq: Uint8Array<ArrayBuffer>;
  private readonly seq: Sequencer;
  private media: Media | null = null;
  private disposed = false;

  constructor(volume: number) {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new Error("Web Audio unavailable");
    this.ctx = new Ctor();
    this.bus = this.ctx.createGain();
    this.master = this.ctx.createGain();
    this.master.gain.value = volume;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.55;
    const comp = this.ctx.createDynamicsCompressor();
    this.bus.connect(this.analyser);
    this.bus.connect(this.master).connect(comp).connect(this.ctx.destination);
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);
    this.seq = new Sequencer(this.ctx, this.bus);
  }

  get sampleRate() {
    return this.ctx.sampleRate;
  }

  get hasFile() {
    return this.media !== null;
  }

  /** Spectre courant (0..255 par case), réutilise le même tableau. */
  frequencies(): Uint8Array<ArrayBuffer> {
    this.analyser.getByteFrequencyData(this.freq);
    return this.freq;
  }

  setVolume(v: number) {
    this.master.gain.setTargetAtTime(Math.max(0, Math.min(1, v)), this.ctx.currentTime, 0.03);
  }

  async on() {
    await this.ctx.resume();
    if (this.media) await this.media.el.play();
    else this.seq.start();
  }

  async off() {
    this.media?.el.pause();
    await this.ctx.suspend();
  }

  /** Lit un fichier local (object URL, rien n'est envoyé). Remplace le morceau généré. */
  async playFile(file: File, onError: () => void) {
    this.dropMedia();
    this.seq.stop();
    const url = URL.createObjectURL(file);
    const el = new Audio();
    el.loop = true;
    el.preload = "auto";
    el.addEventListener("error", onError, { once: true });
    el.src = url;
    const src = this.ctx.createMediaElementSource(el);
    src.connect(this.bus);
    this.media = { el, src, url, onError };
    await this.ctx.resume();
    await el.play();
  }

  /** Revient au morceau généré. */
  useSynth() {
    this.dropMedia();
    if (this.ctx.state === "running") this.seq.start();
  }

  private dropMedia() {
    const m = this.media;
    if (!m) return;
    this.media = null;
    m.el.removeEventListener("error", m.onError);
    m.el.pause();
    m.el.removeAttribute("src");
    m.el.load();
    m.src.disconnect();
    URL.revokeObjectURL(m.url);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.seq.stop();
    this.dropMedia();
    this.ctx.close().catch(() => {});
  }
}
