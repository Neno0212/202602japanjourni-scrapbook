(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(pointer: fine)');
  const state = {
    motion: !reduceQuery.matches,
    scrollY: window.scrollY,
    webglProgress: 0,
    webglVisible: false,
    webglReady: false,
    webglFailed: false
  };

  window.__demo = { ready: false, webgl: 'loading', errors: [] };
  window.addEventListener('error', (event) => {
    window.__demo.errors.push(event.message || String(event.error || 'Unknown error'));
  });

  const motionButton = $('#motionToggle');
  function updateMotionButton() {
    document.body.classList.toggle('no-motion', !state.motion);
    motionButton.textContent = state.motion ? '动效 ON' : '动效 OFF';
    motionButton.setAttribute('aria-pressed', String(state.motion));
    const status = $('#webglStatus');
    if (status && !state.motion) status.textContent = 'STATIC / REDUCED MOTION';
    else if (status && state.webglReady) status.textContent = 'WEBGL ACTIVE · SCROLL';
  }
  motionButton.addEventListener('click', () => {
    state.motion = !state.motion;
    updateMotionButton();
    scheduleScroll();
  });
  reduceQuery.addEventListener?.('change', (event) => {
    state.motion = !event.matches;
    updateMotionButton();
  });
  updateMotionButton();

  // Reveal content only when it is close to the reading position.
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -8% 0px' });
  $$('.reveal').forEach((element) => revealObserver.observe(element));

  // Keep the small chapter rail in sync with the current scene.
  const navLinks = $$('.chapter-rail a');
  const chapterObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const chapter = entry.target.dataset.chapter;
      navLinks.forEach((link) => link.classList.toggle('active', link.dataset.nav === chapter));
    });
  }, { rootMargin: '-38% 0px -52% 0px', threshold: 0 });
  $$('[data-chapter]').forEach((section) => chapterObserver.observe(section));

  const progressBar = $('.reading-progress i');
  const cover = $('#cover');
  const coverMedia = $('.cover-media');
  const routeCard = $('.route-card');
  const routePlane = $('.route-plane');
  const routeLine = $('.route-line');
  const sunset = $('.sunset-scroll');
  const sunsetStage = $('.sunset-stage');
  const webglSection = $('.webgl-scroll');
  const webglStage = $('.webgl-stage');
  const parallaxItems = $$('[data-speed]');
  let scrollQueued = false;

  function sectionProgress(section) {
    const rect = section.getBoundingClientRect();
    const distance = Math.max(1, rect.height - window.innerHeight);
    return clamp(-rect.top / distance);
  }

  function updateScroll() {
    scrollQueued = false;
    state.scrollY = window.scrollY;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progressBar.style.transform = `scaleX(${clamp(state.scrollY / maxScroll)})`;

    if (state.motion && state.scrollY < window.innerHeight * 1.2) {
      coverMedia.style.setProperty('--cover-shift', `${state.scrollY * 0.17}px`);
    }

    if (routeCard) {
      const rect = routeCard.getBoundingClientRect();
      const p = clamp((window.innerHeight - rect.top) / (window.innerHeight + rect.height));
      const x = p * Math.max(0, routeLine.clientWidth - 48);
      routePlane.style.transform = `translateX(${x}px) rotate(10deg)`;
    }

    const sunsetP = sectionProgress(sunset);
    sunsetStage.style.setProperty('--p', sunsetP.toFixed(4));
    sunsetStage.style.setProperty('--mix', sunsetP.toFixed(4));

    state.webglProgress = sectionProgress(webglSection);
    webglStage.style.setProperty('--p', state.webglProgress.toFixed(4));
    webglStage.style.setProperty('--mix', state.webglProgress.toFixed(4));

    if (state.motion) {
      parallaxItems.forEach((item) => {
        const rect = item.getBoundingClientRect();
        if (rect.bottom < -150 || rect.top > window.innerHeight + 150) return;
        const speed = Number(item.dataset.speed || 0);
        const delta = (window.innerHeight * 0.5 - (rect.top + rect.height * 0.5)) * speed;
        item.style.setProperty('--ty', `${delta.toFixed(1)}px`);
      });
    }
  }

  function scheduleScroll() {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(updateScroll);
  }
  window.addEventListener('scroll', scheduleScroll, { passive: true });
  window.addEventListener('resize', scheduleScroll, { passive: true });

  // A small custom WebGL shader: distortion, RGB separation and a noisy develop wipe.
  const canvas = $('#webglCanvas');
  let gl = null;
  let program = null;
  let textures = [];
  let uniforms = {};
  let textureSizes = [[1800, 1200], [1800, 900]];

  function makeShader(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(message || 'Shader compilation failed');
    }
    return shader;
  }

  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`Image failed: ${url}`));
      image.src = url;
    });
  }

  function makeTexture(image, unit) {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    return texture;
  }

  function resizeWebGL() {
    if (!gl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  function renderWebGL(time = 0) {
    if (!gl || !program || textures.length !== 2) return;
    resizeWebGL();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.uniform2f(uniforms.resolution, canvas.width, canvas.height);
    gl.uniform2f(uniforms.image1, textureSizes[0][0], textureSizes[0][1]);
    gl.uniform2f(uniforms.image2, textureSizes[1][0], textureSizes[1][1]);
    gl.uniform1f(uniforms.progress, state.webglProgress);
    gl.uniform1f(uniforms.time, state.motion ? time * 0.001 : 0);
    gl.uniform1i(uniforms.tex1, 0);
    gl.uniform1i(uniforms.tex2, 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  async function initWebGL() {
    try {
      gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL is unavailable');
      const vertex = makeShader(gl.VERTEX_SHADER, `
        attribute vec2 aPosition;
        varying vec2 vUV;
        void main() {
          vUV = aPosition * 0.5 + 0.5;
          gl_Position = vec4(aPosition, 0.0, 1.0);
        }
      `);
      const fragment = makeShader(gl.FRAGMENT_SHADER, `
        precision highp float;
        varying vec2 vUV;
        uniform sampler2D uTex1;
        uniform sampler2D uTex2;
        uniform vec2 uResolution;
        uniform vec2 uImage1;
        uniform vec2 uImage2;
        uniform float uProgress;
        uniform float uTime;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        vec2 coverUV(vec2 uv, vec2 imageSize) {
          float screenRatio = uResolution.x / uResolution.y;
          float imageRatio = imageSize.x / imageSize.y;
          if (screenRatio > imageRatio) {
            uv.y = (uv.y - 0.5) * (imageRatio / screenRatio) + 0.5;
          } else {
            uv.x = (uv.x - 0.5) * (screenRatio / imageRatio) + 0.5;
          }
          return uv;
        }
        void main() {
          float p = smoothstep(0.02, 0.98, uProgress);
          float wave = sin(p * 3.14159265);
          float n = noise(vUV * 7.0 + vec2(uTime * 0.035, 0.0));
          vec2 warped = vUV;
          warped.x += sin(vUV.y * 15.0 + p * 7.0) * 0.024 * wave;
          warped.y += (n - 0.5) * 0.085 * wave;
          vec2 uv1 = coverUV(warped, uImage1);
          vec2 uv2 = coverUV(warped + vec2((p - 0.5) * 0.035 * wave, 0.0), uImage2);
          float blend = smoothstep(0.12, 0.88, p + (n - 0.5) * 0.28);
          float shift = 0.007 * wave;
          vec3 c1;
          vec3 c2;
          c1.r = texture2D(uTex1, uv1 + vec2(shift, 0.0)).r;
          c1.g = texture2D(uTex1, uv1).g;
          c1.b = texture2D(uTex1, uv1 - vec2(shift, 0.0)).b;
          c2.r = texture2D(uTex2, uv2 + vec2(shift, 0.0)).r;
          c2.g = texture2D(uTex2, uv2).g;
          c2.b = texture2D(uTex2, uv2 - vec2(shift, 0.0)).b;
          vec3 color = mix(c1, c2, blend);
          color += (hash(vUV * uResolution + uTime) - 0.5) * 0.035;
          color *= 0.97 + 0.03 * sin(vUV.y * uResolution.y * 1.4);
          gl_FragColor = vec4(color, 1.0);
        }
      `);
      program = gl.createProgram();
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);

      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, 'aPosition');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      uniforms = {
        resolution: gl.getUniformLocation(program, 'uResolution'),
        image1: gl.getUniformLocation(program, 'uImage1'),
        image2: gl.getUniformLocation(program, 'uImage2'),
        progress: gl.getUniformLocation(program, 'uProgress'),
        time: gl.getUniformLocation(program, 'uTime'),
        tex1: gl.getUniformLocation(program, 'uTex1'),
        tex2: gl.getUniformLocation(program, 'uTex2')
      };

      const images = await Promise.all([
        loadImage('https://i0.hdslb.com/bfs/openplatform/40a36375173b181bac07378755ad836a772253d2.webp'),
        loadImage('https://i0.hdslb.com/bfs/openplatform/5dfeaccdf064f6332bd5b7e40bfdf46a1523e5f2.webp')
      ]);
      textureSizes = images.map((image) => [image.naturalWidth, image.naturalHeight]);
      textures = images.map((image, index) => makeTexture(image, index));
      state.webglReady = true;
      webglStage.classList.add('webgl-ready');
      window.__demo.webgl = 'active';
      $('#webglStatus').textContent = state.motion ? 'WEBGL ACTIVE · SCROLL' : 'STATIC / REDUCED MOTION';
      renderWebGL(0);
    } catch (error) {
      state.webglFailed = true;
      window.__demo.webgl = `fallback: ${error.message}`;
      $('#webglStatus').textContent = 'CSS FALLBACK / WEBGL UNAVAILABLE';
      webglStage.classList.remove('webgl-ready');
      console.warn('WebGL fallback:', error);
    }
  }

  const visibilityObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.target === webglSection) state.webglVisible = entry.isIntersecting;
    });
  }, { rootMargin: '20% 0px 20% 0px' });
  visibilityObserver.observe(webglSection);

  function animationLoop(time) {
    if (state.webglVisible && state.webglReady && state.motion) renderWebGL(time);
    requestAnimationFrame(animationLoop);
  }

  // Desktop-only photo trails inside the cyber Tokyo Tower chapter.
  const tower = $('#tower');
  const trailLayer = $('.tower-trail-layer');
  const trailSources = [
    'https://i0.hdslb.com/bfs/openplatform/bc12902a3ce9018ca6663065e171cb381d5e73c0.webp',
    'https://i0.hdslb.com/bfs/openplatform/90d9b660ce5b683a2d4450e7eeee99b757dac47d.webp',
    'https://i0.hdslb.com/bfs/openplatform/86d21c63f0addb81ef94aa5894371305b6542069.webp',
    'https://i0.hdslb.com/bfs/openplatform/17bdb955f25cf8ea1f37167e573ba2acab8863d7.webp',
    'https://i0.hdslb.com/bfs/openplatform/a5eb07218d944e427ce2e0de98c485d89ab4a82c.webp'
  ];
  let trailIndex = 0;
  let lastTrailPoint = null;
  tower.addEventListener('pointermove', (event) => {
    if (!state.motion || !finePointer.matches) return;
    const point = { x: event.clientX, y: event.clientY };
    if (lastTrailPoint && Math.hypot(point.x - lastTrailPoint.x, point.y - lastTrailPoint.y) < 105) return;
    lastTrailPoint = point;
    const rect = tower.getBoundingClientRect();
    const image = document.createElement('img');
    image.className = 'trail-pic';
    image.src = trailSources[trailIndex++ % trailSources.length];
    image.alt = '';
    image.style.left = `${event.clientX - rect.left - 75}px`;
    image.style.top = `${event.clientY - rect.top - 55}px`;
    image.style.transform = `rotate(${-14 + Math.random() * 28}deg)`;
    trailLayer.appendChild(image);
    while (trailLayer.children.length > 12) trailLayer.firstElementChild.remove();
    window.setTimeout(() => image.remove(), 950);
  }, { passive: true });
  tower.addEventListener('pointerleave', () => { lastTrailPoint = null; });

  // Every photograph can open in a simple, keyboard-accessible lightbox.
  const lightbox = $('#lightbox');
  const lightboxImage = $('img', lightbox);
  const lightboxCaption = $('p', lightbox);
  const lightboxClose = $('.lightbox-close', lightbox);
  let previousFocus = null;
  function openLightbox(image) {
    previousFocus = document.activeElement;
    lightboxImage.src = image.currentSrc || image.src;
    lightboxImage.alt = image.alt;
    lightboxCaption.textContent = image.alt || 'JAPAN JOURNI / 2026.02';
    lightbox.hidden = false;
    document.body.style.overflow = 'hidden';
    lightboxClose.focus();
  }
  function closeLightbox() {
    lightbox.hidden = true;
    lightboxImage.src = '';
    document.body.style.overflow = '';
    previousFocus?.focus?.();
  }
  $$('figure img').forEach((image) => {
    image.setAttribute('tabindex', '0');
    image.setAttribute('role', 'button');
    image.setAttribute('aria-label', `放大照片：${image.alt}`);
    image.addEventListener('click', () => openLightbox(image));
    image.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openLightbox(image);
      }
    });
  });
  lightboxClose.addEventListener('click', closeLightbox);
  lightbox.addEventListener('click', (event) => {
    if (event.target === lightbox) closeLightbox();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !lightbox.hidden) closeLightbox();
  });

  window.addEventListener('resize', () => {
    resizeWebGL();
    if (state.webglReady) renderWebGL(0);
  }, { passive: true });

  updateScroll();
  initWebGL();
  requestAnimationFrame(animationLoop);
  window.__demo.ready = true;
  document.body.dataset.ready = 'true';
})();
