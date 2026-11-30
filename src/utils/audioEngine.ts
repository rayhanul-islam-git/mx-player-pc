export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_LABELS = ['32', '64', '125', '250', '500', '1K', '2K', '4K', '8K', '16K'] as const;

export const EQ_PRESETS: Record<string, number[]> = {
  Normal: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  Cinema: [3, 4, 2, 0, -1, 1, 2, 3, 2, 1],
  'Bass Boost': [6, 5, 4, 2, 0, 0, 0, 0, 1, 1],
  Vocal: [-2, -1, 0, 2, 4, 4, 3, 1, 0, -1],
  Rock: [4, 3, 1, -1, -1, 1, 3, 4, 4, 3],
  Pop: [-1, 1, 3, 4, 3, 1, 0, 1, 2, 3],
  'Night Mode': [-4, -3, -1, 2, 3, 3, 2, 0, -2, -3],
};

/**
 * MX Player Web Audio Engine:
 * Provides 10-band parametric Equalizer + Software Volume Boost up to 200% (2.0x GainNode).
 */
export class MxAudioEngine {
  private ctx: AudioContext | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private gainNode: GainNode | null = null;
  private attachedEl: HTMLVideoElement | null = null;

  attach(videoEl: HTMLVideoElement): void {
    if (this.attachedEl === videoEl && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      this.ctx = new AudioContext();
      this.source = this.ctx.createMediaElementSource(videoEl);
      this.filters = EQ_FREQUENCIES.map((freq, idx) => {
        const filter = this.ctx!.createBiquadFilter();
        filter.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.2;
        filter.gain.value = 0;
        return filter;
      });

      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = 1;

      let prev: AudioNode = this.source;
      for (const f of this.filters) {
        prev.connect(f);
        prev = f;
      }
      prev.connect(this.gainNode);
      this.gainNode.connect(this.ctx.destination);
      this.attachedEl = videoEl;
    } catch (err) {
      console.warn('[MxAudioEngine] Could not initialize Web Audio pipeline:', err);
    }
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  /**
   * Volume in percentage: 0 to 200 (0% to 200% MX Software Boost).
   */
  setVolumePercent(percent: number, muted: boolean): void {
    const clamped = Math.max(0, Math.min(200, percent));
    if (this.attachedEl) {
      // Keep native video element at 1.0 when > 100%, let GainNode boost up to 2.0x
      this.attachedEl.muted = muted;
      this.attachedEl.volume = muted ? 0 : Math.min(1, clamped / 100);
    }
    if (this.gainNode && this.ctx) {
      const boost = muted ? 0 : clamped > 100 ? clamped / 100 : 1;
      this.gainNode.gain.setTargetAtTime(boost, this.ctx.currentTime, 0.02);
    }
  }

  setEqGains(gains: number[]): void {
    if (!this.ctx) return;
    this.filters.forEach((filter, idx) => {
      const g = Math.max(-12, Math.min(12, gains[idx] ?? 0));
      filter.gain.setTargetAtTime(g, this.ctx!.currentTime, 0.02);
    });
  }

  dispose(): void {
    try {
      this.source?.disconnect();
      this.filters.forEach((f) => f.disconnect());
      this.gainNode?.disconnect();
      void this.ctx?.close();
    } catch {
      // ignore cleanup errors
    }
    this.ctx = null;
    this.source = null;
    this.filters = [];
    this.gainNode = null;
    this.attachedEl = null;
  }
}
