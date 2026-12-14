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
