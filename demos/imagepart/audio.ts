/**
 * Son navigateur : un battement de cœur généré en Web Audio (« lub-dub »), ou un fichier audio local
 * lu par object URL (rien n'est envoyé). Le tout passe par un AnalyserNode pour détecter les temps forts.
 *
 * Graphe : sources → bus → analyser
 *                     bus → master → sortie
 */

const BEAT_PERIOD = 0.8; // 75 battements par minute

class Heartbeat {
  private timer: ReturnType<typeof setInterval> | null = null;
  private next = 0;
  private readonly noise: AudioBuffer;

  constructor(
    private readonly ctx: AudioContext,
    private readonly out: AudioNode,
  ) {
    const len = Math.floor(ctx.sampleRate * 0.2);
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  start() {
    if (this.timer !== null) return;
    this.next = this.ctx.currentTime + 0.06;
    this.timer = setInterval(() => this.tick(), 30);
  }

  stop() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  private tick() {
    const now = this.ctx.currentTime;
    if (this.next < now - 0.2) this.next = now + 0.05; // rattrapage après une mise en veille
    while (this.next < now + 0.15) {
      this.thump(this.next, 62, 0.9);
      this.thump(this.next + 0.24, 52, 0.55);
      this.next += BEAT_PERIOD;
    }
  }

  /** Un coup sourd : sinus qui glisse vers le grave + un souffle filtré. */
  private thump(time: number, freq: number, level: number) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * 1.8, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.06);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(level, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.28);
    osc.connect(g).connect(this.out);
    osc.start(time);
    osc.stop(time + 0.3);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };

    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 180;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(level * 0.5, time);
    ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
    src.connect(lp).connect(ng).connect(this.out);
    src.start(time);
    src.stop(time + 0.15);
    src.onended = () => {
      src.disconnect();
      lp.disconnect();
      ng.disconnect();
    };
  }
}

type Media = { el: HTMLAudioElement; src: MediaElementAudioSourceNode; url: string; onError: () => void };

export class AudioEngine {
  private readonly ctx: AudioContext;
  private readonly bus: GainNode;
  private readonly analyser: AnalyserNode;
  private readonly heart: Heartbeat;
  private readonly freq: Uint8Array<ArrayBuffer>;
  private media: Media | null = null;
  private disposed = false;

  /** null si Web Audio est indisponible. */
  static create(): AudioEngine | null {
    if (typeof window === "undefined") return null;
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      return new AudioEngine(new Ctor());
    } catch {
      return null;
    }
  }

  private constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.35;
    const master = ctx.createGain();
    master.gain.value = 0.8;
    this.bus.connect(this.analyser);
    this.bus.connect(master).connect(ctx.destination);
    this.heart = new Heartbeat(ctx, this.bus);
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);
  }

  get sampleRate() {
    return this.ctx.sampleRate;
  }

  frequencies(): Uint8Array<ArrayBuffer> {
    this.analyser.getByteFrequencyData(this.freq);
    return this.freq;
  }

  /** Reprend la lecture (battement ou fichier). À appeler depuis un geste de l'utilisateur. */
  async on() {
    await this.ctx.resume();
    if (this.media) await this.media.el.play();
    else this.heart.start();
  }

  async off() {
    this.heart.stop();
    this.media?.el.pause();
    await this.ctx.suspend();
  }

  /** Lit un fichier local à la place du battement. */
  async playFile(file: File, onError: () => void) {
    this.dropMedia();
    this.heart.stop();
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

  /** Revient au battement généré. */
  useHeartbeat() {
    this.dropMedia();
    if (this.ctx.state === "running") this.heart.start();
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
    this.heart.stop();
    this.dropMedia();
    this.ctx.close().catch(() => {});
  }
}
