/**
 * @module core/ambientAudio
 * Procedural offline Web Audio ambient soundscapes (rain, lo-fi brown noise,
 * hearth fireplace) requiring zero external audio assets.
 */

import { logEvent } from './errorLogger';

export type AmbientPreset = 'off' | 'rain' | 'brown' | 'fireplace';

class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private crackleTimer: number | null = null;
  private preset: AmbientPreset = 'off';
  private volume = 0.35;

  private ensureContext(): AudioContext | null {
    try {
      if (!this.ctx) {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!Ctx) return null;
        this.ctx = new Ctx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch (err) {
      logEvent(
        'warn',
        'core/ambientAudio',
        err instanceof Error ? err.message : 'Ambient AudioContext unavailable'
      );
      return null;
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds = 3): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const output = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      output[i] = lastOut * 3.2;
    }
    return buffer;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds = 3): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const output = buffer.getChannelData(0);
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  /** Stops all playing ambient generators and cleans up audio nodes. */
  public stop() {
    if (this.crackleTimer !== null) {
      window.clearInterval(this.crackleTimer);
      this.crackleTimer = null;
    }
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as AudioBufferSourceNode).stop === 'function') {
          (node as AudioBufferSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // ignore cleanup errors
      }
    }
    this.activeNodes = [];
    this.masterGain = null;
    this.preset = 'off';
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.volume * 0.35,
        this.ctx.currentTime,
        0.08
      );
    }
  }

  /** Starts a filtered procedural noise preset at the requested master volume. */
  public start(preset: AmbientPreset, volume = this.volume) {
    this.stop();
    this.volume = Math.max(0, Math.min(1, volume));
    if (preset === 'off') return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const master = ctx.createGain();
    master.gain.setValueAtTime(this.volume * 0.35, ctx.currentTime);
    master.connect(ctx.destination);
    this.masterGain = master;
    this.preset = preset;

    if (preset === 'rain') {
      const source = ctx.createBufferSource();
      source.buffer = this.createPinkNoiseBuffer(ctx, 4);
      source.loop = true;

      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 320;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 3400;

      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(master);
      source.start();
      this.activeNodes.push(source, highpass, lowpass, master);
    } else if (preset === 'brown') {
      const source = ctx.createBufferSource();
      source.buffer = this.createNoiseBuffer(ctx, 4);
      source.loop = true;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 520;

      source.connect(lowpass);
      lowpass.connect(master);
      source.start();
      this.activeNodes.push(source, lowpass, master);
    } else if (preset === 'fireplace') {
      const source = ctx.createBufferSource();
      source.buffer = this.createNoiseBuffer(ctx, 4);
      source.loop = true;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 380;

      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.75;

      source.connect(lowpass);
      lowpass.connect(rumbleGain);
      rumbleGain.connect(master);
      source.start();
      this.activeNodes.push(source, lowpass, rumbleGain, master);

      this.crackleTimer = window.setInterval(() => {
        if (!this.ctx || !this.masterGain || Math.random() > 0.45) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = 900 + Math.random() * 1900;
        const now = this.ctx.currentTime;
        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(0.08, now + 0.006);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.05);
      }, 280);
    }
  }

  public getPreset(): AmbientPreset {
    return this.preset;
  }
}

export const ambientAudio = new AmbientSoundEngine();
