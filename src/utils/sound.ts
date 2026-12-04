/**
 * Crisp Web Audio tactile synthesizer for booth feedback.
 * Fails silently in headless browsers or when muted.
 */
class ArenaAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(next: boolean): void {
    this.muted = next;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(40, endFreq),
          now + durationSec
        );
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // Ignore audio hardware blocks
    }
  }

  public playSelect(): void {
    this.playTone(540, 620, 0.045, "triangle", 0.04);
  }

  public playCommit(): void {
    this.playTone(320, 480, 0.07, "sine", 0.06);
  }

  public playEmp(): void {
    this.playTone(880, 210, 0.14, "sawtooth", 0.055);
  }

  public playBeaconLock(): void {
    this.playTone(523.25, 523.25, 0.09, "triangle", 0.06, 0);
    this.playTone(783.99, 783.99, 0.14, "triangle", 0.065, 0.07);
  }

  public playSurgeAlert(): void {
    this.playTone(440, 440, 0.09, "sine", 0.06, 0);
    this.playTone(659.25, 659.25, 0.12, "sine", 0.06, 0.09);
  }

  public playVictory(): void {
    this.playTone(523.25, 523.25, 0.12, "triangle", 0.065, 0);
    this.playTone(659.25, 659.25, 0.12, "triangle", 0.065, 0.09);
    this.playTone(783.99, 783.99, 0.22, "triangle", 0.07, 0.18);
  }
}

export const arenaAudio = new ArenaAudio();
