(() => {
  'use strict';

  /**
   * Multi-Layer Atmospheric Canvas Renderer (v9.0 Cinematic Weather & Snowdrift Engine)
   * Modes:
   *  - 'sunlight'    : Warm morning god-rays + floating golden dust motes
   *  - 'dusk'        : Golden hour amber wash + warm dust
   *  - 'twilight'    : Tokyo 250m & Hakodate million-dollar optical bokeh orbs
   *  - 'snow-light'  : Day 2 Tokyo delicate first snow — calm drifting dendritic crystals
   *  - 'snow-medium' / 'snow' : Day 3 Shibuya heavy snowfall — lush 3-depth flakes + gentle drift
   *  - 'blizzard'    : Hokkaido fierce snowstorm — surging icy gusts, wind streaks + live bottom snowbank
   *  - 'cyber'       : Akihabara subtle indigo + Nixie amber & cyan micro-bokeh
   *  - 'miku'        : New Chitose Snow Miku mint-ice & diamond-dust sparkles
   *  - 'dawn'        : Soft Incheon dawn peach-rose atmospheric mist
   */
  class AtmosphereEngine {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.mode = 'sunlight';
      this.manualOverride = null;
      this.width = 0;
      this.height = 0;
      this.dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      this.running = true;
      this.pointer = { x: -999, y: -999, vx: 0, vy: 0, active: false };
      this.particles = [];
      this.bokehOrbs = [];
      this.snowFlakes = [];
      this.windStreaks = [];
      this.driftNodes = new Float32Array(40);
      this.driftSeed = Array.from({ length: 40 }, (_, i) =>
        0.72 + 0.28 * Math.sin(i * 0.48) + 0.16 * Math.cos(i * 1.15)
      );

      this.resize();
      this.seedAll();
      this.bindEvents();
      requestAnimationFrame((t) => this.loop(t));
    }

    bindEvents() {
      window.addEventListener('resize', () => this.resize(), { passive: true });
      window.addEventListener('pointermove', (e) => {
        if (this.pointer.active) {
          this.pointer.vx = (e.clientX - this.pointer.x) * 0.14;
          this.pointer.vy = (e.clientY - this.pointer.y) * 0.14;
        }
        this.pointer.x = e.clientX;
        this.pointer.y = e.clientY;
        this.pointer.active = true;
      }, { passive: true });
      document.addEventListener('pointerleave', () => {
        this.pointer.active = false;
        this.pointer.vx = 0;
        this.pointer.vy = 0;
      });
    }

    resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = Math.max(1, Math.round(this.width * this.dpr));
      this.canvas.height = Math.max(1, Math.round(this.height * this.dpr));
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    seedAll() {
      this.particles = Array.from({ length: 44 }, () => ({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        r: 1.2 + Math.random() * 2.8,
        speedX: 0.08 + Math.random() * 0.22,
        speedY: -0.06 - Math.random() * 0.18,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.16 + Math.random() * 0.34
      }));

      const bokehPalette = [
        [238, 126, 72],
        [244, 186, 108],
        [120, 178, 224],
        [218, 92, 74],
        [245, 238, 224]
      ];
      this.bokehOrbs = Array.from({ length: 30 }, (_, idx) => {
        const col = bokehPalette[idx % bokehPalette.length];
        const depth = 0.35 + Math.random() * 0.85;
        return {
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          r: (14 + Math.random() * 44) * depth,
          depth,
          col,
          vx: (-0.12 + Math.random() * 0.24) * depth,
          vy: (-0.08 - Math.random() * 0.16) * depth,
          phase: Math.random() * Math.PI * 2,
          baseAlpha: 0.045 + Math.random() * 0.085
        };
      });

      // Pool 310 flakes; tier renderer smoothly activates subset based on weather intensity
      const maxSnow = this.width < 640 ? 150 : 310;
      this.snowFlakes = Array.from({ length: maxSnow }, (_, i) => {
        const layer = i < maxSnow * 0.45 ? 0 : i < maxSnow * 0.83 ? 1 : 2;
        return this.makeFlake(layer, true);
      });

      this.windStreaks = Array.from({ length: 18 }, () => ({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        len: 90 + Math.random() * 170,
        speed: 5.5 + Math.random() * 5.2,
        alpha: 0.06 + Math.random() * 0.12,
        curve: -16 + Math.random() * 32,
        phase: Math.random() * Math.PI * 2
      }));
    }

    makeFlake(layer, initial = false) {
      const r = layer === 0 ? 0.9 + Math.random() * 1.25
        : layer === 1 ? 2.1 + Math.random() * 2.5
        : 5.0 + Math.random() * 7.8;
      const speedY = layer === 0 ? 0.4 + Math.random() * 0.45
        : layer === 1 ? 0.9 + Math.random() * 0.9
        : 1.45 + Math.random() * 1.2;
      const alpha = layer === 0 ? 0.28 + Math.random() * 0.28
        : layer === 1 ? 0.58 + Math.random() * 0.36
        : 0.22 + Math.random() * 0.26;
      return {
        layer,
        x: Math.random() * (this.width + 160) - 80,
        y: initial ? Math.random() * this.height : -20 - Math.random() * 48,
        r,
        speedY,
        drift: 0.12 + Math.random() * 0.42,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI,
        rotSpeed: -0.018 + Math.random() * 0.036,
        alpha,
        crystal: Math.random() < 0.62,
        pushX: 0,
        pushY: 0
      };
    }

    syncBodySnowTier() {
      const m = this.mode;
      const tier = m === 'blizzard' ? 'blizzard'
        : (m === 'snow-medium' || m === 'snow') ? 'medium'
        : m === 'snow-light' ? 'light'
        : m === 'miku' ? 'miku'
        : 'none';
      if (document.body.dataset.snowTier !== tier) {
        document.body.dataset.snowTier = tier;
      }
    }

    setAutoMode(mode) {
      if (!this.manualOverride) {
        this.mode = mode || 'sunlight';
        this.syncBodySnowTier();
      }
    }

    setManualMode(mode) {
      this.manualOverride = mode;
      if (mode) this.mode = mode;
      this.syncBodySnowTier();
    }

    drawSunlight(ctx, t, variant) {
      const grad = ctx.createRadialGradient(
        this.width * 0.86, this.height * 0.08, 20,
        this.width * 0.72, this.height * 0.28, Math.max(this.width, this.height) * 0.78
      );
      if (variant === 'dusk') {
        grad.addColorStop(0, 'rgba(228, 138, 66, 0.22)');
        grad.addColorStop(0.45, 'rgba(218, 108, 64, 0.08)');
        grad.addColorStop(1, 'rgba(218, 108, 64, 0)');
      } else if (variant === 'dawn') {
        grad.addColorStop(0, 'rgba(238, 174, 158, 0.24)');
        grad.addColorStop(0.48, 'rgba(244, 210, 178, 0.10)');
        grad.addColorStop(1, 'rgba(244, 210, 178, 0)');
      } else {
        grad.addColorStop(0, 'rgba(244, 198, 120, 0.18)');
        grad.addColorStop(0.45, 'rgba(232, 178, 102, 0.05)');
        grad.addColorStop(1, 'rgba(232, 178, 102, 0)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);

      for (const p of this.particles) {
        p.x += p.speedX + Math.sin(t * 0.0007 + p.phase) * 0.18;
        p.y += p.speedY;
        if (p.y < -12) { p.y = this.height + 12; p.x = Math.random() * this.width; }
        if (p.x > this.width + 12) p.x = -12;

        const twinkle = 0.65 + 0.35 * Math.sin(t * 0.002 + p.phase);
        const a = p.alpha * twinkle * (variant === 'dusk' ? 1.25 : 0.9);
        ctx.beginPath();
        ctx.fillStyle = variant === 'dusk'
          ? `rgba(216, 114, 52, ${a.toFixed(3)})`
          : variant === 'dawn'
          ? `rgba(216, 132, 116, ${a.toFixed(3)})`
          : `rgba(196, 146, 74, ${a.toFixed(3)})`;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawBokeh(ctx, t, variant) {
      const horizon = ctx.createLinearGradient(0, 0, 0, this.height);
      if (variant === 'cyber') {
        horizon.addColorStop(0, 'rgba(18, 16, 42, 0.22)');
        horizon.addColorStop(0.65, 'rgba(12, 14, 28, 0)');
        horizon.addColorStop(1, 'rgba(84, 212, 224, 0.11)');
      } else {
        horizon.addColorStop(0, 'rgba(24, 46, 86, 0.18)');
        horizon.addColorStop(0.7, 'rgba(17, 23, 38, 0)');
        horizon.addColorStop(1, 'rgba(214, 102, 62, 0.12)');
      }
      ctx.fillStyle = horizon;
      ctx.fillRect(0, 0, this.width, this.height);

      const px = this.pointer.active ? (this.pointer.x / this.width - 0.5) * 28 : 0;
      const py = this.pointer.active ? (this.pointer.y / this.height - 0.5) * 18 : 0;

      const cyberPalette = [
        [246, 148, 62],
        [86, 220, 230],
        [192, 116, 242],
        [238, 104, 148]
      ];

      for (let i = 0; i < this.bokehOrbs.length; i++) {
        const orb = this.bokehOrbs[i];
        orb.x += orb.vx;
        orb.y += orb.vy;
        if (orb.y < -orb.r * 2) { orb.y = this.height + orb.r; orb.x = Math.random() * this.width; }
        if (orb.x < -orb.r * 2) orb.x = this.width + orb.r;
        if (orb.x > this.width + orb.r * 2) orb.x = -orb.r;

        const ox = orb.x - px * orb.depth;
        const oy = orb.y - py * orb.depth;
        const pulse = 0.72 + 0.28 * Math.sin(t * 0.0014 + orb.phase);
        const [r, g, b] = variant === 'cyber' ? cyberPalette[i % cyberPalette.length] : orb.col;
        const a = orb.baseAlpha * pulse;

        const gOrb = ctx.createRadialGradient(ox, oy, 0, ox, oy, orb.r);
        gOrb.addColorStop(0, `rgba(${r},${g},${b},${(a * 1.4).toFixed(3)})`);
        gOrb.addColorStop(0.68, `rgba(${r},${g},${b},${(a * 0.65).toFixed(3)})`);
        gOrb.addColorStop(0.92, `rgba(${r},${g},${b},${(a * 0.85).toFixed(3)})`);
        gOrb.addColorStop(1, `rgba(${r},${g},${b},0)`);

        ctx.beginPath();
        ctx.fillStyle = gOrb;
        ctx.arc(ox, oy, orb.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawDendriticCrystal(ctx, x, y, r, rot, strokeStyle, coreStyle) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = r > 3.2 ? 0.95 : 0.8;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (k * Math.PI) / 3;
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        ctx.moveTo(0, 0);
        ctx.lineTo(cos * r, sin * r);
        if (r > 2.6) {
          const bx = cos * r * 0.58;
          const by = sin * r * 0.58;
          const bLen = r * 0.34;
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(ang + 0.58) * bLen, by + Math.sin(ang + 0.58) * bLen);
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(ang - 0.58) * bLen, by + Math.sin(ang - 0.58) * bLen);
        }
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.fillStyle = coreStyle;
      ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawSnowBank(ctx, isDarkPaper, isMiku) {
      const n = this.driftNodes.length;
      let maxH = 0;
      for (let i = 0; i < n; i++) if (this.driftNodes[i] > maxH) maxH = this.driftNodes[i];
      if (maxH < 0.8) return;

      const stepX = this.width / (n - 1);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, this.height);
      ctx.lineTo(0, this.height - this.driftNodes[0]);
      for (let i = 0; i < n - 1; i++) {
        const x0 = i * stepX;
        const y0 = this.height - this.driftNodes[i];
        const x1 = (i + 1) * stepX;
        const y1 = this.height - this.driftNodes[i + 1];
        const mx = (x0 + x1) * 0.5;
        const my = (y0 + y1) * 0.5;
        ctx.quadraticCurveTo(x0, y0, mx, my);
      }
      ctx.lineTo(this.width, this.height - this.driftNodes[n - 1]);
      ctx.lineTo(this.width, this.height);
      ctx.closePath();

      const bankGrad = ctx.createLinearGradient(0, this.height - maxH - 8, 0, this.height);
      if (isMiku) {
        bankGrad.addColorStop(0, 'rgba(232, 252, 250, 0.82)');
        bankGrad.addColorStop(1, 'rgba(182, 232, 228, 0.90)');
      } else if (isDarkPaper) {
        bankGrad.addColorStop(0, 'rgba(232, 242, 255, 0.78)');
        bankGrad.addColorStop(0.55, 'rgba(196, 214, 236, 0.65)');
        bankGrad.addColorStop(1, 'rgba(150, 174, 206, 0.52)');
      } else {
        bankGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
        bankGrad.addColorStop(0.55, 'rgba(236, 244, 252, 0.84)');
        bankGrad.addColorStop(1, 'rgba(218, 230, 242, 0.72)');
      }
      ctx.fillStyle = bankGrad;
      ctx.fill();

      // Subtle icy snow crust rim highlight
      ctx.strokeStyle = isDarkPaper ? 'rgba(245, 250, 255, 0.45)' : 'rgba(148, 174, 202, 0.35)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
    }

    drawSnow(ctx, t, variant) {
      const isDarkPaper = document.body.classList.contains('mood-twilight')
        || document.body.classList.contains('mood-lamp')
        || document.body.classList.contains('mood-cyber');
      const isLight = variant === 'snow-light';
      const isBlizzard = variant === 'blizzard';
      const isMiku = variant === 'miku';

      // Multi-tier snow density, wind strength & target bottom snowdrift
      const activeRatio = isLight ? 0.34 : isMiku ? 0.56 : isBlizzard ? 1.0 : 0.68;
      const activeCount = Math.max(24, Math.floor(this.snowFlakes.length * activeRatio));
      const windBase = isLight ? 0.22 : isMiku ? 0.42 : isBlizzard ? 3.2 : 0.95;
      const speedMul = isLight ? 0.62 : isMiku ? 0.78 : isBlizzard ? 1.52 : 1.05;
      const gustSurge = isBlizzard
        ? (Math.sin(t * 0.00065) * 1.45 + Math.cos(t * 0.00145) * 0.85 + 1.9)
        : isLight
        ? Math.sin(t * 0.00045) * 0.25
        : (Math.sin(t * 0.00055) * 0.65 + 0.32);

      const targetDriftMax = isBlizzard ? 34 : (variant === 'snow-medium' || variant === 'snow') ? 16 : isMiku ? 10 : 0;

      // Blizzard sweeping icy wind ribbons & cold atmospheric veil
      if (isBlizzard) {
        const chillVeil = ctx.createLinearGradient(0, 0, this.width, this.height);
        chillVeil.addColorStop(0, isDarkPaper ? 'rgba(148, 184, 224, 0.09)' : 'rgba(182, 206, 228, 0.14)');
        chillVeil.addColorStop(1, 'rgba(216, 232, 248, 0.04)');
        ctx.fillStyle = chillVeil;
        ctx.fillRect(0, 0, this.width, this.height);

        ctx.save();
        for (const st of this.windStreaks) {
          st.x += st.speed * (1.1 + gustSurge * 0.22);
          st.y += 1.35 + Math.sin(t * 0.002 + st.phase) * 0.45;
          if (st.x - st.len > this.width + 40 || st.y > this.height + 40) {
            st.x = -st.len - Math.random() * 140;
            st.y = Math.random() * this.height * 0.92;
          }
          const g = ctx.createLinearGradient(st.x - st.len, st.y - st.curve * 0.4, st.x, st.y);
          const col = isDarkPaper ? '230, 242, 255' : '152, 178, 204';
          g.addColorStop(0, `rgba(${col}, 0)`);
          g.addColorStop(0.55, `rgba(${col}, ${st.alpha.toFixed(3)})`);
          g.addColorStop(1, `rgba(${col}, 0)`);
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(st.x - st.len, st.y - st.curve * 0.45);
          ctx.quadraticCurveTo(st.x - st.len * 0.5, st.y - st.curve, st.x, st.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Gently build organic bottom snowbank + let mouse kick snow off it
      for (let i = 0; i < this.driftNodes.length; i++) {
        const target = targetDriftMax * this.driftSeed[i];
        this.driftNodes[i] += (target - this.driftNodes[i]) * 0.008;
        if (this.pointer.active && this.pointer.y > this.height - 90) {
          const nx = (i / (this.driftNodes.length - 1)) * this.width;
          if (Math.abs(nx - this.pointer.x) < 65) {
            this.driftNodes[i] = Math.max(2, this.driftNodes[i] - 0.55);
          }
        }
      }

      const baseRGB = isMiku ? '72, 192, 184'
        : isDarkPaper ? '240, 248, 255'
        : '132, 160, 188';
      const coreRGB = isMiku ? '228, 255, 252' : '255, 255, 255';

      for (let idx = 0; idx < activeCount; idx++) {
        const f = this.snowFlakes[idx];
        if (this.pointer.active) {
          const dx = f.x - this.pointer.x;
          const dy = f.y - this.pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 145 && dist > 1) {
            const force = (1 - dist / 145) * (0.5 + f.layer * 0.38);
            f.pushX += (dx / dist) * force + this.pointer.vx * 0.1;
            f.pushY += (dy / dist) * force * 0.45;
          }
        }
        f.pushX *= 0.94;
        f.pushY *= 0.94;

        const swirl = Math.sin(t * (isBlizzard ? 0.0022 : 0.0011) + f.phase) * (isLight ? 0.42 : 0.55 + f.layer * 0.25);
        f.x += f.drift * windBase + gustSurge * (0.35 + f.layer * 0.48) + swirl + f.pushX;
        f.y += f.speedY * speedMul + f.pushY;
        f.rot += f.rotSpeed * (isBlizzard ? 1.8 : 1.0);

        if (f.y > this.height + 24 || f.x > this.width + 80 || f.x < -80) {
          // Deposit tiny snow puff into bottom snowdrift when flake lands!
          if (f.y > this.height - 16 && f.x >= 0 && f.x <= this.width) {
            const bIdx = Math.min(this.driftNodes.length - 1, Math.max(0, Math.floor((f.x / this.width) * this.driftNodes.length)));
            this.driftNodes[bIdx] = Math.min(targetDriftMax * 1.25, this.driftNodes[bIdx] + (isBlizzard ? 0.28 : 0.1));
          }
          Object.assign(f, this.makeFlake(f.layer, false));
          if (isBlizzard && Math.random() < 0.48) {
            f.x = -24;
            f.y = Math.random() * this.height;
          }
        }

        const flakeScale = isLight ? 0.82 : isBlizzard ? 1.08 : 1.0;
        const rad = f.r * flakeScale;

        if (f.layer === 2) {
          const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rad);
          g.addColorStop(0, `rgba(${coreRGB}, ${(f.alpha * 1.18).toFixed(3)})`);
          g.addColorStop(0.55, `rgba(${baseRGB}, ${(f.alpha * 0.65).toFixed(3)})`);
          g.addColorStop(1, `rgba(${baseRGB}, 0)`);
          ctx.beginPath();
          ctx.fillStyle = g;
          ctx.arc(f.x, f.y, rad, 0, Math.PI * 2);
          ctx.fill();
        } else if (f.layer === 1) {
          const stroke = isMiku
            ? `rgba(56, 178, 170, ${(f.alpha * 0.9).toFixed(3)})`
            : isDarkPaper
            ? `rgba(244, 250, 255, ${f.alpha.toFixed(3)})`
            : `rgba(104, 138, 170, ${(f.alpha * 0.88).toFixed(3)})`;
          const core = `rgba(${coreRGB}, ${(f.alpha * 0.95).toFixed(3)})`;
          if (f.crystal) {
            this.drawDendriticCrystal(ctx, f.x, f.y, rad * 1.2, f.rot, stroke, core);
          } else {
            ctx.beginPath();
            ctx.fillStyle = core;
            ctx.arc(f.x, f.y, rad * 0.65, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          ctx.beginPath();
          ctx.fillStyle = isDarkPaper
            ? `rgba(236, 246, 255, ${f.alpha.toFixed(3)})`
            : `rgba(124, 152, 180, ${(f.alpha * 0.82).toFixed(3)})`;
          ctx.arc(f.x, f.y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      this.drawSnowBank(ctx, isDarkPaper, isMiku);
    }

    meltSnowBank(ctx) {
      let any = false;
      for (let i = 0; i < this.driftNodes.length; i++) {
        if (this.driftNodes[i] > 0.2) {
          this.driftNodes[i] *= 0.94;
          any = true;
        } else {
          this.driftNodes[i] = 0;
        }
      }
      if (any) {
        const isDark = document.body.classList.contains('mood-twilight')
          || document.body.classList.contains('mood-lamp')
          || document.body.classList.contains('mood-cyber');
        this.drawSnowBank(ctx, isDark, false);
      }
    }

    loop(now) {
      if (!this.running) return;
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);

      if (!document.body.classList.contains('quiet-mode')) {
        if (this.mode === 'snow-light' || this.mode === 'snow-medium' || this.mode === 'snow' || this.mode === 'blizzard' || this.mode === 'miku') {
          this.drawSnow(ctx, now, this.mode);
        } else {
          if (this.mode === 'twilight' || this.mode === 'lamp' || this.mode === 'cyber') {
            this.drawBokeh(ctx, now, this.mode === 'cyber' ? 'cyber' : 'twilight');
          } else if (this.mode === 'dusk' || this.mode === 'dawn') {
            this.drawSunlight(ctx, now, this.mode);
          } else {
            this.drawSunlight(ctx, now, 'sunlight');
          }
          this.meltSnowBank(ctx);
        }
      }

      requestAnimationFrame((t) => this.loop(t));
    }
  }

  window.AtmosphereEngine = AtmosphereEngine;
})();
