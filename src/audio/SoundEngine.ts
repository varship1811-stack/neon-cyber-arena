export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private sfxVol = 0.65;
  private musicVol = 0.3;

  init(): void {
    if (this.ctx || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVol;
      this.sfxGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVol;
      this.musicGain.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  resume(): void {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  setVolumes(sfx: number, music: number): void {
    this.sfxVol = Math.max(0, Math.min(1, sfx));
    this.musicVol = Math.max(0, Math.min(1, music));
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVol;
    if (this.musicGain) this.musicGain.gain.value = this.musicVol;
  }

  muteAll(muted: boolean): void {
    if (this.sfxGain) this.sfxGain.gain.value = muted ? 0 : this.sfxVol;
    if (this.musicGain) this.musicGain.gain.value = muted ? 0 : this.musicVol;
  }

  private tone(
    freq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    target: 'sfx' | 'music' = 'sfx'
  ): void {
    if (!this.ctx) return;
    const out = target === 'music' ? this.musicGain : this.sfxGain;
    if (!out || out.gain.value <= 0.001) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);
    }
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playShoot(kind: 'pulse' | 'rail' | 'shotgun'): void {
    if (kind === 'pulse') {
      this.tone(720, 210, 0.08, 'sawtooth', 0.14);
    } else if (kind === 'rail') {
      this.tone(1280, 140, 0.18, 'triangle', 0.22);
      this.tone(420, 90, 0.15, 'square', 0.12);
    } else {
      this.tone(280, 70, 0.14, 'sawtooth', 0.2);
      this.tone(180, 55, 0.16, 'square', 0.16);
    }
  }

  playDash(): void {
    this.tone(320, 880, 0.12, 'sine', 0.18);
  }

  playAbility(): void {
    this.tone(240, 960, 0.24, 'sawtooth', 0.2);
    this.tone(160, 60, 0.28, 'triangle', 0.22);
  }

  playHit(): void {
    this.tone(540, 260, 0.05, 'triangle', 0.1);
  }

  playExplosion(): void {
    this.tone(150, 34, 0.34, 'sawtooth', 0.26);
    this.tone(95, 28, 0.38, 'square', 0.18);
  }

  playPickup(): void {
    this.tone(520, 980, 0.11, 'sine', 0.16);
  }

  playWave(): void {
    this.tone(330, 660, 0.25, 'triangle', 0.18);
  }

  startMusic(): void {
    if (this.musicTimer !== null || typeof window === 'undefined') return;
    this.resume();
    // Driving dark-synthwave bass + arp pattern at 136 BPM (~220ms per 8th note)
    const bassNotes = [55, 55, 65.41, 55, 73.42, 55, 82.41, 65.41];
    const arpNotes = [220, 261.63, 329.63, 440, 329.63, 261.63, 392, 329.63];

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const idx = this.musicStep % bassNotes.length;
      this.tone(bassNotes[idx], bassNotes[idx] * 0.98, 0.16, 'sawtooth', 0.12, 'music');
      if (this.musicStep % 2 === 0) {
        const a = arpNotes[(this.musicStep / 2) % arpNotes.length];
        this.tone(a, a, 0.12, 'triangle', 0.07, 'music');
      }
      this.musicStep++;
    }, 185);
  }

  stopMusic(): void {
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}
