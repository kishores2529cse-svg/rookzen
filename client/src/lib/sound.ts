// Original synthesized Web Audio API chess sounds for RookZen.
// No external audio files or third-party copyrighted samples are used.

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return null;
    audioCtx = new AudioContextCtor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export type ChessSoundType = 'move' | 'capture' | 'castle' | 'check' | 'gameEnd' | 'win' | 'tick' | 'start';

export function playChessSound(type: ChessSoundType, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;

  switch (type) {
    case 'move': {
      // Soft wooden piece knock
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.055);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
      break;
    }

    case 'capture': {
      // Crisp double-layered wooden clack
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(74, now + 0.08);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);

      const noise = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      }
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.12, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
      break;
    }

    case 'castle': {
      playWoodKnock(ctx, now, 220, 0.16);
      playWoodKnock(ctx, now + 0.085, 270, 0.15);
      break;
    }

    case 'check': {
      // Subtle warm muted bell harmonic
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
      playWoodKnock(ctx, now, 250, 0.14);
      break;
    }

    case 'start': {
      playTone(ctx, now, 392, 0.08, 0.14);
      playTone(ctx, now + 0.075, 523.25, 0.1, 0.2);
      break;
    }

    case 'gameEnd': {
      playTone(ctx, now, 329.63, 0.09, 0.24);
      playTone(ctx, now + 0.08, 392, 0.09, 0.28);
      playTone(ctx, now + 0.16, 493.88, 0.07, 0.34);
      break;
    }

    case 'win': {
      playTone(ctx, now, 392.0, 0.1, 0.22);
      playTone(ctx, now + 0.07, 493.88, 0.1, 0.26);
      playTone(ctx, now + 0.14, 587.33, 0.1, 0.32);
      playTone(ctx, now + 0.22, 783.99, 0.08, 0.42);
      break;
    }

    case 'tick': {
      playTone(ctx, now, 880, 0.035, 0.04);
      break;
    }
  }
}

function playWoodKnock(ctx: AudioContext, at: number, freq: number, volume: number): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, at);
  osc.frequency.exponentialRampToValueAtTime(88, at + 0.055);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + 0.065);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(at);
  osc.stop(at + 0.07);
}

function playTone(
  ctx: AudioContext,
  at: number,
  freq: number,
  volume: number,
  duration: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, at);
  gain.gain.setValueAtTime(0.001, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(at);
  osc.stop(at + duration + 0.02);
}
