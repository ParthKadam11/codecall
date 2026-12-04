/**
 * Queue PCM s16le mono chunks into Web Audio for low-latency TTS playback.
 * Server sends 16 kHz; we resample to the AudioContext rate.
 */
export class PcmPlayer {
  private ctx: AudioContext | null = null;
  private nextTime = 0;
  private active = new Set<AudioBufferSourceNode>();

  /** Call from a user gesture (Start voice) so browsers allow audio. */
  async unlock(): Promise<void> {
    const ctx = this.ensureCtx();
    if (ctx.state === "suspended") await ctx.resume();
  }

  enqueueBase64(chunkBase64: string, mime = "audio/pcm"): void {
    const sourceRate = parseRate(mime) ?? 16_000;
    const bytes = base64ToBytes(chunkBase64);
    if (bytes.byteLength < 2) return;

    const samples = new Int16Array(
      bytes.buffer,
      bytes.byteOffset,
      Math.floor(bytes.byteLength / 2),
    );
    if (samples.length === 0) return;

    const ctx = this.ensureCtx();
    const floats = int16ToFloat(samples);
    const resampled =
      sourceRate === ctx.sampleRate
        ? floats
        : resampleLinear(floats, sourceRate, ctx.sampleRate);

    const buffer = ctx.createBuffer(1, resampled.length, ctx.sampleRate);
    buffer.getChannelData(0).set(resampled);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    if (this.nextTime < now + 0.02) this.nextTime = now + 0.02;
    const startAt = this.nextTime;
    this.nextTime = startAt + buffer.duration;

    this.active.add(source);
    source.onended = () => {
      this.active.delete(source);
    };
    source.start(startAt);
  }

  stop(): void {
    for (const source of this.active) {
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
      try {
        source.disconnect();
      } catch {
        /* ignore */
      }
    }
    this.active.clear();
    if (this.ctx) this.nextTime = this.ctx.currentTime;
  }

  close(): void {
    this.stop();
    void this.ctx?.close();
    this.ctx = null;
  }

  private ensureCtx(): AudioContext {
    if (!this.ctx || this.ctx.state === "closed") {
      this.ctx = new AudioContext();
      this.nextTime = 0;
    }
    return this.ctx;
  }
}

function parseRate(mime: string): number | null {
  const m = /rate=(\d+)/i.exec(mime);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function int16ToFloat(samples: Int16Array): Float32Array {
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    out[i] = samples[i]! / 0x8000;
  }
  return out;
}

function resampleLinear(
  input: Float32Array,
  fromRate: number,
  toRate: number,
): Float32Array {
  if (input.length === 0) return input;
  const ratio = toRate / fromRate;
  const outLen = Math.max(1, Math.round(input.length * ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const src = i / ratio;
    const i0 = Math.floor(src);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const t = src - i0;
    out[i] = input[i0]! * (1 - t) + input[i1]! * t;
  }
  return out;
}
