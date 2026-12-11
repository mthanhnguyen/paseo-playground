export type SoundCue = "windup" | "swing" | "crack" | "hit" | "depleted" | "turbo-start" | "key" | "turbo-end";

interface AudioNode {
  connect(target: AudioNode): void;
  disconnect(): void;
}

interface AudioBuffer {
  getChannelData(channel: number): Float32Array;
}

interface BufferSource extends AudioNode {
  buffer: AudioBuffer | null;
  playbackRate: { value: number };
  onended: (() => void) | null;
  start(): void;
}

interface GainNode extends AudioNode {
  gain: { value: number; setTargetAtTime(value: number, time: number, timeConstant: number): void };
}

interface StereoPanner extends AudioNode {
  pan: { value: number };
}

interface AudioContext {
  readonly state: string;
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: AudioNode;
  createGain(): GainNode;
  createStereoPanner?(): StereoPanner;
  createBuffer(channels: number, length: number, sampleRate: number): AudioBuffer;
  createBufferSource(): BufferSource;
  resume(): Promise<void>;
  close(): Promise<void>;
}

declare const window: {
  AudioContext?: new () => AudioContext;
  document?: { visibilityState?: string };
};

const masterVolume = 0.25;
const voiceLimit = 6;
const keyInterval = 0.042;
const keyRates = [1, 0.92, 1.12, 0.97, 1.06];
const duration: Record<SoundCue, number> = {
  windup: 0.18,
  swing: 0.19,
  crack: 0.11,
  hit: 0.15,
  depleted: 0.31,
  "turbo-start": 0.41,
  key: 0.038,
  "turbo-end": 0.36,
};

export function createPlaygroundSound() {
  let context: AudioContext | undefined;
  let master: GainNode | undefined;
  let muted = false;
  let disposed = false;
  let resuming = false;
  let pending: { cue: SoundCue; pan: number; expiresAt: number } | undefined;
  let lastKeyTime = -Infinity;
  let keyRateIndex = 0;
  const buffers = new Map<SoundCue, AudioBuffer>();
  const voices = new Set<BufferSource>();

  // Call inside a pointer or keyboard gesture so Chromium can resume playback.
  function unlock(): void {
    if (disposed || typeof window === "undefined" || !window.AudioContext) return;
    try {
      context ??= new window.AudioContext();
      if (!master) {
        master = context.createGain();
        master.gain.value = muted ? 0 : masterVolume;
        master.connect(context.destination);
      }
    } catch {
      return;
    }
    if (context.state === "running" || context.state === "closed" || resuming) return;

    resuming = true;
    void context.resume().then(() => {
      resuming = false;
      const firstCue = pending;
      pending = undefined;
      if (firstCue && Date.now() <= firstCue.expiresAt) play(firstCue.cue, firstCue.pan);
    }, () => {
      resuming = false;
      pending = undefined;
    });
  }

  function play(cue: SoundCue, pan = 0): void {
    if (!context || !master || muted || window.document?.visibilityState === "hidden") return;
    if (context.state !== "running") {
      // Preserve the first gesture's cue briefly while resume resolves. Typing never queues.
      if (resuming && cue !== "key") pending ??= { cue, pan, expiresAt: Date.now() + 200 };
      return;
    }
    if (voices.size >= voiceLimit) return;
    if (cue === "key" && (voices.size >= voiceLimit - 1 || context.currentTime - lastKeyTime < keyInterval)) return;

    let buffer = buffers.get(cue);
    if (!buffer) {
      buffer = renderCue(context, cue);
      buffers.set(cue, buffer);
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    if (cue === "key") {
      lastKeyTime = context.currentTime;
      source.playbackRate.value = keyRates[keyRateIndex];
      keyRateIndex = (keyRateIndex + 1) % keyRates.length;
    }
    const panner = context.createStereoPanner?.();
    if (panner) {
      panner.pan.value = Number.isFinite(pan) ? Math.max(-1, Math.min(1, pan)) : 0;
      panner.connect(master);
    }
    source.connect(panner ?? master);
    source.onended = () => {
      voices.delete(source);
      source.disconnect();
      panner?.disconnect();
    };
    voices.add(source);
    source.start();
  }

  function setMuted(value: boolean): void {
    muted = value;
    if (muted) pending = undefined;
    if (context && master) master.gain.setTargetAtTime(muted ? 0 : masterVolume, context.currentTime, 0.008);
  }

  function dispose(): void {
    disposed = true;
    pending = undefined;
    buffers.clear();
    voices.clear();
    master?.disconnect();
    master = undefined;
    if (context && context.state !== "closed") void context.close().catch(() => {});
    context = undefined;
  }

  return { unlock, play, setMuted, dispose };
}

function renderCue(context: AudioContext, cue: SoundCue): AudioBuffer {
  const rate = context.sampleRate;
  const length = Math.round(duration[cue] * rate);
  const buffer = context.createBuffer(1, length, rate);
  const samples = buffer.getChannelData(0);
  const lowMix = 1 - Math.exp(-2 * Math.PI * 380 / rate);
  const highMix = 1 - Math.exp(-2 * Math.PI * 3400 / rate);
  let random = 0x34d3aa21;
  let low = 0;
  let mid = 0;

  for (let i = 0; i < length; i++) {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    const noise = random / 0x80000000 - 1;
    low += (noise - low) * lowMix;
    mid += (noise - mid) * highMix;
    const sample = synthesize(cue, i / rate, mid - low, noise - mid);
    const tail = Math.min(1, (length - 1 - i) / (rate * 0.012));
    samples[i] = Math.max(-0.98, Math.min(0.98, sample)) * tail;
  }
  return buffer;
}

function wave(cycles: number): number {
  return Math.sin(2 * Math.PI * cycles);
}

function burst(time: number, attack: number, decay: number): number {
  if (time <= 0) return 0;
  return -Math.expm1(-time / attack) * Math.exp(-time / decay);
}

function chime(time: number, pitch: number, decay: number): number {
  return burst(time, 0.004, decay) * (wave(pitch * time) + 0.24 * wave(pitch * time * 2));
}

function synthesize(cue: SoundCue, time: number, mid: number, air: number): number {
  switch (cue) {
    case "windup": {
      const envelope = Math.sin(Math.PI * time / duration.windup) ** 2;
      return envelope * (0.33 * mid + 0.05 * air + 0.034 * wave(time * (170 + 500 * time)));
    }
    case "swing": {
      const progress = (time / duration.swing) ** 1.55;
      const envelope = Math.sin(Math.PI * progress) ** 2;
      const flutter = 0.86 + 0.14 * wave(time * (12 + 95 * time));
      return envelope * flutter * (0.59 * mid + 0.5 * progress * air + 0.055 * wave(time * (180 + 1800 * time)));
    }
    case "crack": {
      const snap = burst(time, 0.0004, 0.011) * (0.88 * air + 0.72 * mid);
      const ring = 0.33 * burst(time, 0.001, 0.017) * wave(510 * time - 900 * time * time);
      const reflection = 0.23 * burst(time - 0.019, 0.002, 0.026) * (mid + 0.35 * air);
      return snap + ring + reflection;
    }
    case "hit": {
      const body = wave(58 * time - 1.4 * Math.expm1(-64 * time));
      return 0.64 * body * burst(time, 0.003, 0.045) + 0.36 * mid * burst(time, 0.001, 0.023);
    }
    case "depleted":
      return 0.29 * chime(time, 391.995, 0.055) + 0.25 * chime(time - 0.085, 277.183, 0.06)
        + 0.2 * chime(time - 0.165, 195.998, 0.058) + 0.13 * mid * burst(time, 0.002, 0.037);
    case "turbo-start":
      return 0.28 * chime(time, 349.228, 0.058) + 0.25 * chime(time - 0.063, 523.251, 0.063)
        + 0.31 * chime(time - 0.126, 783.991, 0.09) + 0.14 * air * burst(time - 0.12, 0.004, 0.071);
    case "key": {
      const tap = burst(time, 0.0004, 0.005) * (0.25 * mid + 0.18 * air + 0.11 * wave(790 * time));
      const release = 0.1 * (mid + 0.4 * air) * burst(time - 0.012, 0.0004, 0.005);
      return tap + release;
    }
    case "turbo-end":
      return 0.22 * chime(time, 659.255, 0.055) + 0.24 * chime(time - 0.062, 493.883, 0.063)
        + 0.22 * chime(time - 0.124, 329.628, 0.075) + 0.09 * mid * burst(time, 0.003, 0.05);
  }
}
