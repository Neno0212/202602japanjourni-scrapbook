(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(pointer: fine)');
  const state = { motion: !reduceQuery.matches, snowVisible: false };
  window.__journal = { ready: false, errors: [], snow: Boolean($('#pageSnow')) };
  window.addEventListener('error', event => window.__journal.errors.push(event.message || String(event.error)));

  const motionButton = $('#motionToggle');
  function updateMotion() {
    document.body.classList.toggle('no-motion', !state.motion);
    if (motionButton) {
      motionButton.textContent = state.motion ? '动效 ON' : '动效 OFF';
      motionButton.setAttribute('aria-pressed', String(state.motion));
    }
  }
  motionButton?.addEventListener('click', () => { state.motion = !state.motion; updateMotion(); });
  reduceQuery.addEventListener?.('change', event => { state.motion = !event.matches; updateMotion(); });
  updateMotion();

  const revealObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.07, rootMargin: '0px 0px -7% 0px' });
  $$('.reveal').forEach(element => revealObserver.observe(element));

  const progress = $('.reading-progress i');
  const cover = $('[data-cover-parallax]');
  let queued = false;
  function updateScroll() {
    queued = false;
    const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    if (progress) progress.style.transform = `scaleX(${Math.min(1, scrollY / max)})`;
    if (cover && state.motion && scrollY < innerHeight * 1.2) cover.style.setProperty('--cover-y', `${scrollY * .16}px`);
  }
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(updateScroll); } }
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule, { passive: true });

  // Snow lives on the chapter cover, so it never makes long-form reading tiring.
  const snowCanvas = $('#pageSnow');
  let snowContext = null;
  let flakes = [];
  function resetFlake(flake, initial = false) {
    flake.x = Math.random() * snowCanvas.clientWidth;
    flake.y = initial ? Math.random() * snowCanvas.clientHeight : -12;
    flake.r = .8 + Math.random() * 3;
    flake.speed = .45 + Math.random() * 1.35;
    flake.drift = -.25 + Math.random() * .75;
    flake.phase = Math.random() * Math.PI * 2;
    flake.alpha = .35 + Math.random() * .6;
    return flake;
  }
  function resizeSnow() {
    if (!snowCanvas) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    snowCanvas.width = Math.max(1, Math.round(snowCanvas.clientWidth * dpr));
    snowCanvas.height = Math.max(1, Math.round(snowCanvas.clientHeight * dpr));
    snowContext.setTransform(dpr, 0, 0, dpr, 0, 0);
    flakes = Array.from({ length: innerWidth < 600 ? 75 : 135 }, () => resetFlake({}, true));
  }
  function drawSnow(time) {
    if (!snowCanvas || !state.snowVisible) return;
    const width = snowCanvas.clientWidth;
    const height = snowCanvas.clientHeight;
    snowContext.clearRect(0, 0, width, height);
    if (!state.motion) return;
    flakes.forEach(flake => {
      flake.y += flake.speed;
      flake.x += flake.drift + Math.sin(time * .001 + flake.phase) * .24;
      if (flake.y > height + 12 || flake.x < -15 || flake.x > width + 15) resetFlake(flake);
      snowContext.beginPath();
      snowContext.fillStyle = `rgba(255,255,255,${flake.alpha})`;
      snowContext.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
      snowContext.fill();
    });
  }
  if (snowCanvas) {
    snowContext = snowCanvas.getContext('2d');
    resizeSnow();
    new IntersectionObserver(entries => { state.snowVisible = entries[0].isIntersecting; }, { rootMargin: '10%' }).observe(snowCanvas);
  }

  // A restrained photo trail appears only in the Akihabara/cyber scene.
  $$('.layout-cyber').forEach(scene => {
    const sources = $$('.journal-photo img', scene).map(image => image.src);
    if (!sources.length) return;
    const layer = document.createElement('div');
    layer.className = 'tower-trail-layer';
    scene.appendChild(layer);
    let last = null;
    let index = 0;
    scene.addEventListener('pointermove', event => {
      if (!state.motion || !finePointer.matches) return;
      if (last && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 110) return;
      last = { x: event.clientX, y: event.clientY };
      const rect = scene.getBoundingClientRect();
      const image = document.createElement('img');
      image.className = 'trail-pic';
      image.src = sources[index++ % sources.length];
      image.alt = '';
      image.style.left = `${event.clientX - rect.left - 75}px`;
      image.style.top = `${event.clientY - rect.top - 55}px`;
      image.style.transform = `rotate(${-14 + Math.random() * 28}deg)`;
      layer.appendChild(image);
      while (layer.children.length > 10) layer.firstElementChild.remove();
      setTimeout(() => image.remove(), 950);
    }, { passive: true });
    scene.addEventListener('pointerleave', () => { last = null; });
  });

  // Shared lightbox for all chapter photographs.
  const lightbox = $('#lightbox');
  if (lightbox) {
    const lightboxImage = $('img', lightbox);
    const caption = $('p', lightbox);
    const closeButton = $('.lightbox-close', lightbox);
    let previousFocus = null;
    function close() {
      lightbox.hidden = true;
      lightboxImage.src = '';
      document.body.style.overflow = '';
      previousFocus?.focus?.();
    }
    function open(image) {
      previousFocus = document.activeElement;
      lightboxImage.src = image.currentSrc || image.src;
      lightboxImage.alt = image.alt;
      caption.textContent = image.alt;
      lightbox.hidden = false;
      document.body.style.overflow = 'hidden';
      closeButton.focus();
    }
    $$('.journal-photo img').forEach(image => {
      image.tabIndex = 0;
      image.setAttribute('role', 'button');
      image.setAttribute('aria-label', `放大照片：${image.alt}`);
      image.addEventListener('click', () => open(image));
      image.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(image); }
      });
    });
    closeButton.addEventListener('click', close);
    lightbox.addEventListener('click', event => { if (event.target === lightbox) close(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && !lightbox.hidden) close(); });
  }

  $('.day-tabs a.active')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  addEventListener('resize', resizeSnow, { passive: true });
  function loop(time) { drawSnow(time); requestAnimationFrame(loop); }
  updateScroll();
  requestAnimationFrame(loop);
  window.__journal.ready = true;
  document.body.dataset.ready = 'true';
})();
