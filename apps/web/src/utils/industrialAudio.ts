/**
 * Zero-dependency Web Audio API industrial synthesizer (muted by default).
 * Provides an optional subtle turbine ambient hum and a crisp dual-tone critical alarm chime.
 */

let audioCtx: AudioContext | null = null;
let humOsc: OscillatorNode | null = null;
let humGain: GainNode | null = null;

function ensureAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setIndustrialHumEnabled(enabled: boolean): void {
  if (!enabled) {
    if (humGain && audioCtx) {
      humGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.08);
    }
    if (humOsc) {
      try {
        humOsc.stop();
      } catch {
        // Already stopped
      }
      humOsc.disconnect();
      humOsc = null;
    }
    if (humGain) {
      humGain.disconnect();
      humGain = null;
    }
    return;
  }

  const ctx = ensureAudioContext();
  if (!ctx || humOsc) {
    return;
  }

  try {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.value = 54; // Low 54 Hz mill generator/turbine hum
    filter.type = 'lowpass';
    filter.frequency.value = 135;

    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.022, ctx.currentTime + 0.35);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    humOsc = osc;
    humGain = gain;
  } catch {
    // Gracefully skip if browser blocks autoplay before user gesture
  }
}

export function playCriticalAlarmChime(): void {
  const ctx = ensureAudioContext();
  if (!ctx) {
    return;
  }

  try {
    const now = ctx.currentTime;
    const notes = [880, 660];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;

      const start = now + idx * 0.16;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.09, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  } catch {
    // Ignore audio context errors in restricted environments
  }
}

let cachedNoiseBuffer: AudioBuffer | null = null;

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.14);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseBuffer = buffer;
  return buffer;
}

/**
 * Synthesizes surface-aware human boot footsteps (concrete/asphalt, grass, steel stairs)
 * with zero external audio assets.
 */
export function playFootstepSound(
  surface: 'concrete' | 'grass' | 'steel',
  isRunning: boolean,
  isLanding = false,
): void {
  const ctx = ensureAudioContext();
  if (!ctx) {
    return;
  }

  try {
    const now = ctx.currentTime;
    const gainScale = isLanding ? 1.45 : isRunning ? 1.15 : 0.78;

    // 1. Filtered noise transient (boot sole contact)
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    const noiseGain = ctx.createGain();

    if (surface === 'steel') {
      filter.type = 'bandpass';
      filter.frequency.value = 1150 + Math.random() * 180;
      filter.Q.value = 3.2;
    } else if (surface === 'grass') {
      filter.type = 'lowpass';
      filter.frequency.value = 320 + Math.random() * 80;
      filter.Q.value = 0.8;
    } else {
      filter.type = 'bandpass';
      filter.frequency.value = 460 + Math.random() * 110;
      filter.Q.value = 1.4;
    }

    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.055 * gainScale, now + 0.01);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + (isLanding ? 0.12 : 0.08));

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.13);

    // 2. Low-frequency heel thump (or metallic ring on steel stairs)
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = surface === 'steel' ? 'triangle' : 'sine';
    const baseFreq = surface === 'steel' ? 310 : surface === 'grass' ? 72 : 96;
    osc.frequency.setValueAtTime(baseFreq * (0.94 + Math.random() * 0.12), now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 0.075);

    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(
      (surface === 'grass' ? 0.03 : 0.06) * gainScale,
      now + 0.008,
    );
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  } catch {
    // Ignore audio context errors in restricted environments
  }
}
