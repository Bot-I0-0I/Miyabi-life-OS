import type { AlarmTone } from './db';

let sharedCtx: AudioContext | null = null;
let soundEnabledFlag = true;

export function setSoundEnabled(enabled: boolean) {
  soundEnabledFlag = enabled;
}

function getCtx(): AudioContext | null {
  if (!soundEnabledFlag) return null;
  try {
    if (!sharedCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return null;
      sharedCtx = new Ctx();
    }
    if (sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function getAlarmCtx(): AudioContext | null {
  try {
    if (!sharedCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return null;
      sharedCtx = new Ctx();
    }
    if (sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export function playBeep(frequency = 660, duration = 200, volume = 0.1) {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = frequency;
  osc.connect(gain);
  gain.connect(ctx.destination);
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(
    0.001,
    ctx.currentTime + duration / 1000
  );
  osc.start();
  osc.stop(ctx.currentTime + duration / 1000);
}

export function playSessionStart() {
  playBeep(587.33, 140, 0.08);
  setTimeout(() => playBeep(880, 190, 0.1), 150);
}

export function playSessionComplete() {
  playBeep(587.33, 140, 0.09);
  setTimeout(() => playBeep(783.99, 140, 0.1), 140);
  setTimeout(() => playBeep(1046.5, 280, 0.12), 280);
}

export function playDistraction() {
  playBeep(240, 260, 0.14);
}

export function playSuccessChime() {
  playBeep(740, 100, 0.06);
  setTimeout(() => playBeep(987.77, 150, 0.07), 90);
}

export function playWaterDrop() {
  playBeep(523.25, 80, 0.06);
  setTimeout(() => playBeep(784, 110, 0.06), 70);
}

export function playEnergyBoostSound() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    setTimeout(() => playBeep(freq, 130, 0.08), i * 65);
  });
}

function playTonePattern(tone: AlarmTone) {
  const ctx = getAlarmCtx();
  if (!ctx) return;

  const schedule = (
    freq: number,
    delayMs: number,
    durMs: number,
    type: OscillatorType = 'sine',
    vol = 0.16
  ) => {
    const startAt = ctx.currentTime + delayMs / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.linearRampToValueAtTime(vol, startAt + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + durMs / 1000);
    osc.start(startAt);
    osc.stop(startAt + durMs / 1000);
  };

  if (tone === 'sunrise') {
    schedule(523.25, 0, 260, 'sine', 0.14);
    schedule(659.25, 220, 260, 'sine', 0.15);
    schedule(783.99, 440, 340, 'sine', 0.16);
    schedule(1046.5, 760, 480, 'triangle', 0.17);
  } else if (tone === 'bell') {
    schedule(880, 0, 320, 'triangle', 0.18);
    schedule(1174.66, 360, 420, 'triangle', 0.18);
  } else if (tone === 'pulse') {
    schedule(784, 0, 140, 'square', 0.08);
    schedule(784, 190, 140, 'square', 0.08);
    schedule(987.77, 380, 220, 'square', 0.09);
  } else {
    // lofi gentle chord
    schedule(440, 0, 450, 'sine', 0.12);
    schedule(554.37, 140, 450, 'sine', 0.12);
    schedule(659.25, 280, 500, 'sine', 0.12);
  }
}

export function startAlarmToneLoop(tone: AlarmTone): () => void {
  playTonePattern(tone);
  const id = window.setInterval(() => {
    playTonePattern(tone);
  }, 1800);

  return () => {
    window.clearInterval(id);
  };
}
