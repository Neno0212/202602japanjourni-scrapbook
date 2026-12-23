(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const clamp = (val, min = 0, max = 1) => Math.min(max, Math.max(min, val));
  const audio = window.BookAudio;

  window.__v2Book = { ready: false, errors: [], stamps: {} };
  window.addEventListener('error', (e) => {
    window.__v2Book.errors.push(e.message || String(e.error));
  });

  /* ------------------------------------------------------------------------
     1. Top Spine Controls: Audio Toggle, Quiet Book Mode, Accordion Map
     ------------------------------------------------------------------------ */
  const audioBtn = $('#audioToggle');
  if (audioBtn && audio) {
    audioBtn.addEventListener('click', async () => {
      const playing = await audio.toggleBgm();
      audioBtn.classList.toggle('is-playing', playing);
      audioBtn.setAttribute('aria-pressed', String(playing));
      const label = audioBtn.querySelector('.btn-label');
      if (label) label.textContent = playing ? '声景 ON' : '声景 OFF';
    });
  }

  const quietBtn = $('#quietToggle');
  function setQuietMode(enabled) {
    document.body.classList.toggle('quiet-mode', enabled);
    if (quietBtn) {
      quietBtn.setAttribute('aria-pressed', String(enabled));
      quietBtn.textContent = enabled ? '互动模式' : '纯净书页';
    }
    try { localStorage.setItem('jp2026_quiet', enabled ? '1' : '0'); } catch (_) {}
  }
  if (quietBtn) {
    const savedQuiet = (() => {
      try { return localStorage.getItem('jp2026_quiet') === '1'; } catch (_) { return false; }
    })();
    if (savedQuiet || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setQuietMode(true);
    }
    quietBtn.addEventListener('click', () => {
      setQuietMode(!document.body.classList.contains('quiet-mode'));
    });
  }

  /* ------------------------------------------------------------------------
     2. 4-Panel 3D Accordion Fold-Out Map
     ------------------------------------------------------------------------ */
  const mapBackdrop = $('#mapBackdrop');
  const openMapBtns = $$('[data-open-map]');
  const closeMapBtn = $('#closeMapBtn');

  function openMap() {
    if (!mapBackdrop) return;
    mapBackdrop.classList.add('is-open');
    mapBackdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    audio?.playFoldClick();
  }

  function closeMap() {
    if (!mapBackdrop) return;
    mapBackdrop.classList.remove('is-open');
    mapBackdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  openMapBtns.forEach((btn) => btn.addEventListener('click', openMap));
  closeMapBtn?.addEventListener('click', closeMap);
  mapBackdrop?.addEventListener('click', (e) => {
    if (e.target === mapBackdrop) closeMap();
  });

  $$('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.querySelector(btn.dataset.jump);
      closeMap();
      if (target) {
        setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }), 180);
      }
    });
  });

  /* ------------------------------------------------------------------------
     3. Tearable Pop-Up Boarding Pass (Day 0 -> Day 1 Threshold)
     ------------------------------------------------------------------------ */
  const boardingCard = $('#boardingPassCard');
  const tearTriggers = $$('[data-tear-pass]');
  const tearHint = $('#boardingHint');

  function tearBoardingPass() {
    if (!boardingCard) return;
    const alreadyTorn = boardingCard.classList.contains('is-torn');
    if (alreadyTorn) {
      const day1 = $('#sec-day1');
      day1?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    boardingCard.classList.add('is-torn');
    audio?.playPaperRip();
    if (tearHint) tearHint.textContent = '已检票登机 · 06 FEB 2026 · 唯一完整晴天';
    const cta = boardingCard.querySelector('.pass-tear-cta');
    if (cta) cta.textContent = '已登机 · 进入 DAY 01 ↓';
    setTimeout(() => {
      audio?.playStampThud();
    }, 240);
  }

  tearTriggers.forEach((el) => {
    el.addEventListener('click', tearBoardingPass);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        tearBoardingPass();
      }
    });
  });

  /* ------------------------------------------------------------------------
     4. Translucent Vellum Lift-the-Flap (Narita T2 White Album 2)
     ------------------------------------------------------------------------ */
  const vellumStage = $('#naritaVellum');
  const vellumToggle = $('#naritaVellumBtn');
  const vellumFlap = $('#naritaVellumFlap');

  function toggleVellum() {
    if (!vellumStage) return;
    const lifted = vellumStage.classList.toggle('is-lifted');
    audio?.playVellumFlip();
    if (vellumToggle) {
      vellumToggle.textContent = lifted ? '合上硫酸纸 ↩' : '掀开硫酸纸 ↗';
    }
  }

  vellumFlap?.addEventListener('click', toggleVellum);
  vellumToggle?.addEventListener('click', toggleVellum);

  /* ------------------------------------------------------------------------
     5. Anitabi Pilgrimage Eki-Stamp Collector (localStorage persisted)
     ------------------------------------------------------------------------ */
  const STORAGE_STAMPS = 'jp2026_pilgrimage_stamps_v2';
  let collected = {};
  try {
    collected = JSON.parse(localStorage.getItem(STORAGE_STAMPS) || '{}');
  } catch (_) {
    collected = {};
  }

  function syncStampUI() {
    window.__v2Book.stamps = { ...collected };
    $$('[data-stamp-id]').forEach((btn) => {
      const id = btn.dataset.stampId;
      const done = Boolean(collected[id]);
      btn.classList.toggle('is-stamped', done);
      btn.setAttribute('aria-pressed', String(done));
      const hint = btn.querySelector('small');
      if (hint && !btn.classList.contains('is-locked')) {
        hint.textContent = done ? '2026.02.06 已盖' : '点击盖章';
      }
    });
    const count = Object.values(collected).filter(Boolean).length;
    const badge = $('#stampCountReadout');
    if (badge) badge.textContent = `${count} / 2 枚（本章）`;
  }

  $$('[data-stamp-id]').forEach((btn) => {
    if (btn.classList.contains('is-locked')) return;
    btn.addEventListener('click', () => {
      const id = btn.dataset.stampId;
      collected[id] = !collected[id];
      try { localStorage.setItem(STORAGE_STAMPS, JSON.stringify(collected)); } catch (_) {}
      if (collected[id]) audio?.playStampThud();
      syncStampUI();
    });
  });
  syncStampUI();

  /* ------------------------------------------------------------------------
     6. Pull-Tab Twilight Aperture (Roppongi 16:15 Sunset -> 18:00 Blue Hour)
     ------------------------------------------------------------------------ */
  const apertureStage = $('#twilightAperture');
  const pullInput = $('#twilightSlider');
  const clockReadout = $('#twilightClock');
  const moodTag = $('#twilightMoodTag');

  function setTwilightMix(ratio, userDriven = false) {
    const t = clamp(ratio, 0, 1);
    if (apertureStage) apertureStage.style.setProperty('--mix', t.toFixed(4));
    if (pullInput && !userDriven) pullInput.value = String(Math.round(t * 100));

    // Interpolate 16:45 (1005 min) -> 18:05 (1085 min)
    const totalMins = Math.round(1005 + t * 80);
    const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
    const mm = String(totalMins % 60).padStart(2, '0');
    if (clockReadout) clockReadout.textContent = `${hh}:${mm}`;
    if (moodTag) {
      moodTag.textContent = t < 0.35 ? '夕阳微霞 · GOLDEN HOUR'
        : t < 0.72 ? '日落交界 · TWILIGHT'
        : '蓝调入夜 · BLUE HOUR';
    }
    if (userDriven && !document.body.classList.contains('quiet-mode')) {
      document.body.classList.toggle('mood-twilight', t > 0.52);
      document.body.classList.toggle('mood-dusk', t <= 0.52);
    }
  }

  if (pullInput) {
    pullInput.addEventListener('input', () => {
      setTwilightMix(Number(pullInput.value) / 100, true);
    });
  }

  // Allow direct horizontal drag right on the photo stage too!
  if (apertureStage) {
    let dragging = false;
    const updateFromPointer = (clientX) => {
      const rect = apertureStage.getBoundingClientRect();
      const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
      if (pullInput) pullInput.value = String(Math.round(ratio * 100));
      setTwilightMix(ratio, true);
    };
    apertureStage.addEventListener('pointerdown', (e) => {
      dragging = true;
      apertureStage.setPointerCapture?.(e.pointerId);
      updateFromPointer(e.clientX);
    });
    apertureStage.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      updateFromPointer(e.clientX);
    });
    const endDrag = () => { dragging = false; };
    apertureStage.addEventListener('pointerup', endDrag);
    apertureStage.addEventListener('pointercancel', endDrag);
  }
  setTwilightMix(0.28, false);

  /* ------------------------------------------------------------------------
     7. Author-Faithful Micro-Easter Eggs:
        - Pentax 67 shutter clunk
        - McDonald's salad dressing splatter on receipt
        - KOKO Hotel 07:00 bedtime alarm toggle
     ------------------------------------------------------------------------ */
  const pentaxBtn = $('#pentaxShutterBtn');
  if (pentaxBtn) {
    let shots = 0;
    pentaxBtn.addEventListener('click', () => {
      shots += 1;
      audio?.playPentaxShutter();
      pentaxBtn.textContent = `📷 哐哐！Pentax 67 快门 × ${shots}`;
    });
  }

  const dressingBtn = $('#dressingBtn');
  const dinerReceipt = $('#dinerReceipt');
  if (dressingBtn && dinerReceipt) {
    let splats = 0;
    dressingBtn.addEventListener('click', () => {
      splats += 1;
      const spot = document.createElement('span');
      spot.className = 'oil-spot';
      const size = 28 + Math.random() * 44;
      spot.style.width = `${size}px`;
      spot.style.height = `${size * (0.8 + Math.random() * 0.4)}px`;
      spot.style.left = `${12 + Math.random() * 72}%`;
      spot.style.top = `${16 + Math.random() * 64}%`;
      dinerReceipt.appendChild(spot);
      audio?.playStampThud();
      dressingBtn.textContent = splats === 1
        ? '糟糕，溅了一身色拉油…（再挤一下）'
        : `色拉油事故 × ${splats} · 还好日本给吸油纸`;
    });
  }

  const alarmBtn = $('#alarmToggleBtn');
  const alarmReadout = $('#alarmReadout');
  if (alarmBtn && alarmReadout) {
    let armed = false;
    alarmBtn.addEventListener('click', () => {
      armed = !armed;
      alarmBtn.setAttribute('aria-pressed', String(armed));
      if (armed) {
        audio?.playAlarmChime();
        alarmReadout.innerHTML = '07:00 <small>闹钟已定 · 实际上明早 06:30 第一个响</small>';
        alarmBtn.textContent = '✓ 已定好 07:00 闹钟';
      } else {
        alarmReadout.innerHTML = '22:40 <small>泡完澡轻飘飘 · 还没定明早闹钟</small>';
        alarmBtn.textContent = '定一下 07:00 闹钟先';
      }
    });
  }

  /* ------------------------------------------------------------------------
     8. Scroll Choreography:
        - Top reading ribbon
        - Left Ink Route Spine active waypoint & altitude/weather meta
        - The Boat-style dawn light, flight sway, Fuji depth
        - Atmospheric Paper Mood (day -> dusk -> blue-hour indigo -> bedside lamp)
     ------------------------------------------------------------------------ */
  const ribbonBar = $('.reading-ribbon i');
  const spineProgress = $('#spineProgress');
  const spineStops = $$('.route-stop');
  const spineMeta = $('#spineMeta');
  const chapterPill = $('#chapterPill');
  const sections = $$('[data-scene]');
  const dawnStage = $('#dawnQuoteStage');
  const flightInner = $('#flightWindowInner');
  const fujiParallax = $('#fujiParallax');

  const sceneMetaMap = {
    prologue: { pill: '序幕 / DAY −1 ~ 0', loc: 'SHANGHAI', weather: '行前准备 · <10kg' },
    departure: { pill: '01 / 浦东出发', loc: 'PVG → NRT', weather: '05:17 · 唯一晴天' },
    narita: { pill: '02 / 成田 T2', loc: 'NARITA T2 4F', weather: '入境 · WA2 巡礼' },
    roppongi: { pill: '03 / 六本木 250M', loc: 'ROPPONGI 250M', weather: '16:15 → 18:00 蓝调' },
    tower: { pill: '04 / 东京塔 150M', loc: 'TOKYO TOWER', weather: '20:00 · 晴夜微寒' },
    hotel: { pill: '05 / 浅草晚安', loc: 'ASAKUSA KOKO', weather: '22:00 · 泡澡入眠' }
  };

  function applyMood(mood) {
    if (document.body.classList.contains('quiet-mode')) return;
    document.body.classList.remove('mood-dusk', 'mood-twilight', 'mood-lamp');
    if (mood === 'dusk') document.body.classList.add('mood-dusk');
    else if (mood === 'twilight') document.body.classList.add('mood-twilight');
    else if (mood === 'lamp') document.body.classList.add('mood-lamp');
  }

  let scrollTicking = false;
  function onScroll() {
    scrollTicking = false;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    const ratio = clamp(scrollY / maxScroll, 0, 1);
    if (ribbonBar) ribbonBar.style.transform = `scaleX(${ratio})`;
    if (spineProgress) spineProgress.style.height = `${(ratio * 100).toFixed(1)}%`;

    // Active section & mood detection using true document Y coordinates
    const probeY = scrollY + innerHeight * 0.42;
    let activeId = sections[0]?.dataset.scene || 'prologue';
    let activeMood = sections[0]?.dataset.mood || 'day';

    sections.forEach((sec) => {
      const top = sec.getBoundingClientRect().top + scrollY;
      if (probeY >= top) {
        activeId = sec.dataset.scene;
        activeMood = sec.dataset.mood || 'day';
      }
    });

    applyMood(activeMood);

    let activeIndex = 0;
    spineStops.forEach((stop, idx) => {
      if (stop.dataset.stop === activeId) activeIndex = idx;
    });
    spineStops.forEach((stop, idx) => {
      stop.classList.toggle('is-active', idx === activeIndex);
      stop.classList.toggle('is-passed', idx < activeIndex);
    });

    const meta = sceneMetaMap[activeId];
    if (meta) {
      if (chapterPill) chapterPill.innerHTML = `<b>${meta.loc}</b><span>${meta.pill}</span>`;
      if (spineMeta) spineMeta.innerHTML = `<strong>${meta.loc}</strong>${meta.weather}`;
    }

    // Subtle The-Boat-inspired kinetic micro-choreography
    if (!document.body.classList.contains('quiet-mode')) {
      if (dawnStage) {
        const r = dawnStage.getBoundingClientRect();
        const p = clamp((innerHeight - r.top) / (innerHeight + r.height), 0, 1);
        dawnStage.style.setProperty('--dawn-p', p.toFixed(3));
      }
      if (flightInner) {
        const r = flightInner.getBoundingClientRect();
        const p = clamp((innerHeight - r.top) / (innerHeight + r.height), 0, 1);
        flightInner.style.setProperty('--flight-p', p.toFixed(3));
      }
      if (fujiParallax) {
        const r = fujiParallax.getBoundingClientRect();
        const p = clamp((innerHeight - r.top) / (innerHeight + r.height), 0, 1);
        fujiParallax.style.setProperty('--fuji-p', p.toFixed(3));
      }
    }
  }

  function scheduleScroll() {
    if (!scrollTicking) {
      scrollTicking = true;
      requestAnimationFrame(onScroll);
    }
  }

  addEventListener('scroll', scheduleScroll, { passive: true });
  addEventListener('resize', scheduleScroll, { passive: true });
  onScroll();

  /* ------------------------------------------------------------------------
     9. Intersection Reveal
     ------------------------------------------------------------------------ */
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
  $$('.reveal').forEach((el) => observer.observe(el));

  /* ------------------------------------------------------------------------
     10. Uncropped Gallery Lightbox (Keyboard & Clickable Navigation)
     ------------------------------------------------------------------------ */
  const lightbox = $('#lightbox');
  const lbImg = $('#lightboxImg');
  const lbCaption = $('#lightboxCaption');
  const lbCounter = $('#lightboxCounter');
  const lbClose = $('#lightboxClose');
  const lbPrev = $('#lightboxPrev');
  const lbNext = $('#lightboxNext');

  const zoomableImgs = $$('[data-zoom]');
  let currentIdx = 0;

  function renderLightbox(idx) {
    if (!zoomableImgs.length || !lbImg) return;
    currentIdx = (idx + zoomableImgs.length) % zoomableImgs.length;
    const target = zoomableImgs[currentIdx];
    lbImg.src = target.currentSrc || target.src;
    lbImg.alt = target.alt || '';
    if (lbCaption) lbCaption.textContent = target.dataset.caption || target.alt || '';
    if (lbCounter) lbCounter.textContent = `${String(currentIdx + 1).padStart(2, '0')} / ${String(zoomableImgs.length).padStart(2, '0')}`;
  }

  function openLightbox(idx) {
    if (!lightbox) return;
    renderLightbox(idx);
    lightbox.hidden = false;
    document.body.style.overflow = 'hidden';
    lbClose?.focus();
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.hidden = true;
    if (lbImg) lbImg.src = '';
    document.body.style.overflow = '';
  }

  zoomableImgs.forEach((img, idx) => {
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.addEventListener('click', () => openLightbox(idx));
    img.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openLightbox(idx);
      }
    });
  });

  lbClose?.addEventListener('click', closeLightbox);
  lbPrev?.addEventListener('click', () => renderLightbox(currentIdx - 1));
  lbNext?.addEventListener('click', () => renderLightbox(currentIdx + 1));
  lightbox?.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (lightbox && !lightbox.hidden) closeLightbox();
      else if (mapBackdrop?.classList.contains('is-open')) closeMap();
    } else if (lightbox && !lightbox.hidden) {
      if (e.key === 'ArrowLeft') renderLightbox(currentIdx - 1);
      if (e.key === 'ArrowRight') renderLightbox(currentIdx + 1);
    }
  });

  /* ------------------------------------------------------------------------
     11. v2.1 Atmosphere Engine, Climate Switcher, 3D Photo Sheen & Discovery
     ------------------------------------------------------------------------ */
  const atmosCanvas = $('#atmosphereCanvas');
  const atmos = atmosCanvas && window.AtmosphereEngine ? new window.AtmosphereEngine(atmosCanvas) : null;
  window.__v2Book.atmosphere = atmos;

  // Discovery tracker (7 tactile mechanisms in this prototype chapter)
  const discovered = new Set();
  const discoveryCountEl = $('#discoveryCount');
  function markDiscovered(id) {
    discovered.add(id);
    if (discoveryCountEl) discoveryCountEl.textContent = `${discovered.size}/7`;
  }

  // Hook existing interactions into discovery counter
  boardingCard?.addEventListener('click', () => markDiscovered('boarding'));
  vellumFlap?.addEventListener('click', () => markDiscovered('vellum'));
  vellumToggle?.addEventListener('click', () => markDiscovered('vellum'));
  $$('[data-stamp-id]').forEach((b) => {
    if (!b.classList.contains('is-locked')) b.addEventListener('click', () => markDiscovered('stamp'));
  });
  pentaxBtn?.addEventListener('click', () => markDiscovered('pentax'));
  pullInput?.addEventListener('input', () => markDiscovered('twilight'));
  apertureStage?.addEventListener('pointerdown', () => markDiscovered('twilight'));
  dressingBtn?.addEventListener('click', () => markDiscovered('dressing'));

  // Mt. Fuji Telephoto Viewfinder Focus Lock
  const fujiVF = $('#fujiViewfinder');
  const fujiFocusBtn = $('#fujiFocusBtn');
  if (fujiVF && fujiFocusBtn) {
    fujiFocusBtn.addEventListener('click', () => {
      const locked = fujiVF.classList.toggle('is-focused');
      audio?.playPentaxShutter();
      markDiscovered('fuji-af');
      fujiFocusBtn.textContent = locked ? '✓ AF LOCKED · 80KM 富士山合焦' : '半按快门对焦富士山 ◎';
    });
  }

  // Tokyo Tower 150m Glass Floor Vertigo Micro-Interaction
  const glassCard = $('#glassFloorCard');
  const glassBtn = $('#glassFloorBtn');
  if (glassCard && glassBtn) {
    glassBtn.addEventListener('click', () => {
      const active = glassCard.classList.toggle('is-vertigo');
      audio?.playStampThud();
      markDiscovered('glass-floor');
      glassBtn.textContent = active ? '脚软了… 离开玻璃地板 ↑' : '踩上去往下看 150m ↓';
    });
  }

  // Climate Preview Switcher (Auto / Sunlight / Twilight Bokeh / 3-Depth Snow)
  const climateChips = $$('[data-climate]');
  climateChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      climateChips.forEach((c) => c.classList.remove('is-active'));
      chip.classList.add('is-active');
      const mode = chip.dataset.climate;
      if (mode === 'auto') {
        atmos?.setManualMode(null);
        onScroll();
      } else {
        atmos?.setManualMode(mode);
        if (mode === 'twilight' || mode === 'snow') {
          if (!document.body.classList.contains('quiet-mode') && mode === 'twilight') {
            applyMood('twilight');
          }
        } else if (mode === 'sunlight') {
          applyMood('day');
        }
      }
      audio?.playFoldClick();
    });
  });

  // Sync AtmosphereEngine with scroll section weather when in auto mode
  const origOnScroll = onScroll;
  window.addEventListener('scroll', () => {
    if (!atmos || atmos.manualOverride) return;
    const probeY = scrollY + innerHeight * 0.48;
    let activeWeather = 'sunlight';
    sections.forEach((sec) => {
      const top = sec.getBoundingClientRect().top + scrollY;
      if (probeY >= top && sec.dataset.weather) {
        activeWeather = sec.dataset.weather;
      }
    });
    // Check bottom snow teaser banner explicitly
    const snowTeaser = $('#sec-snow-teaser');
    if (snowTeaser) {
      const r = snowTeaser.getBoundingClientRect();
      if (r.top < innerHeight * 0.88) activeWeather = 'snow';
    }
    atmos.setAutoMode(activeWeather);
  }, { passive: true });
  void origOnScroll;

  // 3D Tactile Specular Paper Sheen & Micro-Tilt on Photo Mounts (fine pointers only)
  if (matchMedia('(pointer: fine)').matches) {
    $$('.photo-mount').forEach((mount) => {
      const sheen = document.createElement('span');
      sheen.className = 'paper-sheen';
      sheen.setAttribute('aria-hidden', 'true');
      mount.appendChild(sheen);

      mount.addEventListener('pointermove', (e) => {
        if (document.body.classList.contains('quiet-mode')) return;
        const rect = mount.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width;
        const ny = (e.clientY - rect.top) / rect.height;
        const rx = (0.5 - ny) * 4.5;
        const ry = (nx - 0.5) * 4.5;
        mount.style.transform = `perspective(950px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-3px)`;
        mount.style.setProperty('--sheen-x', nx.toFixed(3));
      });
      mount.addEventListener('pointerleave', () => {
        mount.style.transform = '';
      });
    });
  }

  window.__v2Book.ready = true;
})();
