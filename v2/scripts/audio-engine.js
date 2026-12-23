(() => {
  'use strict';

  /**
   * Procedural Web Audio Foley + Ambient BGM Controller
   * Synthesizes delicate physical paper, stamp, and Pentax 67 shutter sounds
   * without requiring external sound-effect assets.
   */
  class BookAudioEngine {
    constructor() {
      this.ctx = null;
      this.bgm = new Audio('../assets/departure-ambient.mp3');
      this.bgm.loop = true;
      this.bgm.preload = 'none';
      this.bgm.volume = 0.45;
      this.bgmPlaying = false;
      this.foleyEnabled = true;
      this.noiseBuffer = null;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.noiseBuffer && this.ctx) {
        const length = this.ctx.sampleRate * 1.2;
        const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buffer;
      }
      return this.ctx;
    }

    async toggleBgm() {
      if (this.bgmPlaying) {
        this.bgm.pause();
        this.bgmPlaying = false;
        return false;
      }
      try {
        this.ensureContext();
        await this.bgm.play();
        this.bgmPlaying = true;
        return true;
      } catch (_) {
        this.bgmPlaying = false;
        return false;
      }
    }

    canPlayFoley() {
      return this.foleyEnabled && !document.body.classList.contains('quiet-mode');
    }

    playPaperRip() {
      if (!this.canPlayFoley()) return;
      const ctx = this.ensureContext();
      if (!ctx || !this.noiseBuffer) return;

      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1900, now);
      filter.frequency.exponentialRampToValueAtTime(3400, now + 0.16);
      filter.frequency.exponentialRampToValueAtTime(1100, now + 0.32);
      filter.Q.value = 1.6;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.04);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.14);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.2);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.36);
    }

    playVellumFlip() {
      if (!this.canPlayFoley()) return;
      const ctx = this.ensureContext();
      if (!ctx || !this.noiseBuffer) return;

      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.exponentialRampToValueAtTime(900, now + 0.24);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.065, now + 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.28);
    }

    playStampThud() {
      if (!this.canPlayFoley()) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    playPentaxShutter() {
      if (!this.canPlayFoley()) return;
      const ctx = this.ensureContext();
      if (!ctx || !this.noiseBuffer) return;

      const now = ctx.currentTime;
      // Heavy medium-format mirror slap ("kuang-kuang")
      const thump = (offset, freqStart, freqEnd, vol) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freqStart, now + offset);
        osc.frequency.exponentialRampToValueAtTime(freqEnd, now + offset + 0.065);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 620;

        const g = ctx.createGain();
        g.gain.setValueAtTime(vol, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.085);

        osc.connect(lp).connect(g).connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.09);
      };

      thump(0, 210, 62, 0.22);
      thump(0.075, 175, 52, 0.18);

      const clickSrc = ctx.createBufferSource();
      clickSrc.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2600;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.09, now + 0.02);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      clickSrc.connect(bp).connect(cg).connect(ctx.destination);
      clickSrc.start(now + 0.02);
      clickSrc.stop(now + 0.07);
    }

    playFoldClick() {
      this.playVellumFlip();
    }

    playAlarmChime() {
      if (!this.canPlayFoley()) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      [880, 1174.66].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.11);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now + idx * 0.11);
        g.gain.linearRampToValueAtTime(0.08, now + idx * 0.11 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.38);
        osc.connect(g).connect(ctx.destination);
        osc.start(now + idx * 0.11);
        osc.stop(now + idx * 0.11 + 0.4);
      });
    }
  }

  window.BookAudio = new BookAudioEngine();
})();
