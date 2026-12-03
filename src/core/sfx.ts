/**
 * @module core/sfx
 * Pure Web Audio API sound engine for Life OS.
 * Provides Miyabi's formant-sculpted kawaii synthesized voice lines (F1/F2 vowel
 * sweeps + vibrato + soft compressor bus), UI chimes, hydration drops, and
 * resilient multi-tone alarm loops with zero external audio files.
 */

import type { AlarmTone } from './db';
import { logEvent } from './errorLogger';

let sharedCtx: AudioContext | null = null;
let soundEnabledFlag = true;
let audioUnlocked = false;

export function setSoundEnabled(enabled: boolean) {
  soundEnabledFlag = enabled;
}

function getAudioConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext ||
    null
  );
}

function createOrResumeCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedCtx) {
      const Ctx = getAudioConstructor();
      if (!Ctx) return null;
      sharedCtx = new Ctx();
    }
    if (sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch (err) {
    logEvent(
      'warn',
      'core/sfx',
      err instanceof Error ? err.message : 'AudioContext unavailable'
    );
    return null;
  }
}

/**
 * Ensures AudioContext is actively running before scheduling Web Audio nodes.
 * Prevents first-tap audio drops when ctx.state === 'suspended' on mobile/Chrome.
 */
function withAudioCtx(
  fn: (ctx: AudioContext) => void,
  allowMuted = false
): void {
  if (!allowMuted && !soundEnabledFlag) return;
  const ctx = createOrResumeCtx();
  if (!ctx) return;

  if (ctx.state === 'running') {
    fn(ctx);
    return;
  }

  ctx
    .resume()
    .then(() => {
      if (ctx.state === 'running') {
        fn(ctx);
      }
    })
    .catch(() => {});
}

// Automatically unlock Web Audio on first user interaction anywhere in the app
if (typeof window !== 'undefined') {
  const unlock = () => {
    const ctx = createOrResumeCtx();
    if (!ctx) return;
    if (ctx.state === 'running') {
      audioUnlocked = true;
    } else {
      ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running') audioUnlocked = true;
        })
        .catch(() => {});
    }
    if (audioUnlocked) {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
}

// Master compressor + soft-trim bus guarantees clear audibility with zero speaker clipping
const masterBusCache = new WeakMap<AudioContext, AudioNode>();

function getCleanBus(ctx: AudioContext): AudioNode {
  const cached = masterBusCache.get(ctx);
  if (cached) return cached;

  const smoothingLowpass = ctx.createBiquadFilter();
  smoothingLowpass.type = 'lowpass';
  smoothingLowpass.frequency.setValueAtTime(5600, ctx.currentTime);
  smoothingLowpass.Q.setValueAtTime(0.5, ctx.currentTime);

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-10, ctx.currentTime);
  compressor.knee.setValueAtTime(12, ctx.currentTime);
  compressor.ratio.setValueAtTime(4, ctx.currentTime);
  compressor.attack.setValueAtTime(0.003, ctx.currentTime);
  compressor.release.setValueAtTime(0.15, ctx.currentTime);

  const trim = ctx.createGain();
  trim.gain.setValueAtTime(0.88, ctx.currentTime);

  smoothingLowpass.connect(compressor);
  compressor.connect(trim);
  trim.connect(ctx.destination);
  masterBusCache.set(ctx, smoothingLowpass);
  return smoothingLowpass;
}

export function playBeep(frequency = 660, duration = 200, volume = 0.14) {
  withAudioCtx((ctx) => {
    const bus = getCleanBus(ctx);
    const startAt = ctx.currentTime;
    const durSec = Math.max(0.05, duration / 1000);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, startAt);

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(Math.min(0.22, volume), startAt + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0005, startAt + durSec);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(startAt);
    osc.stop(startAt + durSec + 0.02);
  });
}

export function playSessionStart() {
  playSparkleNote(783.99, 0, 140, 0.12);
  playSparkleNote(1046.5, 95, 200, 0.14);
}

export function playSessionComplete() {
  playSparkleNote(783.99, 0, 150, 0.12);
  playSparkleNote(1046.5, 110, 160, 0.14);
  playSparkleNote(1567.98, 220, 260, 0.15);
}

export function playDistraction() {
  playBeep(310, 220, 0.14);
}

export function playSuccessChime() {
  playSparkleNote(880, 0, 120, 0.13);
  playSparkleNote(1174.66, 65, 130, 0.14);
  playSparkleNote(1567.98, 130, 190, 0.13);
}

export function playWaterDrop() {
  playKawaiiChirpGlide(640, 1180, 1046.5, 0, 115, 0.16);
  playSparkleNote(1567.98, 75, 145, 0.11);
}

export function playEnergyBoostSound() {
  playMiyabiVoiceSynth('cheer', 'voice');
}

export function playReactionPopSound(
  kind: 'curious' | 'idea' | 'note' | 'alert' = 'note'
) {
  if (!soundEnabledFlag) return;
  if (kind === 'idea') {
    playKawaiiChirpGlide(987.77, 1479.98, 1318.51, 0, 120, 0.15);
    playSparkleNote(1975.53, 85, 180, 0.12);
  } else if (kind === 'curious') {
    playKawaiiChirpGlide(783.99, 1174.66, 1318.51, 0, 130, 0.14);
    playSparkleNote(1760, 95, 155, 0.11);
  } else if (kind === 'alert') {
    playKawaiiChirpGlide(880, 1479.98, 1396.91, 0, 105, 0.15);
    playSparkleNote(1975.53, 80, 150, 0.12);
  } else {
    playKawaiiChirpGlide(880, 1318.51, 1174.66, 0, 110, 0.14);
    playSparkleNote(1760, 75, 160, 0.11);
  }
}

interface KawaiiSyllableSweep {
  delayMs: number;
  durationMs: number;
  startFreq: number;
  midFreq: number;
  endFreq: number;
  f1Start?: number;
  f1End?: number;
  f2Start?: number;
  f2End?: number;
  vibratoHz?: number;
  vibratoDepthHz?: number;
  brightness?: number;
  vol?: number;
}

/**
 * Pure Web Audio API Kawaii Formant Voice Synthesizer:
 * Shapes clean phase-coherent sine harmonic stacks through dual parallel
 * vowel-formant bandpass filters (F1/F2) + modulated pitch sweeps and vibrato,
 * routed through a soft compressor bus for cute Miyabi vocal lines
 * with zero external audio files and zero speaker clipping.
 */
function synthesizeMiyabiSyllables(syllables: KawaiiSyllableSweep[]) {
  if (!syllables.length) return;

  withAudioCtx((ctx) => {
    const bus = getCleanBus(ctx);

    for (const syl of syllables) {
      const startAt = ctx.currentTime + Math.max(0, syl.delayMs) / 1000;
      const durSec = Math.max(0.07, syl.durationMs / 1000);
      const midAt = startAt + durSec * 0.42;
      const glideEndAt = startAt + durSec * 0.88;
      const endAt = startAt + durSec;
      const peakVol = Math.min(0.38, syl.vol ?? 0.28);
      const brightness = Math.max(0.1, Math.min(1, syl.brightness ?? 0.65));

      const f1Start = syl.f1Start ?? 420;
      const f1End = syl.f1End ?? f1Start;
      const f2Start = syl.f2Start ?? 2100;
      const f2End = syl.f2End ?? f2Start;

      // Vowel Formant F1 & F2 bandpass resonators
      const formant1 = ctx.createBiquadFilter();
      formant1.type = 'bandpass';
      formant1.frequency.setValueAtTime(f1Start, startAt);
      formant1.frequency.exponentialRampToValueAtTime(
        Math.max(200, f1End),
        glideEndAt
      );
      formant1.Q.setValueAtTime(2.3, startAt);

      const formant2 = ctx.createBiquadFilter();
      formant2.type = 'bandpass';
      formant2.frequency.setValueAtTime(f2Start, startAt);
      formant2.frequency.exponentialRampToValueAtTime(
        Math.max(600, f2End),
        glideEndAt
      );
      formant2.Q.setValueAtTime(2.9, startAt);

      const formant1Gain = ctx.createGain();
      formant1Gain.gain.setValueAtTime(0.95, startAt);

      const formant2Gain = ctx.createGain();
      formant2Gain.gain.setValueAtTime(0.6 + brightness * 0.45, startAt);

      const warmthGain = ctx.createGain();
      warmthGain.gain.setValueAtTime(0.45, startAt);

      // Click-free vocal envelope
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, startAt);
      env.gain.linearRampToValueAtTime(
        peakVol,
        startAt + Math.min(0.022, durSec * 0.22)
      );
      env.gain.setValueAtTime(peakVol * 0.92, midAt);
      env.gain.exponentialRampToValueAtTime(0.0005, endAt);

      // Clean harmonic stack (pure sines 1x..5x so zero aliasing/crackle)
      const harmonics: { mult: number; weight: number }[] = [
        { mult: 1, weight: 0.72 },
        { mult: 2, weight: 0.44 + brightness * 0.14 },
        { mult: 3, weight: 0.25 + brightness * 0.12 },
        { mult: 4, weight: 0.14 + brightness * 0.08 },
        { mult: 5, weight: 0.08 + brightness * 0.06 },
      ];

      const sourceMix = ctx.createGain();
      sourceMix.gain.setValueAtTime(1, startAt);

      // LFO Vibrato
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(syl.vibratoHz ?? 6.0, startAt);
      const lfoDepth = syl.vibratoDepthHz ?? 11;

      const oscNodes: OscillatorNode[] = [lfo];

      for (const h of harmonics) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        const f0 = Math.max(180, syl.startFreq * h.mult);
        const fm = Math.max(180, syl.midFreq * h.mult);
        const f1 = Math.max(180, syl.endFreq * h.mult);

        osc.frequency.setValueAtTime(f0, startAt);
        osc.frequency.exponentialRampToValueAtTime(fm, midAt);
        osc.frequency.exponentialRampToValueAtTime(f1, glideEndAt);

        const hGain = ctx.createGain();
        hGain.gain.setValueAtTime(h.weight, startAt);

        // Vibrato proportional to harmonic number
        const lfoMod = ctx.createGain();
        lfoMod.gain.setValueAtTime(0.01, startAt);
        lfoMod.gain.linearRampToValueAtTime(lfoDepth * h.mult, midAt);
        lfoMod.gain.linearRampToValueAtTime(lfoDepth * h.mult * 0.5, endAt);
        lfo.connect(lfoMod);
        lfoMod.connect(osc.frequency);

        osc.connect(hGain);
        hGain.connect(sourceMix);
        if (h.mult === 1) {
          hGain.connect(warmthGain);
        }
        oscNodes.push(osc);
      }

      sourceMix.connect(formant1);
      sourceMix.connect(formant2);
      formant1.connect(formant1Gain);
      formant2.connect(formant2Gain);

      warmthGain.connect(env);
      formant1Gain.connect(env);
      formant2Gain.connect(env);
      env.connect(bus);

      const stopAt = endAt + 0.03;
      for (const osc of oscNodes) {
        osc.start(startAt);
        osc.stop(stopAt);
      }
    }
  });
}

function playKawaiiChirpGlide(
  startFreq: number,
  peakFreq: number,
  endFreq: number,
  delayMs: number,
  durMs: number,
  vol = 0.16
) {
  synthesizeMiyabiSyllables([
    {
      delayMs,
      durationMs: durMs,
      startFreq,
      midFreq: peakFreq,
      endFreq,
      f1Start: 420,
      f1End: 520,
      f2Start: 1950,
      f2End: 2350,
      vibratoHz: 5.5,
      vibratoDepthHz: 6,
      brightness: 0.45,
      vol,
    },
  ]);
}

function playSparkleNote(
  freq: number,
  delayMs: number,
  durMs: number,
  vol = 0.12
) {
  withAudioCtx((ctx) => {
    const bus = getCleanBus(ctx);

    const startAt = ctx.currentTime + delayMs / 1000;
    const durSec = Math.max(0.06, durMs / 1000);
    const endAt = startAt + durSec;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(4400, startAt);
    filter.Q.setValueAtTime(0.5, startAt);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, startAt);
    master.gain.linearRampToValueAtTime(Math.min(0.22, vol), startAt + 0.015);
    master.gain.exponentialRampToValueAtTime(0.0005, endAt);

    const oscMain = ctx.createOscillator();
    oscMain.type = 'sine';
    oscMain.frequency.setValueAtTime(freq, startAt);

    const oscOvertone = ctx.createOscillator();
    oscOvertone.type = 'sine';
    oscOvertone.frequency.setValueAtTime(freq * 2, startAt);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.18, startAt);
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
  });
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
 * Pure Web Audio API Miyabi kawaii voice lines (formant-sculpted modulated
 * harmonic sine sweeps) paired with gentle celesta sparkle chimes.
 */
function playMiyabiVoiceSynth(
  variant: KawaiiSoundVariant = 'greeting',
  soundStyle: 'melodic' | 'voice' = 'voice'
) {
  if (soundStyle === 'melodic') {
    if (variant === 'surprised') {
      playSparkleNote(1174.66, 0, 100, 0.13);
      playSparkleNote(1975.53, 55, 180, 0.15);
      return;
    }
    if (variant === 'tea' || variant === 'sleepy') {
      playSparkleNote(1046.5, 0, 150, 0.11);
      playSparkleNote(1318.51, 110, 210, 0.12);
      return;
    }
    playSparkleNote(1046.5, 0, 120, 0.12);
    playSparkleNote(1318.51, 75, 140, 0.13);
    playSparkleNote(1975.53, 150, 200, 0.13);
    return;
  }

  if (variant === 'surprised') {
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 145,
        startFreq: 640.0,
        midFreq: 987.77,
        endFreq: 1280.0,
        f1Start: 500,
        f1End: 620,
        f2Start: 1850,
        f2End: 2300,
        vibratoHz: 7.2,
        vibratoDepthHz: 11,
        brightness: 0.8,
        vol: 0.3,
      },
    ]);
    playSparkleNote(2093.0, 105, 190, 0.11);
    return;
  }

  if (variant === 'tea') {
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 130,
        startFreq: 554.37,
        midFreq: 659.25,
        endFreq: 622.25,
        f1Start: 520,
        f1End: 480,
        f2Start: 1050,
        f2End: 1150,
        vibratoHz: 5.0,
        vibratoDepthHz: 6,
        brightness: 0.4,
        vol: 0.25,
      },
      {
        delayMs: 120,
        durationMs: 240,
        startFreq: 659.25,
        midFreq: 740.0,
        endFreq: 587.33,
        f1Start: 540,
        f1End: 460,
        f2Start: 1100,
        f2End: 1220,
        vibratoHz: 5.4,
        vibratoDepthHz: 8,
        brightness: 0.35,
        vol: 0.24,
      },
    ]);
    playSparkleNote(1567.98, 240, 220, 0.09);
    return;
  }

  if (variant === 'stretch') {
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 185,
        startFreq: 493.88,
        midFreq: 622.25,
        endFreq: 783.99,
        f1Start: 320,
        f1End: 420,
        f2Start: 1250,
        f2End: 1450,
        vibratoHz: 5.2,
        vibratoDepthHz: 7,
        brightness: 0.42,
        vol: 0.26,
      },
      {
        delayMs: 175,
        durationMs: 210,
        startFreq: 783.99,
        midFreq: 987.77,
        endFreq: 1108.73,
        f1Start: 680,
        f1End: 820,
        f2Start: 1550,
        f2End: 1380,
        vibratoHz: 6.2,
        vibratoDepthHz: 12,
        brightness: 0.75,
        vol: 0.31,
      },
    ]);
    playSparkleNote(1975.53, 270, 220, 0.1);
    return;
  }

  if (variant === 'reading') {
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 120,
        startFreq: 523.25,
        midFreq: 587.33,
        endFreq: 659.25,
        f1Start: 340,
        f1End: 380,
        f2Start: 1300,
        f2End: 1500,
        vibratoHz: 5.0,
        vibratoDepthHz: 5,
        brightness: 0.38,
        vol: 0.24,
      },
      {
        delayMs: 115,
        durationMs: 190,
        startFreq: 659.25,
        midFreq: 783.99,
        endFreq: 880.0,
        f1Start: 360,
        f1End: 420,
        f2Start: 1550,
        f2End: 1950,
        vibratoHz: 5.6,
        vibratoDepthHz: 8,
        brightness: 0.55,
        vol: 0.27,
      },
    ]);
    playSparkleNote(1567.98, 230, 190, 0.09);
    return;
  }

  if (variant === 'heart') {
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 130,
        startFreq: 659.25,
        midFreq: 830.61,
        endFreq: 987.77,
        f1Start: 360,
        f1End: 330,
        f2Start: 1950,
        f2End: 1250,
        vibratoHz: 6.0,
        vibratoDepthHz: 9,
        brightness: 0.65,
        vol: 0.29,
      },
      {
        delayMs: 120,
        durationMs: 220,
        startFreq: 880.0,
        midFreq: 1108.73,
        endFreq: 1244.51,
        f1Start: 380,
        f1End: 420,
        f2Start: 1350,
        f2End: 2250,
        vibratoHz: 6.4,
        vibratoDepthHz: 12,
        brightness: 0.78,
        vol: 0.32,
      },
    ]);
    playSparkleNote(2093.0, 240, 220, 0.1);
    playSparkleNote(2637.02, 305, 250, 0.08);
    return;
  }

  if (variant === 'sleepy') {
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 185,
        startFreq: 698.46,
        midFreq: 740.0,
        endFreq: 622.25,
        f1Start: 350,
        f1End: 420,
        f2Start: 1100,
        f2End: 1250,
        vibratoHz: 4.6,
        vibratoDepthHz: 6,
        brightness: 0.3,
        vol: 0.22,
      },
      {
        delayMs: 170,
        durationMs: 250,
        startFreq: 622.25,
        midFreq: 554.37,
        endFreq: 493.88,
        f1Start: 580,
        f1End: 680,
        f2Start: 1350,
        f2End: 1200,
        vibratoHz: 4.4,
        vibratoDepthHz: 6,
        brightness: 0.25,
        vol: 0.2,
      },
    ]);
    playSparkleNote(1318.51, 270, 220, 0.08);
    return;
  }

  if (variant === 'shy') {
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 105,
        startFreq: 659.25,
        midFreq: 740.0,
        endFreq: 830.61,
        f1Start: 460,
        f1End: 490,
        f2Start: 2050,
        f2End: 2200,
        vibratoHz: 5.8,
        vibratoDepthHz: 8,
        brightness: 0.55,
        vol: 0.25,
      },
      {
        delayMs: 100,
        durationMs: 115,
        startFreq: 783.99,
        midFreq: 932.33,
        endFreq: 880.0,
        f1Start: 480,
        f1End: 510,
        f2Start: 2100,
        f2End: 2250,
        vibratoHz: 6.0,
        vibratoDepthHz: 9,
        brightness: 0.62,
        vol: 0.27,
      },
      {
        delayMs: 205,
        durationMs: 175,
        startFreq: 880.0,
        midFreq: 1046.5,
        endFreq: 987.77,
        f1Start: 460,
        f1End: 430,
        f2Start: 2150,
        f2End: 2300,
        vibratoHz: 6.2,
        vibratoDepthHz: 10,
        brightness: 0.68,
        vol: 0.27,
      },
    ]);
    playSparkleNote(1975.53, 295, 200, 0.09);
    return;
  }

  if (variant === 'sparkle' || variant === 'cheer') {
    synthesizeMiyabiSyllables([
      {
        delayMs: 0,
        durationMs: 105,
        startFreq: 659.25,
        midFreq: 783.99,
        endFreq: 880.0,
        f1Start: 520,
        f1End: 780,
        f2Start: 2100,
        f2End: 1450,
        vibratoHz: 6.0,
        vibratoDepthHz: 8,
        brightness: 0.65,
        vol: 0.28,
      },
      {
        delayMs: 95,
        durationMs: 120,
        startFreq: 880.0,
        midFreq: 1046.5,
        endFreq: 1108.73,
        f1Start: 700,
        f1End: 820,
        f2Start: 1480,
        f2End: 1380,
        vibratoHz: 6.4,
        vibratoDepthHz: 11,
        brightness: 0.75,
        vol: 0.3,
      },
      {
        delayMs: 205,
        durationMs: 220,
        startFreq: 1046.5,
        midFreq: 1244.51,
        endFreq: 1318.51,
        f1Start: 740,
        f1End: 650,
        f2Start: 1550,
        f2End: 1950,
        vibratoHz: 6.5,
        vibratoDepthHz: 13,
        brightness: 0.85,
        vol: 0.31,
      },
    ]);
    playSparkleNote(2093.0, 290, 210, 0.11);
    playSparkleNote(2637.02, 360, 250, 0.08);
    return;
  }

  // Default 'greeting': Signature 3-syllable rising "Mi - ya - bi~!" formant vowel sweep
  synthesizeMiyabiSyllables([
    {
      delayMs: 0,
      durationMs: 115,
      startFreq: 587.33,
      midFreq: 659.25,
      endFreq: 740.0,
      f1Start: 320,
      f1End: 390,
      f2Start: 1850,
      f2End: 2450,
      vibratoHz: 5.5,
      vibratoDepthHz: 7,
      brightness: 0.58,
      vol: 0.27,
    },
    {
      delayMs: 108,
      durationMs: 135,
      startFreq: 740.0,
      midFreq: 932.33,
      endFreq: 880.0,
      f1Start: 420,
      f1End: 820,
      f2Start: 2200,
      f2End: 1460,
      vibratoHz: 5.9,
      vibratoDepthHz: 10,
      brightness: 0.72,
      vol: 0.3,
    },
    {
      delayMs: 235,
      durationMs: 225,
      startFreq: 880.0,
      midFreq: 1108.73,
      endFreq: 1174.66,
      f1Start: 310,
      f1End: 410,
      f2Start: 1650,
      f2End: 2520,
      vibratoHz: 6.3,
      vibratoDepthHz: 12,
      brightness: 0.82,
      vol: 0.32,
    },
  ]);
  playSparkleNote(1975.53, 330, 210, 0.1);
  playSparkleNote(2637.02, 400, 250, 0.08);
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
  playSparkleNote(1046.5, 0, 140, 0.13);
  playSparkleNote(1318.51, 65, 150, 0.14);
  playSparkleNote(1567.98, 130, 170, 0.15);
  playSparkleNote(2093.0, 200, 260, 0.16);
  playSparkleNote(2637.02, 275, 340, 0.12);
}

/**
 * Subtle crisp chime when switching full UI layouts.
 */
export function playUISwitchSound() {
  if (!soundEnabledFlag) return;
  playSparkleNote(1046.5, 0, 120, 0.12);
  playSparkleNote(1567.98, 65, 190, 0.13);
}

/**
 * Keeps ONLY Miyabi's pure Web Audio API synthesized kawaii voice line
 * (formant-sculpted modulated sine wave frequency sweeps + sparkle chime).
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

async function playTonePattern(tone: AlarmTone): Promise<boolean> {
  const ctx = createOrResumeCtx();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  if (ctx.state !== 'running') return false;

  const schedule = (
    freq: number,
    delayMs: number,
    durMs: number,
    type: OscillatorType = 'sine',
    vol = 0.22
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
    schedule(523.25, 0, 260, 'sine', 0.18);
    schedule(659.25, 220, 260, 'sine', 0.19);
    schedule(783.99, 440, 340, 'sine', 0.21);
    schedule(1046.5, 760, 480, 'triangle', 0.24);
  } else if (tone === 'bell') {
    schedule(880, 0, 320, 'triangle', 0.22);
    schedule(1174.66, 360, 420, 'triangle', 0.22);
  } else if (tone === 'pulse') {
    schedule(784, 0, 140, 'square', 0.12);
    schedule(784, 190, 140, 'square', 0.12);
    schedule(987.77, 380, 220, 'square', 0.14);
  } else {
    schedule(440, 0, 450, 'sine', 0.17);
    schedule(554.37, 140, 450, 'sine', 0.17);
    schedule(659.25, 280, 500, 'sine', 0.18);
  }
  return true;
}

/**
 * Starts a repeating alarm tone + vibration loop with Web Audio -> HTMLAudioElement fallback.
 */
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

    const webAudioPlayed = await playTonePattern(tone);
    if (webAudioPlayed) {
      onAudioBlocked?.(false);
      return;
    }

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
