let sharedCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    if (!sharedCtx) {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return null;
      sharedCtx = new Ctx();
    }
    if (sharedCtx.state === 'suspended') {
      sharedCtx.resume();
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export function playBeep(frequency = 660, duration = 200, volume = 0.12) {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = frequency;
  osc.connect(gain);
  gain.connect(ctx.destination);
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration / 1000);
  osc.start();
  osc.stop(ctx.currentTime + duration / 1000);
}

export function playSessionStart() {
  playBeep(660, 150, 0.1);
  setTimeout(() => playBeep(880, 200, 0.12), 160);
}

export function playSessionComplete() {
  playBeep(660, 150, 0.1);
  setTimeout(() => playBeep(880, 150, 0.12), 150);
  setTimeout(() => playBeep(1100, 300, 0.14), 300);
}

export function playDistraction() {
  playBeep(220, 300, 0.18);
}