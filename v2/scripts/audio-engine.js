(() => {
  'use strict';

  /**
   * Procedural Web Audio Foley + Original Winter Piano BGM Controller (v3.1)
   */
  class BookAudioEngine {
    constructor() {
      this.ctx = null;
      this.bgm = new Audio('assets/winter-journi-bgm.mp3');
      this.bgm.loop = true;
      this.bgm.preload = 'none';
      this.bgm.volume = 0.52;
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
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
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

    playWlfLatch() {
      if (!this.canPlayFoley()) return;
      const ctx = this.ensureContext();
      if (!ctx || !this.noiseBuffer) return;
      const now = ctx.currentTime;
      // Metallic spring hood pop ("ka-da")
      [0, 0.055].forEach((off, idx) => {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = idx === 0 ? 3200 : 1850;
        bp.Q.value = 3.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(idx === 0 ? 0.12 : 0.16, now + off);
        g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.045);
        src.connect(bp).connect(g).connect(ctx.destination);
        src.start(now + off);
        src.stop(now + off + 0.05);
      });
    }

    playFocusBeep() {
      if (!this.canPlayFoley()) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Authentic crisp camera AF-lock double beep
      [0, 0.095].forEach((off) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2480, now + off);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now + off);
        g.gain.linearRampToValueAtTime(0.055, now + off + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.072);
        osc.connect(g).connect(ctx.destination);
        osc.start(now + off);
        osc.stop(now + off + 0.078);
      });
    }

    playPentaxShutter() {
      if (!this.canPlayFoley()) return;
      const ctx = this.ensureContext();
      if (!ctx || !this.noiseBuffer) return;
      const now = ctx.currentTime;
      const thump = (offset, f0, f1, vol) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f0, now + offset);
        osc.frequency.exponentialRampToValueAtTime(f1, now + offset + 0.07);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 580;
        const g = ctx.createGain();
        g.gain.setValueAtTime(vol, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.095);
        osc.connect(lp).connect(g).connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.1);
      };
      thump(0, 215, 58, 0.24);
      thump(0.08, 178, 48, 0.2);
      const clickSrc = ctx.createBufferSource();
      clickSrc.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2600;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.1, now + 0.02);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      clickSrc.connect(bp).connect(cg).connect(ctx.destination);
      clickSrc.start(now + 0.02);
      clickSrc.stop(now + 0.07);
    }

    playOmikujiShake() {
      if (!this.canPlayFoley()) return;
      const ctx = this.ensureContext();
      if (!ctx || !this.noiseBuffer) return;
      const now = ctx.currentTime;
      // Wooden box + bamboo sticks rattle
      [0, 0.075, 0.16, 0.24].forEach((off, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420 + idx * 65, now + off);
        osc.frequency.exponentialRampToValueAtTime(180, now + off + 0.04);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.1, now + off);
        g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.05);
        osc.connect(g).connect(ctx.destination);
        osc.start(now + off);
        osc.stop(now + off + 0.055);
      });
    }

    playBirdChirp() {
      if (!this.canPlayFoley()) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Delicate Shima Enaga double chirp
      [0, 0.14].forEach((off) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2900, now + off);
        osc.frequency.exponentialRampToValueAtTime(4150, now + off + 0.055);
        osc.frequency.exponentialRampToValueAtTime(3400, now + off + 0.095);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now + off);
        g.gain.linearRampToValueAtTime(0.055, now + off + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.105);
        osc.connect(g).connect(ctx.destination);
        osc.start(now + off);
        osc.stop(now + off + 0.11);
      });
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
