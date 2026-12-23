(() => {
  'use strict';

  /**
   * Multi-Layer Atmospheric Canvas Renderer (v2.1)
   * Modes:
   *  - 'sunlight' : Warm morning god-rays + floating golden dust motes + subtle drifting clouds
   *  - 'dusk'     : Amber twilight wash + rising warm embers/dust
   *  - 'twilight' : Deep Tokyo 250m night bokeh orbs (warm tower orange, amber, soft cyan) + starlight shimmer
   *  - 'snow'     : 3-depth physical snowfall (far mist, mid hexagonal crystals, near soft bokeh flakes)
   *                 with sine-turbulence wind gusts and interactive pointer wake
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
      this.lastTime = performance.now();

      this.resize();
      this.seedAll();
      this.bindEvents();
      requestAnimationFrame((t) => this.loop(t));
    }

    bindEvents() {
      window.addEventListener('resize', () => this.resize(), { passive: true });
      window.addEventListener('pointermove', (e) => {
        if (this.pointer.active) {
          this.pointer.vx = (e.clientX - this.pointer.x) * 0.12;
          this.pointer.vy = (e.clientY - this.pointer.y) * 0.12;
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
      // 1. Golden dust motes (sunlight & dusk)
      this.particles = Array.from({ length: 42 }, () => ({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        r: 1.2 + Math.random() * 2.8,
        speedX: 0.08 + Math.random() * 0.22,
        speedY: -0.06 - Math.random() * 0.18,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.16 + Math.random() * 0.34
      }));

      // 2. Tokyo 250m out-of-focus night bokeh orbs
      const bokehPalette = [
        [238, 126, 72],  // Tokyo Tower warm orange
        [244, 186, 108], // Warm tungsten gold
        [120, 178, 224], // Blue hour twilight cyan
        [218, 92, 74],   // Vermilion beacon
        [245, 238, 224]  // Distant ivory city light
      ];
      this.bokehOrbs = Array.from({ length: 28 }, (_, idx) => {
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

      // 3. 3-Layer physical snowfall (far mist / mid crystals / near soft bokeh)
      const totalSnow = this.width < 640 ? 95 : 165;
      this.snowFlakes = Array.from({ length: totalSnow }, (_, i) => {
        const layer = i < totalSnow * 0.48 ? 0 : i < totalSnow * 0.84 ? 1 : 2;
        return this.makeFlake(layer, true);
      });
    }

    makeFlake(layer, initial = false) {
      // layer 0: distant fine mist, layer 1: crisp mid crystals, layer 2: near out-of-focus soft flakes
      const r = layer === 0 ? 0.9 + Math.random() * 1.1
        : layer === 1 ? 1.8 + Math.random() * 1.9
        : 4.5 + Math.random() * 6.5;
      const speedY = layer === 0 ? 0.45 + Math.random() * 0.45
        : layer === 1 ? 0.95 + Math.random() * 0.85
        : 1.55 + Math.random() * 1.15;
      const alpha = layer === 0 ? 0.26 + Math.random() * 0.24
        : layer === 1 ? 0.55 + Math.random() * 0.35
        : 0.22 + Math.random() * 0.24;
      return {
        layer,
        x: Math.random() * (this.width + 80) - 40,
        y: initial ? Math.random() * this.height : -20 - Math.random() * 40,
        r,
        speedY,
        drift: 0.15 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI,
        rotSpeed: (-0.015 + Math.random() * 0.03),
        alpha,
        pushX: 0,
        pushY: 0
      };
    }

    setAutoMode(mode) {
      if (!this.manualOverride) {
        this.mode = mode;
      }
    }

    setManualMode(mode) {
      this.manualOverride = mode;
      if (mode) this.mode = mode;
    }

    drawSunlight(ctx, t, isDusk) {
      // Volumetric diagonal warm light rays from upper-right corner
      const grad = ctx.createRadialGradient(
        this.width * 0.86, this.height * 0.08, 20,
        this.width * 0.72, this.height * 0.28, Math.max(this.width, this.height) * 0.75
      );
      if (isDusk) {
        grad.addColorStop(0, 'rgba(228, 138, 66, 0.22)');
        grad.addColorStop(0.42, 'rgba(218, 108, 64, 0.08)');
        grad.addColorStop(1, 'rgba(218, 108, 64, 0)');
      } else {
        grad.addColorStop(0, 'rgba(244, 198, 120, 0.18)');
        grad.addColorStop(0.45, 'rgba(232, 178, 102, 0.05)');
        grad.addColorStop(1, 'rgba(232, 178, 102, 0)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);

      // Floating golden dust motes
      for (const p of this.particles) {
        p.x += p.speedX + Math.sin(t * 0.0007 + p.phase) * 0.18;
        p.y += p.speedY;
        if (p.y < -12) { p.y = this.height + 12; p.x = Math.random() * this.width; }
        if (p.x > this.width + 12) p.x = -12;

        const twinkle = 0.65 + 0.35 * Math.sin(t * 0.002 + p.phase);
        const a = p.alpha * twinkle * (isDusk ? 1.25 : 0.9);
        ctx.beginPath();
        ctx.fillStyle = isDusk
          ? `rgba(216, 114, 52, ${a.toFixed(3)})`
          : `rgba(196, 146, 74, ${a.toFixed(3)})`;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawTwilightBokeh(ctx, t) {
      // Subtle horizon twilight glow at bottom edge
      const horizon = ctx.createLinearGradient(0, 0, 0, this.height);
      horizon.addColorStop(0, 'rgba(24, 46, 86, 0.18)');
      horizon.addColorStop(0.7, 'rgba(17, 23, 38, 0)');
      horizon.addColorStop(1, 'rgba(214, 102, 62, 0.12)');
      ctx.fillStyle = horizon;
      ctx.fillRect(0, 0, this.width, this.height);

      const px = this.pointer.active ? (this.pointer.x / this.width - 0.5) * 28 : 0;
      const py = this.pointer.active ? (this.pointer.y / this.height - 0.5) * 18 : 0;

      for (const orb of this.bokehOrbs) {
        orb.x += orb.vx;
        orb.y += orb.vy;
        if (orb.y < -orb.r * 2) { orb.y = this.height + orb.r; orb.x = Math.random() * this.width; }
        if (orb.x < -orb.r * 2) orb.x = this.width + orb.r;
        if (orb.x > this.width + orb.r * 2) orb.x = -orb.r;

        const ox = orb.x - px * orb.depth;
        const oy = orb.y - py * orb.depth;
        const pulse = 0.72 + 0.28 * Math.sin(t * 0.0014 + orb.phase);
        const [r, g, b] = orb.col;
        const a = orb.baseAlpha * pulse;

        const gOrb = ctx.createRadialGradient(ox, oy, 0, ox, oy, orb.r);
        gOrb.addColorStop(0, `rgba(${r},${g},${b},${(a * 1.4).toFixed(3)})`);
        gOrb.addColorStop(0.68, `rgba(${r},${g},${b},${(a * 0.65).toFixed(3)})`);
        gOrb.addColorStop(0.92, `rgba(${r},${g},${b},${(a * 0.85).toFixed(3)})`); // subtle optical bokeh ring!
        gOrb.addColorStop(1, `rgba(${r},${g},${b},0)`);

        ctx.beginPath();
        ctx.fillStyle = gOrb;
        ctx.arc(ox, oy, orb.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawSnow(ctx, t) {
      const isDarkPaper = document.body.classList.contains('mood-twilight') || document.body.classList.contains('mood-lamp');
      const windGust = Math.sin(t * 0.00045) * 0.55 + Math.cos(t * 0.0011) * 0.28;

      for (const f of this.snowFlakes) {
        // Pointer wind wake interaction
        if (this.pointer.active) {
          const dx = f.x - this.pointer.x;
          const dy = f.y - this.pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 130 && dist > 1) {
            const force = (1 - dist / 130) * (0.45 + f.layer * 0.35);
            f.pushX += (dx / dist) * force + this.pointer.vx * 0.08;
            f.pushY += (dy / dist) * force * 0.4;
          }
        }
        f.pushX *= 0.94;
        f.pushY *= 0.94;

        const swirl = Math.sin(t * 0.0012 + f.phase) * (0.35 + f.layer * 0.22);
        f.x += f.drift + windGust * (0.4 + f.layer * 0.45) + swirl + f.pushX;
        f.y += f.speedY + f.pushY;
        f.rot += f.rotSpeed;

        if (f.y > this.height + 24 || f.x > this.width + 45 || f.x < -45) {
          Object.assign(f, this.makeFlake(f.layer, false));
        }

        // On warm cream paper, give snowflakes a delicate ice-slate halo so they stay visible and painterly
        const baseRGB = isDarkPaper ? '240, 247, 255' : '150, 174, 198';
        const coreRGB = isDarkPaper ? '255, 255, 255' : '255, 255, 255';

        if (f.layer === 2) {
          // Near out-of-focus soft bokeh snowflake
          const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
          g.addColorStop(0, `rgba(${coreRGB}, ${(f.alpha * 1.15).toFixed(3)})`);
          g.addColorStop(0.55, `rgba(${baseRGB}, ${(f.alpha * 0.65).toFixed(3)})`);
          g.addColorStop(1, `rgba(${baseRGB}, 0)`);
          ctx.beginPath();
          ctx.fillStyle = g;
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        } else if (f.layer === 1) {
          // Crisp 6-spoke crystal glint
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.rotate(f.rot);
          ctx.strokeStyle = isDarkPaper
            ? `rgba(244, 250, 255, ${f.alpha.toFixed(3)})`
            : `rgba(116, 146, 174, ${(f.alpha * 0.82).toFixed(3)})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          for (let k = 0; k < 3; k++) {
            const ang = (k * Math.PI) / 3;
            ctx.moveTo(Math.cos(ang) * -f.r, Math.sin(ang) * -f.r);
            ctx.lineTo(Math.cos(ang) * f.r, Math.sin(ang) * f.r);
          }
          ctx.stroke();
          ctx.beginPath();
          ctx.fillStyle = `rgba(${coreRGB}, ${(f.alpha * 0.9).toFixed(3)})`;
          ctx.arc(0, 0, f.r * 0.36, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          // Distant atmospheric mist flake
          ctx.beginPath();
          ctx.fillStyle = isDarkPaper
            ? `rgba(235, 245, 255, ${f.alpha.toFixed(3)})`
            : `rgba(130, 156, 182, ${(f.alpha * 0.78).toFixed(3)})`;
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    loop(now) {
      if (!this.running) return;
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);

      if (!document.body.classList.contains('quiet-mode')) {
        if (this.mode === 'snow') {
          this.drawSnow(ctx, now);
        } else if (this.mode === 'twilight' || this.mode === 'lamp') {
          this.drawTwilightBokeh(ctx, now);
        } else if (this.mode === 'dusk') {
          this.drawSunlight(ctx, now, true);
        } else {
          this.drawSunlight(ctx, now, false);
        }
      }

      this.lastTime = now;
      requestAnimationFrame((t) => this.loop(t));
    }
  }

  window.AtmosphereEngine = AtmosphereEngine;
})();
