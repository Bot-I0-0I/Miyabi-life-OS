import type { AlarmTone } from './db';

let sharedCtx: AudioContext | null = null;
let soundEnabledFlag = true;
let audioUnlocked = false;

export function setSoundEnabled(enabled: boolean) {
  soundEnabledFlag = enabled;
}

function createOrResumeCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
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

// Automatically unlock Web Audio on first user interaction anywhere in the app
if (typeof window !== 'undefined') {
  const unlock = () => {
    if (audioUnlocked) return;
    const ctx = createOrResumeCtx();
    if (ctx && ctx.state === 'running') {
      audioUnlocked = true;
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
}

function getCtx(): AudioContext | null {
  if (!soundEnabledFlag) return null;
  return createOrResumeCtx();
}

function getAlarmCtx(): AudioContext | null {
  // Alarms ring even if UI SFX is muted
  return createOrResumeCtx();
}

export function playBeep(frequency = 660, duration = 200, volume = 0.08) {
  const ctx = getCtx();
  if (!ctx) return;
  const bus = getCleanBus(ctx);
  const startAt = ctx.currentTime;
  const durSec = Math.max(0.05, duration / 1000);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequency, startAt);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(Math.min(0.1, volume), startAt + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0005, startAt + durSec);

  osc.connect(gain);
  gain.connect(bus);
  osc.start(startAt);
  osc.stop(startAt + durSec + 0.02);
}

export function playSessionStart() {
  playSparkleNote(783.99, 0, 130, 0.045);
  playSparkleNote(1046.5, 95, 180, 0.055);
}

export function playSessionComplete() {
  playSparkleNote(783.99, 0, 140, 0.05);
  playSparkleNote(1046.5, 110, 150, 0.055);
  playSparkleNote(1567.98, 220, 260, 0.06);
}

export function playDistraction() {
  playBeep(310, 220, 0.07);
}

export function playSuccessChime() {
  playSparkleNote(880, 0, 120, 0.055);
  playSparkleNote(1174.66, 65, 130, 0.06);
  playSparkleNote(1567.98, 130, 180, 0.055);
}

export function playWaterDrop() {
  playKawaiiChirpGlide(640, 1180, 1046.5, 0, 115, 0.055);
  playSparkleNote(1567.98, 75, 135, 0.04);
}

export function playEnergyBoostSound() {
  playMiyabiVoiceSynth('cheer', 'voice');
}

export function playReactionPopSound(
  kind: 'curious' | 'idea' | 'note' | 'alert' = 'note'
) {
  if (!soundEnabledFlag) return;
  if (kind === 'idea') {
    playKawaiiChirpGlide(987.77, 1479.98, 1318.51, 0, 120, 0.055);
    playSparkleNote(1975.53, 85, 180, 0.045);
  } else if (kind === 'curious') {
    playKawaiiChirpGlide(783.99, 1174.66, 1318.51, 0, 130, 0.05);
    playSparkleNote(1760, 95, 155, 0.04);
  } else if (kind === 'alert') {
    playKawaiiChirpGlide(880, 1479.98, 1396.91, 0, 105, 0.055);
    playSparkleNote(1975.53, 80, 150, 0.045);
  } else {
    playKawaiiChirpGlide(880, 1318.51, 1174.66, 0, 110, 0.05);
    playSparkleNote(1760, 75, 160, 0.04);
  }
}

// Master compressor + soft-trim bus guarantees zero speaker clipping or crackle
const masterBusCache = new WeakMap<AudioContext, AudioNode>();

function getCleanBus(ctx: AudioContext): AudioNode {
  const cached = masterBusCache.get(ctx);
  if (cached) return cached;

  const smoothingLowpass = ctx.createBiquadFilter();
  smoothingLowpass.type = 'lowpass';
  smoothingLowpass.frequency.setValueAtTime(4200, ctx.currentTime);
  smoothingLowpass.Q.setValueAtTime(0.5, ctx.currentTime);

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-18, ctx.currentTime);
  compressor.knee.setValueAtTime(16, ctx.currentTime);
  compressor.ratio.setValueAtTime(8, ctx.currentTime);
  compressor.attack.setValueAtTime(0.002, ctx.currentTime);
  compressor.release.setValueAtTime(0.14, ctx.currentTime);

  const trim = ctx.createGain();
  trim.gain.setValueAtTime(0.78, ctx.currentTime);

  smoothingLowpass.connect(compressor);
  compressor.connect(trim);
  trim.connect(ctx.destination);
  masterBusCache.set(ctx, smoothingLowpass);
  return smoothingLowpass;
}

interface KawaiiSyllableSweep {
  delayMs: number;
  durationMs: number;
  startFreq: number;
  midFreq: number;
  endFreq: number;
  vibratoHz?: number;
  vibratoDepthHz?: number;
  brightness?: number; // 0..1 controls 2nd & 3rd sine harmonic blend for vowel color
  vol?: number;
}

/**
 * Pure Web Audio API Kawaii Voice Synthesizer:
 * Uses modulated sine wave frequency sweeps (carrier + LFO vibrato + vowel-shaped
 * harmonic sine partials) routed through a compressor bus for silky, zero-clipping
 * vocal-like phrases with zero external audio files.
 */
function synthesizeMiyabiSyllables(syllables: KawaiiSyllableSweep[]) {
  const ctx = getCtx();
  if (!ctx || !syllables.length) return;
  const bus = getCleanBus(ctx);

  for (const syl of syllables) {
    const startAt = ctx.currentTime + Math.max(0, syl.delayMs) / 1000;
    const durSec = Math.max(0.065, syl.durationMs / 1000);
    const midAt = startAt + durSec * 0.42;
    const endAt = startAt + durSec;
    const peakVol = Math.min(0.075, syl.vol ?? 0.056);
    const brightness = Math.max(0.05, Math.min(1, syl.brightness ?? 0.45));

    // Gentle non-resonant vocal warmth filter
    const vocalFilter = ctx.createBiquadFilter();
    vocalFilter.type = 'lowpass';
    vocalFilter.frequency.setValueAtTime(
      2600 + brightness * 1100,
      startAt
    );
    vocalFilter.Q.setValueAtTime(0.5, startAt);

    // Smooth click-free envelope
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startAt);
    env.gain.linearRampToValueAtTime(peakVol, startAt + Math.min(0.022, durSec * 0.25));
    env.gain.setValueAtTime(peakVol * 0.9, midAt);
    env.gain.exponentialRampToValueAtTime(0.0005, endAt);

    // Fundamental modulated sine carrier
    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(Math.max(180, syl.startFreq), startAt);
    carrier.frequency.exponentialRampToValueAtTime(
      Math.max(180, syl.midFreq),
      midAt
    );
    carrier.frequency.exponentialRampToValueAtTime(
      Math.max(180, syl.endFreq),
      startAt + durSec * 0.86
    );

    // Vowel color partial (2x octave pure sine)
    const partial2 = ctx.createOscillator();
    partial2.type = 'sine';
    partial2.frequency.setValueAtTime(Math.max(360, syl.startFreq * 2), startAt);
    partial2.frequency.exponentialRampToValueAtTime(
      Math.max(360, syl.midFreq * 2),
      midAt
    );
    partial2.frequency.exponentialRampToValueAtTime(
      Math.max(360, syl.endFreq * 2),
      startAt + durSec * 0.86
    );

    const partial2Gain = ctx.createGain();
    partial2Gain.gain.setValueAtTime(0.14 + brightness * 0.12, startAt);
    partial2Gain.gain.exponentialRampToValueAtTime(0.03, endAt);

    // Subtle sweet soprano sheen partial (3x pure sine)
    const partial3 = ctx.createOscillator();
    partial3.type = 'sine';
    partial3.frequency.setValueAtTime(Math.max(540, syl.startFreq * 3), startAt);
    partial3.frequency.exponentialRampToValueAtTime(
      Math.max(540, syl.midFreq * 3),
      midAt
    );
    partial3.frequency.exponentialRampToValueAtTime(
      Math.max(540, syl.endFreq * 3),
      startAt + durSec * 0.86
    );

    const partial3Gain = ctx.createGain();
    partial3Gain.gain.setValueAtTime(0.025 + brightness * 0.045, startAt);
    partial3Gain.gain.exponentialRampToValueAtTime(0.004, endAt);

    // LFO Vibrato Modulator modulating the sine sweep frequencies
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(syl.vibratoHz ?? 5.8, startAt);

    const lfoDepth = syl.vibratoDepthHz ?? 10;
    const lfoGain1 = ctx.createGain();
    lfoGain1.gain.setValueAtTime(0.01, startAt);
    lfoGain1.gain.linearRampToValueAtTime(lfoDepth, midAt);
    lfoGain1.gain.linearRampToValueAtTime(lfoDepth * 0.4, endAt);

    const lfoGain2 = ctx.createGain();
    lfoGain2.gain.setValueAtTime(0.01, startAt);
    lfoGain2.gain.linearRampToValueAtTime(lfoDepth * 2, midAt);
    lfoGain2.gain.linearRampToValueAtTime(lfoDepth * 0.8, endAt);

    lfo.connect(lfoGain1);
    lfo.connect(lfoGain2);
    lfoGain1.connect(carrier.frequency);
    lfoGain2.connect(partial2.frequency);

    carrier.connect(vocalFilter);
    partial2.connect(partial2Gain);
    partial2Gain.connect(vocalFilter);
    partial3.connect(partial3Gain);
    partial3Gain.connect(vocalFilter);

    vocalFilter.connect(env);
    env.connect(bus);

    carrier.start(startAt);
    partial2.start(startAt);
    partial3.start(startAt);
    lfo.start(startAt);

    const stopAt = endAt + 0.03;
    carrier.stop(stopAt);
    partial2.stop(stopAt);
    partial3.stop(stopAt);
    lfo.stop(stopAt);
  }
}

function playKawaiiChirpGlide(
  startFreq: number,
  peakFreq: number,
  endFreq: number,
  delayMs: number,
  durMs: number,
  vol = 0.05
) {
  synthesizeMiyabiSyllables([
    {
      delayMs,
      durationMs: durMs,
      startFreq,
      midFreq: peakFreq,
      endFreq,
      vibratoHz: 5.5,
      vibratoDepthHz: 6,
      brightness: 0.35,
      vol,
    },
  ]);
}

function playSparkleNote(
  freq: number,
  delayMs: number,
  durMs: number,
  vol = 0.042
) {
  const ctx = getCtx();
  if (!ctx) return;
  const bus = getCleanBus(ctx);

  const startAt = ctx.currentTime + delayMs / 1000;
  const durSec = Math.max(0.06, durMs / 1000);
  const endAt = startAt + durSec;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(3800, startAt);
  filter.Q.setValueAtTime(0.5, startAt);

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, startAt);
  master.gain.linearRampToValueAtTime(Math.min(0.065, vol), startAt + 0.015);
  master.gain.exponentialRampToValueAtTime(0.0005, endAt);

  const oscMain = ctx.createOscillator();
  oscMain.type = 'sine';
  oscMain.frequency.setValueAtTime(freq, startAt);

  const oscOvertone = ctx.createOscillator();
  oscOvertone.type = 'sine';
  oscOvertone.frequency.setValueAtTime(freq * 2, startAt);

  const overtoneGain = ctx.createGain();
  overtoneGain.gain.setValueAtTime(0.14, startAt);
  overtoneGain.gain.exponentialRampToValueAtTime(
    0.005,
    startAt + Math.min(0.14, durSec)
  );

  oscMain.connect(filter);
  oscOvertone.connect(overtoneGain);
  overtoneGain.connect(filter);

  filter.connect(master);
  master.connect(bus);

  oscMain.start(startAt);
  oscOvertone.start(startAt);
  oscMain.stop(endAt + 0.02);
  oscOvertone.stop(endAt + 0.02);
}

export type KawaiiSoundVariant =
  | 'greeting'
  | 'cheer'
  | 'heart'
  | 'sparkle'
  | 'sleepy'
  | 'shy'
  | 'reading'
  | 'tea'
  | 'stretch'
  | 'surprised';

/**
 * Pure Web Audio API Miyabi kawaii voice lines (modulated sine wave sweeps)
 * paired with gentle celesta sparkle chimes.
 */
function playMiyabiVoiceSynth(
  variant: KawaiiSoundVariant = 'greeting',
  soundStyle: 'melodic' | 'voice' = 'voice'
) {
  if (soundStyle === 'melodic') {
    // Delicate sparkle-chime-only mode (pure sine celesta)
    if (variant === 'surprised') {
      playSparkleNote(1174.66, 0, 100, 0.045);
      playSparkleNote(1975.53, 55, 180, 0.05);
      return;
    }
    if (variant === 'tea' || variant === 'sleepy') {
      playSparkleNote(1046.5, 0, 150, 0.038);
      playSparkleNote(1318.51, 110, 210, 0.04);
      return;
    }
    playSparkleNote(1046.5, 0, 120, 0.04);
    playSparkleNote(1318.51, 75, 140, 0.045);
    playSparkleNote(1975.53, 150, 200, 0.042);
    return;
  }

  if (variant === 'surprised') {
    // Crisp anime "Eh?!" upward modulated sine sweep
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 120,
        startFreq: 740.0,
        midFreq: 1174.66,
        endFreq: 1479.98,
        vibratoHz: 7.2,
        vibratoDepthHz: 11,
        brightness: 0.72,
        vol: 0.058,
      },
    ]);
    playSparkleNote(2093.0, 95, 180, 0.038);
    return;
  }

  if (variant === 'tea') {
    // Cozy warm "Ho-tto~♪" sip and sigh sweep
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 115,
        startFreq: 698.46,
        midFreq: 830.61,
        endFreq: 783.99,
        vibratoHz: 5.0,
        vibratoDepthHz: 6,
        brightness: 0.3,
        vol: 0.048,
      },
      {
        delayMs: 110,
        durationMs: 210,
        startFreq: 830.61,
        midFreq: 932.33,
        endFreq: 740.0,
        vibratoHz: 5.4,
        vibratoDepthHz: 8,
        brightness: 0.25,
        vol: 0.045,
      },
    ]);
    playSparkleNote(1567.98, 220, 220, 0.028);
    return;
  }

  if (variant === 'stretch') {
    // Satisfying upward "Nnn-pa~!" stretch & refresh sweep
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 165,
        startFreq: 587.33,
        midFreq: 740.0,
        endFreq: 987.77,
        vibratoHz: 5.2,
        vibratoDepthHz: 7,
        brightness: 0.35,
        vol: 0.048,
      },
      {
        delayMs: 155,
        durationMs: 175,
        startFreq: 987.77,
        midFreq: 1244.51,
        endFreq: 1396.91,
        vibratoHz: 6.2,
        vibratoDepthHz: 12,
        brightness: 0.65,
        vol: 0.056,
      },
    ]);
    playSparkleNote(1975.53, 250, 210, 0.034);
    return;
  }

  if (variant === 'reading') {
    // Thoughtful "Hmm-hmm~♪" study page sweep
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 105,
        startFreq: 659.25,
        midFreq: 740.0,
        endFreq: 783.99,
        vibratoHz: 5.0,
        vibratoDepthHz: 5,
        brightness: 0.28,
        vol: 0.044,
      },
      {
        delayMs: 100,
        durationMs: 165,
        startFreq: 783.99,
        midFreq: 932.33,
        endFreq: 1046.5,
        vibratoHz: 5.6,
        vibratoDepthHz: 8,
        brightness: 0.42,
        vol: 0.048,
      },
    ]);
    playSparkleNote(1567.98, 210, 190, 0.03);
    return;
  }

  if (variant === 'heart') {
    // Sweet "Kyu-n~♥" double-glide kawaii phrase
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 115,
        startFreq: 783.99,
        midFreq: 987.77,
        endFreq: 1174.66,
        vibratoHz: 6.0,
        vibratoDepthHz: 9,
        brightness: 0.55,
        vol: 0.052,
      },
      {
        delayMs: 105,
        durationMs: 195,
        startFreq: 1046.5,
        midFreq: 1318.51,
        endFreq: 1479.98,
        vibratoHz: 6.4,
        vibratoDepthHz: 12,
        brightness: 0.65,
        vol: 0.056,
      },
    ]);
    playSparkleNote(2093.0, 225, 220, 0.034);
    playSparkleNote(2637.02, 290, 250, 0.026);
    return;
  }

  if (variant === 'sleepy') {
    // Soft descending "Fu-wa~" lullaby sweep
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 170,
        startFreq: 880.0,
        midFreq: 932.33,
        endFreq: 783.99,
        vibratoHz: 4.6,
        vibratoDepthHz: 6,
        brightness: 0.22,
        vol: 0.042,
      },
      {
        delayMs: 155,
        durationMs: 240,
        startFreq: 783.99,
        midFreq: 698.46,
        endFreq: 587.33,
        vibratoHz: 4.4,
        vibratoDepthHz: 6,
        brightness: 0.18,
        vol: 0.038,
      },
    ]);
    playSparkleNote(1318.51, 255, 220, 0.024);
    return;
  }

  if (variant === 'shy') {
    // Coy "E-he-he~" modulated sweep
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 95,
        startFreq: 783.99,
        midFreq: 880.0,
        endFreq: 987.77,
        vibratoHz: 5.8,
        vibratoDepthHz: 8,
        brightness: 0.45,
        vol: 0.046,
      },
      {
        delayMs: 90,
        durationMs: 110,
        startFreq: 932.33,
        midFreq: 1108.73,
        endFreq: 1046.5,
        vibratoHz: 6.0,
        vibratoDepthHz: 9,
        brightness: 0.52,
        vol: 0.05,
      },
      {
        delayMs: 190,
        durationMs: 155,
        startFreq: 1046.5,
        midFreq: 1244.51,
        endFreq: 1174.66,
        vibratoHz: 6.2,
        vibratoDepthHz: 10,
        brightness: 0.55,
        vol: 0.048,
      },
    ]);
    playSparkleNote(1975.53, 280, 200, 0.028);
    return;
  }

  if (variant === 'sparkle' || variant === 'cheer') {
    // Cheerful "Ya-ta~!" upward anime exclamation sweep
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 95,
        startFreq: 783.99,
        midFreq: 932.33,
        endFreq: 1046.5,
        vibratoHz: 6.0,
        vibratoDepthHz: 8,
        brightness: 0.55,
        vol: 0.052,
      },
      {
        delayMs: 85,
        durationMs: 115,
        startFreq: 1046.5,
        midFreq: 1244.51,
        endFreq: 1318.51,
        vibratoHz: 6.4,
        vibratoDepthHz: 11,
        brightness: 0.65,
        vol: 0.055,
      },
      {
        delayMs: 185,
        durationMs: 190,
        startFreq: 1318.51,
        midFreq: 1567.98,
        endFreq: 1661.22,
        vibratoHz: 6.5,
        vibratoDepthHz: 13,
        brightness: 0.72,
        vol: 0.052,
      },
    ]);
    playSparkleNote(2093.0, 270, 210, 0.034);
    playSparkleNote(2637.02, 335, 250, 0.026);
    return;
  }

  // Default 'greeting': Signature 3-syllable rising "Mi - ya - bi~!" kawaii sine sweep
  synthesizeMiyabiSyllables([
    {
      delayMs: 0,
      durationMs: 95,
      startFreq: 659.25,
      midFreq: 740.0,
      endFreq: 783.99,
      vibratoHz: 5.5,
      vibratoDepthHz: 7,
      brightness: 0.45,
      vol: 0.05,
    },
    {
      delayMs: 90,
      durationMs: 115,
      startFreq: 783.99,
      midFreq: 987.77,
      endFreq: 932.33,
      vibratoHz: 5.9,
      vibratoDepthHz: 10,
      brightness: 0.62,
      vol: 0.055,
    },
    {
      delayMs: 195,
      durationMs: 185,
      startFreq: 987.77,
      midFreq: 1244.51,
      endFreq: 1318.51,
      vibratoHz: 6.3,
      vibratoDepthHz: 12,
      brightness: 0.7,
      vol: 0.056,
    },
  ]);
  playSparkleNote(1975.53, 290, 210, 0.034);
  playSparkleNote(2637.02, 355, 250, 0.026);
}

/**
 * Plays cute pose-matched Miyabi synthesized kawaii voice sweeps.
 */
export function playKawaiiPoseSound(pose: string) {
  if (!soundEnabledFlag) return;
  if (pose === 'reading') {
    playMiyabiVoiceSynth('reading', 'voice');
  } else if (pose === 'tea') {
    playMiyabiVoiceSynth('tea', 'voice');
  } else if (pose === 'stretch') {
    playMiyabiVoiceSynth('stretch', 'voice');
  } else if (pose === 'surprised') {
    playMiyabiVoiceSynth('surprised', 'voice');
  } else if (pose === 'heart') {
    playMiyabiVoiceSynth('heart', 'voice');
  } else if (pose === 'peek' || pose === 'worried') {
    playMiyabiVoiceSynth('shy', 'voice');
  } else if (pose === 'sleep') {
    playMiyabiVoiceSynth('sleepy', 'voice');
  } else if (
    pose === 'twirl' ||
    pose === 'celebrate' ||
    pose === 'dance' ||
    pose === 'wink'
  ) {
    playMiyabiVoiceSynth('sparkle', 'voice');
  } else {
    playMiyabiVoiceSynth('greeting', 'voice');
  }
}

/**
 * Celebratory anime medal & ribbon unlock fanfare.
 */
export function playMedalUnlockSound() {
  if (!soundEnabledFlag) return;
  playSparkleNote(1046.5, 0, 140, 0.055);
  playSparkleNote(1318.51, 65, 150, 0.06);
  playSparkleNote(1567.98, 130, 170, 0.065);
  playSparkleNote(2093.0, 200, 260, 0.07);
  playSparkleNote(2637.02, 275, 340, 0.05);
}

/**
 * Subtle crisp chime when switching full UI layouts.
 */
export function playUISwitchSound() {
  if (!soundEnabledFlag) return;
  playSparkleNote(1046.5, 0, 120, 0.05);
  playSparkleNote(1567.98, 65, 190, 0.055);
}

/**
 * Keeps ONLY Miyabi's pure Web Audio API synthesized kawaii voice line
 * (modulated sine wave frequency sweeps + sparkle chime, zero external audio files).
 */
export function playCompanionSignatureSound(
  _companion: string,
  options?: {
    phrase?: string;
    speakName?: boolean;
    soundStyle?: 'melodic' | 'voice';
    variant?: KawaiiSoundVariant;
  }
) {
  if (!soundEnabledFlag) return;
  const style = options?.soundStyle ?? 'voice';
  playMiyabiVoiceSynth(options?.variant ?? 'greeting', style);
}

function createAlarmWavUrl(tone: AlarmTone): string {
  const sampleRate = 16000;
  const durationSec = 1.6;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  const notes =
    tone === 'sunrise'
      ? [523.25, 659.25, 783.99, 1046.5]
      : tone === 'bell'
      ? [880, 1174.66, 880, 0]
      : tone === 'pulse'
      ? [784, 0, 784, 987.77]
      : [440, 554.37, 659.25, 0];

  const segmentLen = numSamples / notes.length;

  for (let i = 0; i < numSamples; i++) {
    const segIdx = Math.min(notes.length - 1, Math.floor(i / segmentLen));
    const freq = notes[segIdx];
    const segPos = (i % segmentLen) / segmentLen;
    let sample = 0;
    if (freq > 0) {
      const env = Math.sin(Math.PI * Math.min(1, segPos * 1.15));
      const wave =
        tone === 'pulse'
          ? Math.sign(Math.sin((2 * Math.PI * freq * i) / sampleRate)) * 0.35
          : Math.sin((2 * Math.PI * freq * i) / sampleRate);
      sample = wave * env * 0.38;
    }
    view.setInt16(44 + i * 2, Math.max(-32767, Math.min(32767, sample * 32767)), true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function playTonePattern(tone: AlarmTone) {
  const ctx = getAlarmCtx();
  if (!ctx || ctx.state !== 'running') return false;

  const schedule = (
    freq: number,
    delayMs: number,
    durMs: number,
    type: OscillatorType = 'sine',
    vol = 0.2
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
    schedule(523.25, 0, 260, 'sine', 0.16);
    schedule(659.25, 220, 260, 'sine', 0.17);
    schedule(783.99, 440, 340, 'sine', 0.18);
    schedule(1046.5, 760, 480, 'triangle', 0.2);
  } else if (tone === 'bell') {
    schedule(880, 0, 320, 'triangle', 0.2);
    schedule(1174.66, 360, 420, 'triangle', 0.2);
  } else if (tone === 'pulse') {
    schedule(784, 0, 140, 'square', 0.1);
    schedule(784, 190, 140, 'square', 0.1);
    schedule(987.77, 380, 220, 'square', 0.11);
  } else {
    schedule(440, 0, 450, 'sine', 0.15);
    schedule(554.37, 140, 450, 'sine', 0.15);
    schedule(659.25, 280, 500, 'sine', 0.15);
  }
  return true;
}

export function startAlarmToneLoop(
  tone: AlarmTone,
  onAudioBlocked?: (blocked: boolean) => void
): () => void {
  let fallbackAudio: HTMLAudioElement | null = null;
  let stopped = false;

  const triggerCycle = async () => {
    if (stopped) return;
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([320, 140, 320, 140, 480]);
      } catch {
        // ignore vibration unsupported
      }
    }

    const webAudioPlayed = playTonePattern(tone);
    if (webAudioPlayed) {
      onAudioBlocked?.(false);
      return;
    }

    // Fallback to synthesized HTMLAudioElement if Web AudioContext was suspended
    try {
      if (!fallbackAudio && typeof Audio !== 'undefined') {
        fallbackAudio = new Audio(createAlarmWavUrl(tone));
        fallbackAudio.loop = true;
        fallbackAudio.volume = 0.65;
      }
      if (fallbackAudio && fallbackAudio.paused) {
        await fallbackAudio.play();
      }
      onAudioBlocked?.(false);
    } catch {
      onAudioBlocked?.(true);
    }
  };

  triggerCycle().catch(() => {});
  const id = window.setInterval(() => {
    triggerCycle().catch(() => {});
  }, 1800);

  return () => {
    stopped = true;
    window.clearInterval(id);
    if (fallbackAudio) {
      fallbackAudio.pause();
      fallbackAudio.src = '';
      fallbackAudio = null;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(0);
      } catch {
        // ignore
      }
    }
  };
}
