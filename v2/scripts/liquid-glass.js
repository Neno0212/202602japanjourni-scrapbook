(() => {
  'use strict';

  /**
   * Real Optical Liquid Glass SVG Displacement Engine (v6.0)
   * Generates Snell's-law / SDF convex-squircle displacement maps for
   * backdrop-filter: url(#...) on Chromium, plus a physical porous ink-stamp
   * SVG filter (#ink-stamp-grain) for Japanese vermilion hanko seals.
   */

  function buildConvexDisplacementMap(w, h, radius, bezel) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const hw = w / 2;
    const hh = h / 2;
    const r = Math.min(radius, hw, hh);

    const sdf = (x, y) => {
      const qx = Math.abs(x - hw) - (hw - r);
      const qy = Math.abs(y - hh) - (hh - r);
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
    };

    // Apple-style convex squircle derivative profile: smooth interior, sharp optical rim
    const rimProfile = (u) => {
      const t = Math.max(0, Math.min(1, u)); // 1 at outer rim, 0 at interior edge of bezel
      return Math.pow(t, 2.2) * (1 - 0.18 * (1 - t));
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const inset = -sdf(x + 0.5, y + 0.5);
        let dx = 0;
        let dy = 0;
        if (inset > 0 && inset < bezel) {
          const nx = sdf(x + 1.5, y + 0.5) - sdf(x - 0.5, y + 0.5);
          const ny = sdf(x + 0.5, y + 1.5) - sdf(x + 0.5, y - 0.5);
          const len = Math.hypot(nx, ny) || 1;
          const strength = rimProfile(1 - inset / bezel);
          // Convex refraction bends rays inward along the surface normal
          dx = (-nx / len) * strength;
          dy = (-ny / len) * strength;
        }
        const idx = (y * w + x) * 4;
        data[idx] = Math.round(128 + dx * 127);
        data[idx + 1] = Math.round(128 + dy * 127);
        data[idx + 2] = 128;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL('image/png');
  }

  function buildSpecularRimMap(w, h, radius, bezel) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const hw = w / 2;
    const hh = h / 2;
    const r = Math.min(radius, hw, hh);
    const lx = -0.58;
    const ly = -0.81;

    const sdf = (x, y) => {
      const qx = Math.abs(x - hw) - (hw - r);
      const qy = Math.abs(y - hh) - (hh - r);
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const inset = -sdf(x + 0.5, y + 0.5);
        let alpha = 0;
        if (inset > 0 && inset < bezel) {
          const nx = sdf(x + 1.5, y + 0.5) - sdf(x - 0.5, y + 0.5);
          const ny = sdf(x + 0.5, y + 1.5) - sdf(x + 0.5, y - 0.5);
          const len = Math.hypot(nx, ny) || 1;
          const dot = Math.max(0, (nx / len) * lx + (ny / len) * ly);
          const rim = Math.pow(1 - inset / bezel, 2.6);
          const counter = Math.max(0, -(nx / len) * lx - (ny / len) * ly) * 0.25;
          alpha = Math.min(1, rim * (dot * 0.85 + counter));
        }
        const idx = (y * w + x) * 4;
        data[idx] = 255;
        data[idx + 1] = 253;
        data[idx + 2] = 248;
        data[idx + 3] = Math.round(alpha * 195);
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL('image/png');
  }

  function injectSvgDefs() {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none;overflow:hidden;';

    const knobDisp = buildConvexDisplacementMap(56, 56, 28, 19);
    const knobSpec = buildSpecularRimMap(56, 56, 28, 12);
    const pillDisp = buildConvexDisplacementMap(144, 38, 19, 11);
    const pillSpec = buildSpecularRimMap(144, 38, 19, 7);
    const dockDisp = buildConvexDisplacementMap(540, 48, 24, 15);
    const dockSpec = buildSpecularRimMap(540, 48, 24, 9);

    svg.innerHTML = `
      <defs>
        <!-- Porous Hand-Stamped Vermilion Ink Grain Filter -->
        <filter id="ink-stamp-grain" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.065 0.085" numOctaves="3" seed="11" result="noise"/>
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.35" xChannelSelector="R" yChannelSelector="G" result="bleed"/>
          <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="7" result="pores"/>
          <feColorMatrix in="pores" type="matrix"
            values="0 0 0 0 1
                    0 0 0 0 1
                    0 0 0 0 1
                    0 0 0 0.42 0.72" result="poreMask"/>
          <feComposite in="bleed" in2="poreMask" operator="in"/>
        </filter>

        <!-- Liquid Glass Circular Loupe Refraction (Before/After Knob) -->
        <filter id="lg-lens-knob" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="0.6" result="soft"/>
          <feImage href="${knobDisp}" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="disp"/>
          <feDisplacementMap in="soft" in2="disp" scale="24" xChannelSelector="R" yChannelSelector="G" result="refracted"/>
          <feColorMatrix in="refracted" type="saturate" values="1.45" result="vivid"/>
          <feImage href="${knobSpec}" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="spec"/>
          <feBlend in="vivid" in2="spec" mode="screen"/>
        </filter>

        <!-- Liquid Glass Pill Refraction (Floating UI Pills & Gliding Tab Lens) -->
        <filter id="lg-lens-pill" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="1.4" result="soft"/>
          <feImage href="${pillDisp}" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="disp"/>
          <feDisplacementMap in="soft" in2="disp" scale="12" xChannelSelector="R" yChannelSelector="G" result="refracted"/>
          <feColorMatrix in="refracted" type="saturate" values="1.35" result="vivid"/>
          <feImage href="${pillSpec}" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="spec"/>
          <feBlend in="vivid" in2="spec" mode="screen"/>
        </filter>

        <!-- Liquid Glass Floating Dock Refraction (Scrubber Capsule & Lightbox Dock) -->
        <filter id="lg-lens-dock" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="2.2" result="soft"/>
          <feImage href="${dockDisp}" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="disp"/>
          <feDisplacementMap in="soft" in2="disp" scale="16" xChannelSelector="R" yChannelSelector="G" result="refracted"/>
          <feColorMatrix in="refracted" type="saturate" values="1.4" result="vivid"/>
          <feImage href="${dockSpec}" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="spec"/>
          <feBlend in="vivid" in2="spec" mode="screen"/>
        </filter>
      </defs>`;

    document.body.prepend(svg);
  }

  function detectChromiumBackdropSvg() {
    const brands = navigator.userAgentData?.brands || [];
    const hasChromium = brands.some((b) => /Chrom|Edge|Opera|Brave/i.test(b.brand));
    const isDesktopChromeUA = /Chrome\/\d+/.test(navigator.userAgent) && !/EdgA|CriOS|FxiOS|Safari\/.*Mobile/.test(navigator.userAgent);
    if (hasChromium || isDesktopChromeUA) {
      document.documentElement.classList.add('has-svg-backdrop');
    }
  }

  function bindDynamicGlassGlint() {
    if (!matchMedia('(pointer: fine)').matches) return;
    document.addEventListener('pointermove', (e) => {
      const target = e.target?.closest?.('.book-btn, .sky-toggle, .pull-tab-rail, .lightbox-top, .chapter-tab');
      if (!target) return;
      const r = target.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const gx = ((e.clientX - r.left) / r.width) * 100;
      const gy = ((e.clientY - r.top) / r.height) * 100;
      target.style.setProperty('--gx', `${gx.toFixed(1)}%`);
      target.style.setProperty('--gy', `${gy.toFixed(1)}%`);
    }, { passive: true });
  }

  function boot() {
    detectChromiumBackdropSvg();
    injectSvgDefs();
    bindDynamicGlassGlint();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
