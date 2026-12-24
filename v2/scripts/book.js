(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
  const audio = window.BookAudio;
  const BOOK = window.JAPAN_JOURNI_BOOK;
  const CHAPTERS = BOOK?.chapters || [];

  window.__v2Book = { ready: false, errors: [], chapterId: null, stamps: {}, discovered: [] };
  window.addEventListener('error', (e) => {
    window.__v2Book.errors.push(e.message || String(e.error));
  });

  /* ------------------------------------------------------------------------
     Global Persistent State: Pilgrimage Stamps & Mechanism Discovery
     ------------------------------------------------------------------------ */
  const STAMP_CATALOG = [
    { id: 'narita-t2', chapter: 'day1', label: '成田 T2', work: '白色相簿2', anitabi: 'https://www.anitabi.cn/map?c=140.3863,35.7720&z=15' },
    { id: 'tokyo-tower', chapter: 'day1', label: '东京塔 150m', work: '柯南 / 幽灵线', anitabi: 'https://www.anitabi.cn/map?c=139.7454,35.6586&z=16' },
    { id: 'shinjuku-gyoen', chapter: 'day2', label: '新宿御苑', work: '言叶之庭', anitabi: 'https://www.anitabi.cn/map?bangumiId=58949&pid=04b689c6&c=139.7081,35.6848&z=22' },
    { id: 'shinjuku-isetan', chapter: 'day2', label: '伊势丹本店', work: '白色相簿2', anitabi: 'https://www.anitabi.cn/map?c=139.7046,35.6916&z=17' },
    { id: 'akiba-radio', chapter: 'day2', label: 'ラジオ会館', work: '命运石之门', anitabi: 'https://www.anitabi.cn/map?c=139.7719,35.6980&z=17' },
    { id: 'shibuya-p5', chapter: 'day3', label: '涩谷 A8 口', work: '女神异闻录5', anitabi: 'https://www.anitabi.cn/map?c=139.7006,35.6590&z=17' },
    { id: 'goryokaku-conan', chapter: 'day4', label: '五棱郭塔', work: '百万美元的五棱星', anitabi: 'https://www.anitabi.cn/map?c=140.7569,41.7969&z=16' },
    { id: 'hakodate-mt', chapter: 'day5', label: '函馆山夜景', work: '一期一会 / 柯南', anitabi: 'https://www.anitabi.cn/map?c=140.7042,41.7595&z=15' },
    { id: 'snow-miku', chapter: 'day6', label: '雪ミク Sky Town', work: '初音未来', anitabi: 'https://www.anitabi.cn/map?c=141.6923,42.7752&z=15' },
    { id: 'dayx-finish', chapter: 'dayx', label: '全十章完结', work: '2026.02 旅完', anitabi: 'https://www.anitabi.cn/map' }
  ];

  const STORAGE_STAMPS = 'jp2026_stamps_v3';
  const STORAGE_DISC = 'jp2026_disc_v3';
  let collected = {};
  let discovered = new Set();
  try { collected = JSON.parse(localStorage.getItem(STORAGE_STAMPS) || '{}'); } catch (_) {}
  try { discovered = new Set(JSON.parse(localStorage.getItem(STORAGE_DISC) || '[]')); } catch (_) {}

  function saveStamps() {
    window.__v2Book.stamps = { ...collected };
    try { localStorage.setItem(STORAGE_STAMPS, JSON.stringify(collected)); } catch (_) {}
  }

  function markDiscovered(id) {
    discovered.add(id);
    window.__v2Book.discovered = [...discovered];
    try { localStorage.setItem(STORAGE_DISC, JSON.stringify([...discovered])); } catch (_) {}
    const el = $('#discoveryCount');
    if (el) el.textContent = `${discovered.size}/11`;
  }

  function syncAllStampUI() {
    saveStamps();
    const count = STAMP_CATALOG.filter((s) => collected[s.id]).length;
    $$('[data-stamp-id]').forEach((btn) => {
      const id = btn.dataset.stampId;
      if (btn.classList.contains('is-locked')) return;
      const done = Boolean(collected[id]);
      btn.classList.toggle('is-stamped', done);
      btn.setAttribute('aria-pressed', String(done));
      const hint = btn.querySelector('small');
      if (hint) hint.textContent = done ? '2026.02 已盖' : '点击盖章';
    });
    const mapReadout = $('#stampCountReadout');
    if (mapReadout) mapReadout.textContent = `已盖 ${count} / ${STAMP_CATALOG.length} 枚巡礼朱印`;
    const atlasCount = $('#atlasStampCount');
    if (atlasCount) atlasCount.textContent = `${count} / ${STAMP_CATALOG.length}`;
  }

  /* ------------------------------------------------------------------------
     Atmosphere Engine & Top Spine Controls
     ------------------------------------------------------------------------ */
  const atmosCanvas = $('#atmosphereCanvas');
  const atmos = atmosCanvas && window.AtmosphereEngine ? new window.AtmosphereEngine(atmosCanvas) : null;
  window.__v2Book.atmosphere = atmos;

  const audioBtn = $('#audioToggle');
  audioBtn?.addEventListener('click', async () => {
    const playing = await audio?.toggleBgm();
    audioBtn.classList.toggle('is-playing', Boolean(playing));
    audioBtn.setAttribute('aria-pressed', String(Boolean(playing)));
    const lbl = audioBtn.querySelector('.btn-label');
    if (lbl) lbl.textContent = playing ? '播放中' : '音乐';
  });

  const quietBtn = $('#quietToggle');
  function setQuietMode(enabled) {
    document.body.classList.toggle('quiet-mode', enabled);
    if (quietBtn) {
      quietBtn.setAttribute('aria-pressed', String(enabled));
      const d = quietBtn.querySelector('.txt-desktop');
      const m = quietBtn.querySelector('.txt-mobile');
      if (d) d.textContent = enabled ? '互动模式' : '纯净书页';
      if (m) m.textContent = enabled ? '互动' : '纯读';
    }
    try { localStorage.setItem('jp2026_quiet', enabled ? '1' : '0'); } catch (_) {}
  }
  if (quietBtn) {
    let savedQuiet = false;
    try { savedQuiet = localStorage.getItem('jp2026_quiet') === '1'; } catch (_) {}
    if (savedQuiet || matchMedia('(prefers-reduced-motion: reduce)').matches) setQuietMode(true);
    quietBtn.addEventListener('click', () => setQuietMode(!document.body.classList.contains('quiet-mode')));
  }

  const skyToggle = $('#skyToggle');
  const skyLabel = $('#skyLabel');
  function syncSkyToggle(isDark) {
    if (skyToggle) skyToggle.setAttribute('aria-checked', String(Boolean(isDark)));
    if (skyLabel) skyLabel.textContent = isDark ? '夜' : '昼';
  }

  function applyMood(mood) {
    if (document.body.classList.contains('quiet-mode')) {
      syncSkyToggle(false);
      return;
    }
    document.body.classList.remove('mood-dusk', 'mood-twilight', 'mood-lamp', 'mood-cyber', 'mood-miku', 'mood-dawn');
    if (mood && mood !== 'day') document.body.classList.add(`mood-${mood}`);
    const isDark = mood === 'twilight' || mood === 'lamp' || mood === 'cyber';
    syncSkyToggle(isDark);
  }

  const climateChips = $$('[data-climate]');
  function setClimateChipActive(mode) {
    climateChips.forEach((c) => c.classList.toggle('is-active', c.dataset.climate === mode));
  }

  skyToggle?.addEventListener('click', () => {
    if (document.body.classList.contains('quiet-mode')) setQuietMode(false);
    const currentlyDark = skyToggle.getAttribute('aria-checked') === 'true';
    const nextDark = !currentlyDark;
    const mode = nextDark ? 'twilight' : 'sunlight';
    setClimateChipActive(mode);
    atmos?.setManualMode(mode);
    applyMood(nextDark ? 'twilight' : 'day');
    audio?.playFoldClick();
  });

  climateChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      setClimateChipActive(chip.dataset.climate);
      const mode = chip.dataset.climate;
      if (mode === 'auto') {
        atmos?.setManualMode(null);
        handleScroll();
      } else {
        atmos?.setManualMode(mode);
        if (mode === 'twilight') applyMood('twilight');
        else if (mode === 'sunlight') applyMood('day');
      }
      audio?.playFoldClick();
    });
  });

  /* ------------------------------------------------------------------------
     4-Panel 3D Accordion Map
     ------------------------------------------------------------------------ */
  const mapBackdrop = $('#mapBackdrop');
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
  $$('[data-open-map]').forEach((b) => b.addEventListener('click', openMap));
  $('#closeMapBtn')?.addEventListener('click', closeMap);
  mapBackdrop?.addEventListener('click', (e) => { if (e.target === mapBackdrop) closeMap(); });

  /* ------------------------------------------------------------------------
     Exhibition Darkroom Lightbox (Uncropped + 2x Loupe + Swipe + Filmstrip Rail)
     ------------------------------------------------------------------------ */
  const lightbox = $('#lightbox');
  const lbImg = $('#lightboxImg');
  const lbViewport = $('#lightboxViewport');
  const lbStage = $('#lightboxStage');
  const lbZoomBtn = $('#lightboxZoomBtn');
  const lbThumbs = $('#lightboxThumbs');
  const lbCaption = $('#lightboxCaption');
  const lbCounter = $('#lightboxCounter');
  let zoomableImgs = [];
  let lbIdx = 0;

  function setLightboxZoom(zoomed) {
    if (!lbViewport) return;
    lbViewport.classList.toggle('is-zoomed', Boolean(zoomed));
    if (lbZoomBtn) {
      lbZoomBtn.setAttribute('aria-pressed', String(Boolean(zoomed)));
      lbZoomBtn.textContent = zoomed ? '还原 1×' : '放大 2×';
    }
    if (!zoomed) lbViewport.scrollTo({ top: 0, left: 0 });
  }

  function buildLightboxThumbs() {
    if (!lbThumbs) return;
    lbThumbs.innerHTML = zoomableImgs.map((img, i) => `
      <button type="button" class="lb-thumb" data-lb-idx="${i}" aria-label="查看第 ${i + 1} 张">
        <img src="${escAttr(img.getAttribute('src') || '')}" alt="" loading="lazy">
      </button>`).join('');
    $$('[data-lb-idx]', lbThumbs).forEach((btn) => {
      btn.addEventListener('click', () => renderLightbox(Number(btn.dataset.lbIdx)));
    });
  }

  function renderLightbox(idx) {
    if (!zoomableImgs.length || !lbImg) return;
    setLightboxZoom(false);
    lbIdx = (idx + zoomableImgs.length) % zoomableImgs.length;
    const t = zoomableImgs[lbIdx];
    lbImg.src = t.currentSrc || t.src;
    lbImg.alt = t.alt || '';
    if (lbCaption) lbCaption.textContent = t.dataset.caption || t.alt || '';
    const ch = CHAPTERS.find((c) => c.id === window.__v2Book.chapterId);
    const prefix = ch ? `${ch.tabNum} · ` : '';
    if (lbCounter) lbCounter.textContent = `${prefix}PLATE ${String(lbIdx + 1).padStart(2, '0')} / ${String(zoomableImgs.length).padStart(2, '0')}`;
    if (lbThumbs) {
      $$('.lb-thumb', lbThumbs).forEach((th, i) => {
        const active = i === lbIdx;
        th.classList.toggle('is-active', active);
        if (active) th.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
      });
    }
  }
  function openLightbox(idx) {
    renderLightbox(idx);
    if (lightbox) lightbox.hidden = false;
    document.body.style.overflow = 'hidden';
    $('#lightboxClose')?.focus();
  }
  function closeLightbox() {
    setLightboxZoom(false);
    if (lightbox) lightbox.hidden = true;
    if (lbImg) lbImg.src = '';
    document.body.style.overflow = '';
  }
  $('#lightboxClose')?.addEventListener('click', closeLightbox);
  $('#lightboxPrev')?.addEventListener('click', () => renderLightbox(lbIdx - 1));
  $('#lightboxNext')?.addEventListener('click', () => renderLightbox(lbIdx + 1));
  lbZoomBtn?.addEventListener('click', () => setLightboxZoom(!lbViewport?.classList.contains('is-zoomed')));
  lbViewport?.addEventListener('dblclick', () => setLightboxZoom(!lbViewport.classList.contains('is-zoomed')));
  lightbox?.addEventListener('click', (e) => { if (e.target === lightbox) closeLightbox(); });

  let lbTouchX = null;
  lbStage?.addEventListener('touchstart', (e) => {
    if (lbViewport?.classList.contains('is-zoomed')) return;
    lbTouchX = e.touches[0]?.clientX ?? null;
  }, { passive: true });
  lbStage?.addEventListener('touchend', (e) => {
    if (lbTouchX === null || lbViewport?.classList.contains('is-zoomed')) { lbTouchX = null; return; }
    const dx = (e.changedTouches[0]?.clientX ?? lbTouchX) - lbTouchX;
    lbTouchX = null;
    if (Math.abs(dx) > 42) renderLightbox(dx < 0 ? lbIdx + 1 : lbIdx - 1);
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (lightbox && !lightbox.hidden) closeLightbox();
      else if (mapBackdrop?.classList.contains('is-open')) closeMap();
    } else if (lightbox && !lightbox.hidden) {
      if (e.key === 'ArrowLeft') renderLightbox(lbIdx - 1);
      if (e.key === 'ArrowRight') renderLightbox(lbIdx + 1);
    }
  });

  /* ------------------------------------------------------------------------
     HTML Template Builders for Curated Photo-Monograph Layouts & Widgets
     ------------------------------------------------------------------------ */
  function escAttr(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }

  function renderPhotoPlate(p, figNo, extraClass = '') {
    const figLabel = figNo ? `<span class="plate-fig-no">PLATE ${String(figNo).padStart(2, '0')}</span>` : '';
    return `
      <figure class="photo-plate reveal ${extraClass}">
        <div class="photo-mount">
          <img src="${escAttr(p.src)}" alt="${escAttr(p.alt)}" loading="eager" decoding="async" data-zoom data-caption="${escAttr(p.caption || p.alt)}">
        </div>
        <figcaption><span>${figLabel} — ${escAttr(p.caption || p.alt)}</span><code>${escAttr(p.code || 'ARCHIVE')}</code></figcaption>
      </figure>`;
  }

  const FOOD_ROLL_RE = /虾堡|可乐饼|定食|烤肉|羊羊亭|汉堡|拉面|寿司|冰淇淋|可口可乐|意面|猪排|担担面|酸奶|抹茶|蛋挞|夜宵|脏脏包|美食|小丑/i;

  function renderContactFilmstrip(photos, counter) {
    const startNo = counter.n + 1;
    const endNo = counter.n + photos.length;
    const isSlide = photos.some((p) => FOOD_ROLL_RE.test(`${p.caption || ''} ${p.alt || ''}`));
    const rollBadge = isSlide ? 'FUJICHROME PROVIA 100F · 彩色反转正片' : 'KODAK PORTRA 400 · 35MM 彩色负片';
    const frameTag = isSlide ? 'FUJI RDP III · 100F' : 'KODAK 400 PORTRA';

    const cards = photos.map((p, idx) => {
      counter.n += 1;
      const frame = `${String(counter.n).padStart(2, '0')}A`;
      return `
        <figure class="film-contact-card" style="--frame-index:${idx};">
          <div class="film-frame-code"><span>▸ ${frame}</span><span>${frameTag}</span></div>
          <div class="film-neg-frame">
            <img src="${escAttr(p.src)}" alt="${escAttr(p.alt)}" loading="lazy" draggable="false" data-zoom data-caption="${escAttr(p.caption || p.alt)}">
            ${isSlide ? '<i class="film-slide-sheen" aria-hidden="true"></i>' : '<i class="film-neg-tint" aria-hidden="true"></i>'}
          </div>
          <figcaption class="film-neg-meta">
            <b>${String(counter.n).padStart(2, '0')}</b>
            <span>${escAttr(p.caption || p.alt)}</span>
          </figcaption>
        </figure>`;
    }).join('');

    const gradId = `leaderGrad-${startNo}-${isSlide ? 's' : 'n'}`;
    const leaderTop = isSlide ? '#131618' : '#3e2212';
    const leaderMid = isSlide ? '#090b0c' : '#2c170b';
    const leaderBot = isSlide ? '#111416' : '#3a1f0f';
    const leaderStroke = isSlide ? '#2f4d42' : '#6b3e1f';
    const leaderInk = isSlide ? '#52e3a1' : '#f4be58';

    return `
      <div class="film-contact-wrap reveal ${isSlide ? 'is-slide-roll' : 'is-negative-roll'}" data-film-roll data-roll-kind="${isSlide ? 'slide' : 'negative'}">
        <div class="film-contact-head">
          <span><b>${rollBadge}</b> · PLATE ${String(startNo).padStart(2, '0')}–${String(endNo).padStart(2, '0')}（${photos.length} 帧）</span>
          <div class="film-head-actions">
            ${isSlide
              ? `<button type="button" class="film-develop-btn" data-film-develop aria-pressed="false">观片台背光 ☀</button>`
              : `<button type="button" class="film-develop-btn" data-film-develop aria-pressed="false">显影全卷 ☀</button>`}
            <span class="film-scroll-hint">${isSlide ? '可按住拖拽拉片 · 右端收窄片头 →' : '悬停单帧显影 · 拖拽拉片看片头 →'}</span>
          </div>
        </div>
        <div class="film-contact-strip" data-film-drag>
          <div class="film-strip-ribbon">
            <div class="film-canister" aria-hidden="true">
              <div class="canister-spool"></div>
              <div class="canister-cap top"></div>
              <div class="canister-body">
                <span class="canister-brand">${isSlide ? 'FUJICHROME' : 'KODAK'}</span>
                <span class="canister-sub">${isSlide ? 'COLOR REVERSAL' : 'COLOR NEGATIVE'}</span>
                <strong class="canister-model">${isSlide ? 'PROVIA' : 'PORTRA'}</strong>
                <span class="canister-iso">${isSlide ? '100F' : '400'}</span>
                <div class="canister-foot">
                  <small class="canister-spec">${isSlide ? 'E-6 · 135-36' : 'C-41 · 135-36'}</small>
                  <span class="canister-dx" title="DX CAS">DX</span>
                </div>
              </div>
              <div class="canister-cap bottom"></div>
              <div class="canister-velvet"></div>
            </div>
            <div class="film-frames-body">
              <div class="film-sprocket-row top" aria-hidden="true"></div>
              <div class="film-frames-row">${cards}</div>
              <div class="film-sprocket-row bottom" aria-hidden="true"></div>
            </div>
            <div class="film-leader-tongue" aria-hidden="true">
              <svg class="film-leader-svg" viewBox="0 0 218 210" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="${leaderTop}"/>
                    <stop offset="50%" stop-color="${leaderMid}"/>
                    <stop offset="100%" stop-color="${leaderBot}"/>
                  </linearGradient>
                </defs>
                <path d="M0,0 L192,0 C208,0 218,10 218,26 L218,86 C218,101 206,110 186,110 L118,110 C92,110 74,122 60,152 L44,186 C35,203 20,210 0,210 Z" fill="url(#${gradId})"/>
                <path d="M0,0.75 L192,0.75 C207.5,0.75 217.25,10.2 217.25,26 L217.25,86 C217.25,100.4 205.5,109.25 186,109.25 L118,109.25 C91.6,109.25 73.4,121.6 59.3,151.8 L43.3,185.8 C34.4,202.4 19.6,209.25 0,209.25" fill="none" stroke="${leaderStroke}" stroke-width="1.5"/>
                <rect x="11" y="5" width="11" height="15" rx="2.6" fill="#ece6d8"/>
                <rect x="39" y="5" width="11" height="15" rx="2.6" fill="#ece6d8"/>
                <rect x="67" y="5" width="11" height="15" rx="2.6" fill="#ece6d8"/>
                <rect x="95" y="5" width="11" height="15" rx="2.6" fill="#ece6d8"/>
                <rect x="123" y="5" width="11" height="15" rx="2.6" fill="#ece6d8"/>
                <rect x="151" y="5" width="11" height="15" rx="2.6" fill="#ece6d8"/>
                <rect x="179" y="5" width="11" height="15" rx="2.6" fill="#ece6d8"/>
                <rect x="11" y="190" width="11" height="15" rx="2.6" fill="#ece6d8" opacity="0.92"/>
              </svg>
              <div class="film-leader-copy" style="color:${leaderInk};">
                <small>${isSlide ? 'FUJICHROME' : 'KODAK'}</small>
                <strong>${isSlide ? 'PROVIA 100F' : 'PORTRA 400'}</strong>
                <span>36 EXP · DX ▸</span>
              </div>
            </div>
          </div>
        </div>
      </div>`;
  }

  function renderPlaceCard(card) {
    if (!card) return '';
    return `
      <aside class="place-guide-card">
        <div class="place-guide-top">
          <span class="place-guide-tag">${escAttr(card.tag)}</span>
          <span class="place-rating-badge"><b>${escAttr(card.rating)}</b><small>${escAttr(card.ratingLabel)}</small></span>
        </div>
        <h4 class="place-guide-name">${escAttr(card.name)}</h4>
        <p class="place-guide-jp">${escAttr(card.jp)}</p>
        <dl class="place-guide-dl">
          ${(card.rows || []).map(([k, v]) => `<div><dt>${escAttr(k)}</dt><dd>${escAttr(v)}</dd></div>`).join('')}
        </dl>
        ${card.tip ? `<p class="place-guide-tip">${escAttr(card.tip)}</p>` : ''}
      </aside>`;
  }

  function renderHandNote(text) {
    if (!text) return '';
    return `
      <div class="techo-hand-note">
        <svg class="hand-arrow-svg" viewBox="0 0 46 28" width="42" height="24" fill="none" aria-hidden="true">
          <path d="M40 22 C26 24, 14 16, 6 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="2.5 2.5"/>
          <path d="M13 6 L5.5 6.5 L7.5 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <p>${escAttr(text)}</p>
      </div>`;
  }

  function renderStickers(stickers) {
    if (!stickers || !stickers.length) return '';
    return `
      <div class="techo-craft-sticker-tray">
        ${stickers.map((st, idx) => `
          <button type="button" class="craft-sticker-btn anim-${escAttr(st.anim || 'wobble')}" data-craft-sticker data-sound="${escAttr(st.sound || 'fold')}" style="--st-rot:${idx % 2 === 0 ? '-3.2deg' : '3.6deg'};" title="轻点互动小贴纸">
            <img src="${escAttr(st.img)}" alt="${escAttr(st.caption)}" loading="lazy">
            <span>${escAttr(st.caption)}</span>
          </button>`).join('')}
      </div>`;
  }

  function renderStampEmblem(id) {
    const icons = {
      'narita-t2': '<path d="M5 19 L19 5 M12 6 L19 5 L18 12 M7 17 L4 15 M9 19 L7 21" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="7.5" cy="8.5" r="2.2" stroke="currentColor" stroke-width="1.3"/>',
      'tokyo-tower': '<path d="M12 2.5 V5 M10.2 5 H13.8 L16.2 21 M10.2 5 L7.8 21 M8.6 15.5 H15.4 M9.5 10.5 H14.5 M6 21 H18" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
      'shinjuku-gyoen': '<path d="M3.5 11 L12 5 L20.5 11 M6 11 V19 M18 11 V19 M4 19 H20 M9.5 14 V16.5 M14.5 14 V16.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 2.5 L6 4.5 M12 1.8 L11 3.8 M17 2.5 L16 4.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>',
      'shinjuku-isetan': '<rect x="4" y="6" width="16" height="14" stroke="currentColor" stroke-width="1.6"/><path d="M9 20 V14.5 A3 3 0 0 1 15 14.5 V20 M7 9.5 H9.5 M14.5 9.5 H17 M12 3 V6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
      'akiba-radio': '<rect x="5" y="4" width="14" height="16" rx="1" stroke="currentColor" stroke-width="1.6"/><path d="M8 9 H16 M8 13 H16 M12 4 V1.8 M9 16.5 H15" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
      'shibuya-p5': '<path d="M3 7 H21 M3 17 H21 M7 3 V21 M17 3 V21 M9.5 10 H14.5 M9.5 14 H14.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/>',
      'goryokaku-conan': '<polygon points="12,2.5 14.7,8.8 21.5,9.3 16.3,13.7 17.9,20.4 12,16.8 6.1,20.4 7.7,13.7 2.5,9.3 9.3,8.8" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
      'hakodate-mt': '<path d="M3 18 Q8.5 12 12 12 Q15.5 12 21 18 M3 14 Q9 10 12 12 Q15 10 21 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="12" cy="6.5" r="1.4" fill="currentColor"/><circle cx="7" cy="7.5" r="1" fill="currentColor"/><circle cx="17" cy="7.5" r="1" fill="currentColor"/>',
      'snow-miku': '<path d="M12 2.5 V21.5 M3.8 7.2 L20.2 16.8 M20.2 7.2 L3.8 16.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="12" cy="12" r="2.6" stroke="currentColor" stroke-width="1.4"/>',
      'dayx-finish': '<path d="M3 18 L9.5 7.5 L12 10 L14.5 7.5 L21 18 Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8.5 11.5 L12 13 L15.5 11.5" stroke="currentColor" stroke-width="1.3"/>'
    };
    const path = icons[id] || '<circle cx="12" cy="12" r="6" stroke="currentColor" stroke-width="1.6"/><path d="M12 8 V16 M8 12 H16" stroke="currentColor" stroke-width="1.5"/>';
    return `<svg class="eki-stamp-svg" viewBox="0 0 24 24" width="26" height="26" fill="none" aria-hidden="true">${path}</svg>`;
  }

  function renderEkiStampBtn(stampId, label, locked = false) {
    const cleanLabel = escAttr(label).replace(/\n/g, '<br>');
    if (locked) {
      return `
        <button type="button" class="eki-stamp-btn is-locked" disabled>
          <span class="eki-stamp-ring">
            <svg class="eki-stamp-svg" viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
              <rect x="6" y="11" width="12" height="9" stroke="currentColor" stroke-width="1.5"/>
              <path d="M8.5 11 V8 A3.5 3.5 0 0 1 15.5 8 V11" stroke="currentColor" stroke-width="1.5"/>
            </svg>
            <b>${cleanLabel}</b>
            <small>NEXT TRIP</small>
          </span>
        </button>`;
    }
    return `
      <button type="button" class="eki-stamp-btn" data-stamp-id="${escAttr(stampId)}" aria-pressed="false">
        <span class="eki-stamp-ring">
          ${renderStampEmblem(stampId)}
          <b>${cleanLabel}</b>
          <small>点击盖章</small>
        </span>
      </button>`;
  }

  function renderPhotoGroup(photos, counter = { n: 0, pairFlip: false }) {
    if (!photos || !photos.length) return '';
    const nextFig = () => { counter.n += 1; return counter.n; };

    if (photos.length === 1) {
      return `<div class="photo-hero-spread">${renderPhotoPlate(photos[0], nextFig())}</div>`;
    }
    if (photos.length === 2) {
      return `<div class="photo-asymmetric" data-photo-pair>${renderPhotoPlate(photos[0], nextFig())}${renderPhotoPlate(photos[1], nextFig())}</div>`;
    }
    if (photos.length === 3) {
      return `
        <div class="photo-trio-editorial">
          ${renderPhotoPlate(photos[0], nextFig())}
          <div class="photo-trio-editorial-side">
            ${renderPhotoPlate(photos[1], nextFig())}
            ${renderPhotoPlate(photos[2], nextFig())}
          </div>
        </div>`;
    }
    if (photos.length === 4) {
      return `
        <div class="photo-asymmetric" data-photo-pair>${renderPhotoPlate(photos[0], nextFig())}${renderPhotoPlate(photos[1], nextFig())}</div>
        <div class="photo-asymmetric" data-photo-pair>${renderPhotoPlate(photos[2], nextFig())}${renderPhotoPlate(photos[3], nextFig())}</div>`;
    }

    // 5+ photos: curate into balanced spreads and authentic 35mm negative filmstrips
    let html = '';
    html += `<div class="photo-asymmetric" data-photo-pair>${photos.slice(0, 2).map((p) => renderPhotoPlate(p, nextFig())).join('')}</div>`;
    const rest = photos.slice(2);
    if (rest.length <= 6) {
      html += renderContactFilmstrip(rest, counter);
    } else {
      html += renderContactFilmstrip(rest.slice(0, 4), counter);
      html += `<div class="photo-hero-spread">${renderPhotoPlate(rest[4], nextFig())}</div>`;
      html += renderPhotoGroup(rest.slice(5), counter);
    }
    return html;
  }

  function renderBlocks(blocks) {
    if (!blocks || !blocks.length) return '';
    return blocks.map((b, idx) => {
      if (b.type === 'note') {
        return `<div class="editorial-note"><strong>NOTE · 旅途备忘</strong>${b.html}</div>`;
      }
      if (b.type === 'aside') {
        return `<p class="aside-beat">${b.html}</p>`;
      }
      return `<p class="${idx === 0 ? 'drop-cap' : ''}">${b.html}</p>`;
    }).join('');
  }

  function renderTicket(t) {
    if (!t) return '';
    return `
      <div class="transit-ticket ${t.accent === 'vermilion' ? 'accent-vermilion' : ''}">
        <div class="ticket-head"><span>${escAttr(t.head)}</span><span>${escAttr(t.sub)}</span></div>
        <div class="ticket-main-line"><strong>${escAttr(t.route)}</strong><span>${escAttr(t.meta)}</span></div>
        <div class="ticket-foot"><span>${escAttr(t.footL)}</span><span>${escAttr(t.footR)}</span></div>
      </div>`;
  }

  function renderVellumCore(w) {
    return `
      <div class="vellum-wrap ${w.sideSpread ? 'is-side-spread' : ''}">
        <div class="vellum-stage reveal ${w.uncropped ? 'is-uncropped' : ''}" data-vellum-stage="${escAttr(w.id)}">
          <span class="vellum-tape vellum-tape-l" aria-hidden="true"></span>
          <span class="vellum-tape vellum-tape-r" aria-hidden="true"></span>
          <div class="vellum-base">
            <img src="${escAttr(w.img)}" alt="${escAttr(w.alt)}" loading="lazy" data-zoom data-caption="${escAttr(w.alt)}">
          </div>
          <div class="vellum-flap" data-vellum-toggle role="button" tabindex="0" aria-label="掀起半透明硫酸纸护页">
            <div class="vellum-flap-top"><span>VELLUM OVERLAY · 半透明硫酸纸</span><span>${escAttr(w.coord)}</span></div>
            <div class="vellum-flap-center"><h4>${escAttr(w.flapTitle)}</h4><p>${escAttr(w.flapText)}</p></div>
            <span class="vellum-flap-corner">沿顶部纸胶带折痕掀起 ↗</span>
          </div>
        </div>
        <div class="vellum-controls">
          <span>硫酸纸护页 · 隐约透出底层原片</span>
          <button type="button" class="vellum-toggle-btn" data-vellum-btn="${escAttr(w.id)}">掀开硫酸纸 ↗</button>
        </div>
      </div>`;
  }

  function renderWidget(w) {
    if (!w) return '';
    switch (w.type) {
      case 'boardingPass':
        return `
          <div class="boarding-stage reveal">
            <p class="boarding-gutter-hint" data-pass-hint>点击右侧虚线撕口 · 撕票检票</p>
            <article class="boarding-pass-card" data-boarding-card="${escAttr(w.id)}" data-next-ch="${escAttr(w.nextChapter || '')}">
              <div class="pass-body">
                <div class="pass-top"><span>BOARDING PASS / 登機証</span><span>${escAttr(w.date)}</span></div>
                <div class="pass-route">
                  <div class="pass-code"><strong>${escAttr(w.from)}</strong><small>${escAttr(w.fromSub)}</small></div>
                  <div class="pass-plane-track"><span class="pass-plane-icon" aria-hidden="true">✈</span></div>
                  <div class="pass-code" style="text-align:right;"><strong>${escAttr(w.to)}</strong><small>${escAttr(w.toSub)}</small></div>
                </div>
                <div class="pass-meta-row">${w.meta.map(([k, v]) => `<div>${escAttr(k)}<b>${escAttr(v)}</b></div>`).join('')}</div>
                <div class="pass-boarded-stamp" aria-hidden="true">${escAttr(w.stampText)}</div>
              </div>
              <div class="pass-perforation" data-tear-trigger role="button" tabindex="0" aria-label="沿虚线撕票"></div>
              <div class="pass-stub" data-tear-trigger role="button" tabindex="0" aria-label="撕下副券">
                <div>
                  <div class="pass-top" style="padding-bottom:8px;"><span>STUB / 副券</span><span>01A</span></div>
                  <p style="margin:12px 0 8px;font-family:var(--mono);font-size:10px;color:#6d665c;line-height:1.6;">${w.stubLines.map(escAttr).join('<br>')}</p>
                </div>
                <div><div class="pass-barcode" aria-hidden="true"></div><div class="pass-tear-cta">沿虚线撕票检票 ✂</div></div>
              </div>
            </article>
          </div>`;

      case 'vellumStamp':
        return `
          ${w.sideSpread ? '' : renderVellumCore(w)}
          <div class="stamp-station reveal">
            <div class="stamp-station-info">
              <p>PILGRIMAGE EKI-STAMP / 圣地巡礼駅スタンプ · ANITABI</p>
              <h4>${escAttr(w.flapTitle)}</h4>
              <small>点击右侧实体朱印「咚」一下落印，同步收入全书巡礼集章册。</small>
              ${w.anitabi ? `<div class="stamp-links"><a href="${escAttr(w.anitabi)}" target="_blank" rel="noopener noreferrer">↗ 打开 Anitabi 精准坐标</a></div>` : ''}
            </div>
            <div class="eki-stamp-pad">
              ${renderEkiStampBtn(w.stampId, w.stampLabel, false)}
              ${w.lockedLabel ? renderEkiStampBtn('', w.lockedLabel, true) : ''}
            </div>
          </div>`;

      case 'singleStamp':
        return `
          <div class="stamp-station reveal">
            <div class="stamp-station-info">
              <p>PILGRIMAGE EKI-STAMP / 圣地巡礼駅スタンプ · ANITABI</p>
              <h4>${escAttr(w.title)}</h4>
              <small>${escAttr(w.desc)}</small>
              <div class="stamp-links"><a href="${escAttr(w.anitabi)}" target="_blank" rel="noopener noreferrer">↗ Anitabi 圣地坐标</a></div>
            </div>
            <div class="eki-stamp-pad">
              ${renderEkiStampBtn(w.stampId, w.stampLabel, false)}
            </div>
          </div>`;

      case 'twilightBundle':
        return `
          <div class="twilight-aperture-wrap reveal" data-scene="d1-roppongi" data-mood="twilight" data-weather="twilight">
            <div class="aperture-header">
              <div><p data-ap-mood>夕阳微霞 · GOLDEN HOUR</p><h3>${escAttr(w.title)}</h3></div>
              <div class="aperture-clock" data-ap-clock>17:07</div>
            </div>
            <div class="aperture-shell">
              <div class="aperture-stage" data-ap-stage style="--mix: 0.32;">
                <img class="aperture-base" src="${escAttr(w.dayImg)}" alt="夕阳下的东京" loading="lazy">
                <div class="aperture-overlay"><img src="${escAttr(w.nightImg)}" alt="蓝调时刻的东京" loading="lazy"></div>
                <div class="aperture-divider" aria-hidden="true">
                  <div class="aperture-knob">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="9 18 3 12 9 6"></polyline>
                      <polyline points="15 6 21 12 15 18"></polyline>
                    </svg>
                  </div>
                </div>
                <span class="aperture-badge left" data-ap-badge-l>${escAttr(w.labelLeft)}</span>
                <span class="aperture-badge right" data-ap-badge-r>${escAttr(w.labelRight)}</span>
              </div>
            </div>
            <div class="pull-tab-rail">
              <button type="button" class="aperture-snap-btn is-active" data-ap-snap="0">16:45 夕阳</button>
              <input type="range" class="pull-tab-input" data-ap-slider min="0" max="100" value="32" aria-label="拉动光圈切换夕阳与蓝调">
              <button type="button" class="aperture-snap-btn" data-ap-snap="1">18:05 蓝调</button>
            </div>
          </div>

          <div class="fuji-spread reveal" data-scene="d1-roppongi" data-mood="twilight" data-weather="twilight">
            <figure class="photo-plate viewfinder-plate" id="fujiViewfinder">
              <div class="photo-mount">
                <img src="${escAttr(w.fujiImg)}" alt="孤高的富士山" loading="lazy" data-zoom data-caption="孤高的富士山 · 从六本木遥望 80 公里外">
                <div class="viewfinder-hud vf-corners" aria-hidden="true">
                  <div class="vf-row"><span>REC · TELEPHOTO</span><span class="vf-af-badge" id="fujiAfBadge">AF-S · OUT OF FOCUS</span></div>
                  <div class="vf-reticle"></div>
                  <div class="vf-row">
                    <span>200mm · f/4.0 · ISO 800</span>
                    <span class="vf-scale-bar"><span>12m</span><span class="vf-scale-track"><i class="vf-scale-dot"></i></span><span>∞</span></span>
                  </div>
                </div>
              </div>
              <figcaption>
                <span>孤高的富士山 · 80 公里外（默认失焦）</span>
                <button type="button" class="vf-focus-btn" id="fujiFocusBtn">半按快门对焦富士山 ◎</button>
              </figcaption>
            </figure>

            <div>
              <div class="darkroom-log-card">
                <strong>DARKROOM FIELD NOTE · ROPPONGI 250M</strong>
                夕阳沉入地平线后，80 公里外的富士山轮廓只在蓝调前十余分钟清晰浮现。旁边有人架着中画幅胶片机按下沉闷的“哐哐”快门，而我的当务之急是去楼下麦当劳补一口热虾堡。
              </div>
              <div class="diner-receipt" id="dinerReceipt">
                <h4><span>McDONALD’S ROPPONGI</span><span>17:00+</span></h4>
                <ul>
                  <li><span>倍えびフィレオ（双层虾堡）</span><span>¥500+</span></li>
                  <li><span>サイドサラダ（替换薯条）</span><span>事故源</span></li>
                  <li><span>总价</span><span>&lt; ¥1,000</span></li>
                </ul>
                <div class="receipt-verdict"><span>总体评价</span><strong>顶 级</strong></div>
                <button type="button" class="dressing-btn" id="dressingBtn">挤压一次令人迷惑的色拉酱包</button>
              </div>
            </div>
          </div>`;

      case 'towerStamp':
        return `
          <div class="stamp-station reveal">
            <div class="stamp-station-info">
              <p>PILGRIMAGE EKI-STAMP / 东京塔</p>
              <h4>《漆黑的追踪者》&amp;《幽灵线：东京》</h4>
              <small>在 150m Main Deck 盖下第一夜的赤红铁塔朱印。</small>
              <div class="stamp-links"><a href="${escAttr(w.anitabi)}" target="_blank" rel="noopener noreferrer">↗ Anitabi 东京塔坐标</a></div>
            </div>
            <div class="eki-stamp-pad">
              ${renderEkiStampBtn(w.stampId, w.stampLabel, false)}
            </div>
          </div>`;

      case 'bedsideAlarm':
        return `
          <div class="bedside-card reveal">
            <div class="bedside-clock" id="alarmReadout">22:40<small>泡完澡轻飘飘 · 还没定明早闹钟</small></div>
            <button type="button" class="editorial-link" id="alarmToggleBtn" aria-pressed="false">定一下 07:00 闹钟先</button>
          </div>
          <p class="goodnight-signoff reveal">(～﹃～)~zZ</p>`;

      case 'omikuji':
        return `
          <div class="omikuji-card reveal" id="omikujiCard">
            <p class="sidenote-label">SENSO-JI OMIKUJI · 100 円木制签筒</p>
            <div class="omikuji-layout">
              <div class="omikuji-art">
                <img src="assets/craft/asakusa-omikuji.webp" alt="浅草寺木制签筒剪纸插画">
              </div>
              <div class="omikuji-slip" id="omikujiSlip">
                <div>
                  <h4 style="margin:0 0 6px;font-size:17px;" id="omikujiTitle">浅草寺御神签 · 第七十三番</h4>
                  <p style="margin:0;font-size:13px;color:#554e44;line-height:1.7;" id="omikujiDesc">同伴投 100 円抽中的原装运势：末吉。如果抽到“凶”，就可以把厄运留在浅草寺体验完整流程了。</p>
                </div>
                <div class="omikuji-rank" id="omikujiRank">末吉</div>
              </div>
            </div>
            <button type="button" class="editorial-link" id="omikujiBtn" style="border-color:#191816;color:#191816;">投 100 円摇一摇签筒 🎲</button>
          </div>`;

      case 'nixieMeter':
        return `
          <div class="nixie-stage reveal">
            <div style="display:flex;justify-content:space-between;align-items:center;font-family:var(--mono);font-size:10.5px;color:#d6a97a;">
              <span>DIVERGENCE METER · 世界线变动率探测仪</span>
              <span id="nixieLineLabel">β WORLDLINE · 秋叶原之夜</span>
            </div>
            <div class="nixie-tubes" id="nixieTubes" aria-live="polite">
              <span class="nixie-digit">1</span><span class="nixie-digit is-dot">.</span>
              <span class="nixie-digit">1</span><span class="nixie-digit">3</span>
              <span class="nixie-digit">0</span><span class="nixie-digit">4</span>
              <span class="nixie-digit">2</span><span class="nixie-digit">6</span>
            </div>
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
              <button type="button" class="editorial-link nixie-switch-btn" id="nixieSwitchBtn">发动 Reading Steiner · 切换 α / β 世界线 ⚡</button>
              <a href="${escAttr(w.anitabi)}" target="_blank" rel="noopener noreferrer" style="font-family:var(--mono);font-size:11px;color:#8ad4e0;">↗ Anitabi 广播会馆坐标</a>
            </div>
          </div>
          <div class="stamp-station reveal">
            <div class="stamp-station-info">
              <p>PILGRIMAGE EKI-STAMP / 秋葉原</p>
              <h4>ラジオ会館 · 《命运石之门》</h4>
              <small>时空机器砸落楼顶、改变世界的地方。</small>
            </div>
            <div class="eki-stamp-pad">
              ${renderEkiStampBtn(w.stampId, w.stampLabel, false)}
            </div>
          </div>`;

      case 'starFortress':
        return `
          <div class="star-overlay-wrap reveal" id="starOverlayWrap" style="margin:28px 0;">
            <figure class="photo-plate">
              <div class="photo-mount">
                <img src="${escAttr(w.img)}" alt="五棱郭俯瞰相机原片" loading="lazy" data-zoom data-caption="五棱郭塔俯瞰纯白星形要塞 · 相机原片">
                <svg class="star-blueprint-svg" viewBox="0 0 200 200" fill="none" aria-hidden="true">
                  <polygon points="100,14 123,72 186,74 136,112 154,174 100,138 46,174 64,112 14,74 77,72" stroke="#c83e2b" stroke-width="1.6" stroke-dasharray="5 3"/>
                  <circle cx="100" cy="100" r="88" stroke="rgba(200,62,43,0.45)" stroke-width="0.9" stroke-dasharray="2 4"/>
                </svg>
              </div>
              <figcaption>
                <span>五棱郭俯瞰 · 相机原片</span>
                <button type="button" class="vf-focus-btn" id="starToggleBtn">叠加五棱星几何测绘线 ★</button>
              </figcaption>
            </figure>
          </div>
          <div class="stamp-station reveal">
            <div class="stamp-station-info">
              <p>PILGRIMAGE EKI-STAMP / 函馆五棱郭</p>
              <h4>《名侦探柯南：百万美元的五棱星》</h4>
              <div class="stamp-links"><a href="${escAttr(w.anitabi)}" target="_blank" rel="noopener noreferrer">↗ Anitabi 五棱郭坐标</a></div>
            </div>
            <div class="eki-stamp-pad">
              ${renderEkiStampBtn(w.stampId, w.stampLabel, false)}
            </div>
          </div>`;

      case 'shimaEnaga':
        return `
          <div class="enaga-card reveal" id="enagaCard">
            <div class="enaga-art" id="enagaTap" role="button" tabindex="0" aria-label="轻点北海道雪之妖精">
              <img src="assets/craft/shima-enaga.webp" alt="北海道雪之妖精银喉长尾山雀剪纸插画">
            </div>
            <div>
              <p class="sidenote-label">HOKKAIDO SNOW FAIRY · 银喉长尾山雀</p>
              <h4 style="margin:0 0 8px;font-size:17px;color:var(--page-fg);">大沼雪原的毛球小精灵（シマエナガ）</h4>
              <p id="enagaMsg" style="margin:0 0 14px;font-size:13.5px;color:var(--page-muted);line-height:1.75;">零下雪林里的北海道限定团子。点击它，听它在枝头轻轻扑棱一声雪。</p>
              <button type="button" class="editorial-link ghost" id="enagaBtn">轻戳雪之妖精 ❄</button>
            </div>
          </div>`;

      case 'hakodateAperture':
        return `
          <div class="twilight-aperture-wrap reveal" data-scene="d5-mt" data-mood="twilight" data-weather="twilight">
            <div class="aperture-header">
              <div><p>MILLION DOLLAR VIEW · 函馆山光学光圈</p><h3>拨开人山人海，点亮百万美元夜景</h3></div>
              <div class="aperture-clock" data-ap-clock>17:45</div>
            </div>
            <div class="aperture-shell">
              <div class="aperture-stage" data-ap-stage style="--mix: 0.38;">
                <img class="aperture-base" src="${escAttr(w.crowdImg)}" alt="等待函馆山夜景的人潮" loading="lazy">
                <div class="aperture-overlay"><img src="${escAttr(w.nightImg)}" alt="函馆山百万美元夜景相机原片" loading="lazy"></div>
                <div class="aperture-divider" aria-hidden="true">
                  <div class="aperture-knob">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="9 18 3 12 9 6"></polyline>
                      <polyline points="15 6 21 12 15 18"></polyline>
                    </svg>
                  </div>
                </div>
                <span class="aperture-badge left" data-ap-badge-l>百万美元夜景真片</span>
                <span class="aperture-badge right" data-ap-badge-r>人人人人 · 观景人潮</span>
              </div>
            </div>
            <div class="pull-tab-rail">
              <button type="button" class="aperture-snap-btn is-active" data-ap-snap="0">人潮之中</button>
              <input type="range" class="pull-tab-input" data-ap-slider min="0" max="100" value="38" aria-label="拨开人潮查看函馆山百万美元夜景">
              <button type="button" class="aperture-snap-btn" data-ap-snap="1">百万夜景</button>
            </div>
          </div>
          <div class="stamp-station reveal">
            <div class="stamp-station-info">
              <p>PILGRIMAGE EKI-STAMP / 函馆山</p>
              <h4>世界三大夜景 · 一期一会</h4>
              <div class="stamp-links"><a href="${escAttr(w.anitabi)}" target="_blank" rel="noopener noreferrer">↗ Anitabi 函馆山坐标</a></div>
            </div>
            <div class="eki-stamp-pad">
              ${renderEkiStampBtn(w.stampId, w.stampLabel, false)}
            </div>
          </div>`;

      case 'mikuGacha':
        return `
          <div class="miku-gacha reveal" id="mikuGacha">
            <p class="sidenote-label" style="color:#1b7e78;">NEW CHITOSE 4F · 诚实的雪未来盲盒机</p>
            <div class="miku-gacha-window">
              <img id="mikuGachaImg" src="${escAttr(w.images[0] || '')}" alt="雪未来盲盒当前结果">
            </div>
            <p id="mikuGachaResult" style="margin:8px 0 12px;font-family:var(--mono);font-size:12px;">本次结果：没有开出雪未来，望周知。</p>
            <button type="button" class="editorial-link miku-roll-btn" id="mikuGachaBtn">再抽一发盲盒 / BLIND BOX ❄</button>
          </div>
          <div class="stamp-station reveal">
            <div class="stamp-station-info">
              <p>PILGRIMAGE EKI-STAMP / 新千歳空港 4F</p>
              <h4>雪ミク スカイタウン</h4>
              <div class="stamp-links"><a href="${escAttr(w.anitabi)}" target="_blank" rel="noopener noreferrer">↗ Anitabi 新千岁坐标</a></div>
            </div>
            <div class="eki-stamp-pad">
              ${renderEkiStampBtn(w.stampId, w.stampLabel, false)}
            </div>
          </div>`;

      case 'colophonAtlas':
        return `
          <div class="colophon-grid reveal">
            <div class="colophon-stat"><strong>31,000+</strong><span>完整原稿汉字</span></div>
            <div class="colophon-stat"><strong>136</strong><span>托管图床原片</span></div>
            <div class="colophon-stat"><strong id="atlasStampCount">0 / 10</strong><span>已盖巡礼朱印</span></div>
            <div class="colophon-stat"><strong>¥0</strong><span>纯静态零费用托管</span></div>
          </div>
          <div class="stamp-atlas-grid reveal">
            ${STAMP_CATALOG.map((s) => `
              <div class="stamp-atlas-card">
                ${renderEkiStampBtn(s.id, s.label, false)}
                <p><strong>${escAttr(s.work)}</strong><br><a href="${escAttr(s.anitabi)}" target="_blank" rel="noopener noreferrer">Anitabi ↗</a></p>
              </div>`).join('')}
            <div class="stamp-atlas-card">
              ${renderEkiStampBtn('', '成田 T1\n下次补完', true)}
              <p><strong>白色相簿2 展望台</strong><br>入境延误留下的约定</p>
            </div>
            <div class="stamp-atlas-card">
              ${renderEkiStampBtn('', '池袋\n下次补完', true)}
              <p><strong>MyGO!!!!! 圣地</strong><br>下一次东京必去</p>
            </div>
          </div>`;

      default:
        return '';
    }
  }

  /* ------------------------------------------------------------------------
     Render Any Chapter Seamlessly into #chapterStage (Continuous BGM!)
     ------------------------------------------------------------------------ */
  const stageEl = $('#chapterStage');
  const spineEl = $('#routeSpine');
  const chapterRibbon = $('#chapterRibbon');
  let activeSections = [];
  let activeSpineStops = [];
  let revealObserver = null;

  const CHAPTER_STICKERS = {
    prologue: ['✈', 'PVG PRE-FLIGHT', '#28456c', '-2.4deg'],
    day1: ['🗼', 'TOKYO 250M · 02.06', '#b83c2a', '2.6deg'],
    day2: ['☃', 'SNOW IN TOKYO', '#335275', '-3.1deg'],
    day3: ['✦', 'SHIBUYA → HAKODATE', '#4a3d66', '2.2deg'],
    day4: ['★', 'GORYOKAKU FORT', '#9d3629', '-2.5deg'],
    day5: ['✦', '1,000,000$ NIGHT', '#1f365c', '3.0deg'],
    day6: ['❄', 'SNOW MIKU 4F', '#1b726d', '-2.2deg'],
    day7: ['✈', 'ICN → PVG HOME', '#5c5346', '2.1deg'],
    dayx: ['♥', '2026.02 ARCHIVE', '#b83c2a', '-2.0deg']
  };

  let chapterGlider = null;
  function syncChapterGlider() {
    if (!chapterRibbon || !chapterGlider) return;
    const active = $('.chapter-tab.is-active', chapterRibbon);
    if (!active) return;
    chapterGlider.style.width = `${active.offsetWidth}px`;
    chapterGlider.style.transform = `translateX(${active.offsetLeft}px)`;
    chapterGlider.style.opacity = '1';
  }

  function buildTopRibbon() {
    if (!chapterRibbon) return;
    chapterRibbon.classList.add('has-glider');
    chapterRibbon.innerHTML = `<span class="chapter-glass-glider" aria-hidden="true"></span>` + CHAPTERS.map((ch) => `
      <button type="button" class="chapter-tab" data-ch-btn="${escAttr(ch.id)}">
        <b>${escAttr(ch.tabNum)}</b><span>${escAttr(ch.shortTitle)}</span>
      </button>`).join('');
    chapterGlider = $('.chapter-glass-glider', chapterRibbon);
    $$('[data-ch-btn]', chapterRibbon).forEach((btn) => {
      btn.addEventListener('click', () => loadChapter(btn.dataset.chBtn, true));
    });
    window.addEventListener('resize', () => requestAnimationFrame(syncChapterGlider), { passive: true });
  }

  function buildAccordionBookIndex() {
    const list = $('#mapChapterList');
    if (!list) return;
    list.innerHTML = CHAPTERS.map((ch) => `
      <li><button type="button" data-map-ch="${escAttr(ch.id)}">
        <span><b>${escAttr(ch.tabNum)}</b> · ${escAttr(ch.shortTitle)}</span>
        <small>${escAttr(ch.seal[1])}</small>
      </button></li>`).join('');
    $$('[data-map-ch]', list).forEach((btn) => {
      btn.addEventListener('click', () => {
        closeMap();
        loadChapter(btn.dataset.mapCh, true);
      });
    });
  }

  function renderChapter(chIdx) {
    const ch = CHAPTERS[chIdx];
    if (!ch || !stageEl) return;
    window.__v2Book.chapterId = ch.id;

    // Update top-of-page chapter cover chromatic aura smoothly
    if (Array.isArray(ch.aura) && ch.aura.length >= 3) {
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--aura-1', ch.aura[0]);
      rootStyle.setProperty('--aura-2', ch.aura[1]);
      rootStyle.setProperty('--aura-3', ch.aura[2]);
    }

    // Highlight chapter tab & glide underline smoothly
    $$('[data-ch-btn]').forEach((b) => b.classList.toggle('is-active', b.dataset.chBtn === ch.id));
    $('.chapter-tab.is-active')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    requestAnimationFrame(syncChapterGlider);

    // Build Left Ink Route Spine for this chapter
    if (spineEl) {
      spineEl.innerHTML = `
        <div class="route-spine-track" aria-hidden="true"></div>
        <div class="route-spine-progress" id="spineProgress" aria-hidden="true"></div>
        <a class="route-stop is-active" href="#ch-cover" data-stop="cover">
          <span>${escAttr(ch.tabNum)} · 扉页<small>${escAttr(ch.shortTitle)}</small></span>
        </a>
        ${ch.sections.map((s) => `
          <a class="route-stop" href="#${escAttr(s.id)}" data-stop="${escAttr(s.id)}">
            <span>${escAttr(s.stopLabel)}<small>${escAttr(s.stopSub)}</small></span>
          </a>`).join('')}
        <div class="route-spine-meta" id="spineMeta">
          <strong>${escAttr(ch.shortTitle)}</strong>
          ${escAttr(ch.seal[1])}
        </div>`;
    }

    // Populate Fold 03 of Accordion Map with current chapter's stops
    const stopList = $('#mapCurrentStops');
    if (stopList) {
      stopList.innerHTML = ch.sections.map((s) => `
        <li><button type="button" data-jump="#${escAttr(s.id)}">
          <span>${escAttr(s.stopLabel)}</span><small>${escAttr(s.stopSub)}</small>
        </button></li>`).join('');
      $$('[data-jump]', stopList).forEach((b) => {
        b.addEventListener('click', () => {
          const target = document.querySelector(b.dataset.jump);
          closeMap();
          if (target) setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }), 160);
        });
      });
    }

    const prevCh = CHAPTERS[chIdx - 1];
    const nextCh = CHAPTERS[chIdx + 1];
    const sticker = CHAPTER_STICKERS[ch.id] || ['✦', 'JAPAN JOURNI', '#28456c', '2deg'];

    const auraHtml = `
      <div class="chapter-aura" aria-hidden="true">
        <span class="aura-blob aura-1"></span>
        <span class="aura-blob aura-2"></span>
        <span class="aura-blob aura-3"></span>
        <span class="aura-blob aura-sheen"></span>
        <span class="aura-blob aura-ribbon-2"></span>
      </div>`;

    // Assemble chapter HTML
    const coverHtml = `
      <section class="spread cover-spread" id="ch-cover" data-scene="cover" data-mood="${escAttr(ch.mood)}" data-weather="${escAttr(ch.weather)}">
        <div class="cover-kanji-ghost" aria-hidden="true">${escAttr(ch.kanji)}</div>
        <svg class="ink-watermark" style="left:-36px;bottom:8px;width:420px;" viewBox="0 0 360 220" fill="none" aria-hidden="true">
          <path d="M18 195 Q95 140 150 112 Q188 92 215 118 Q265 162 342 195" stroke="currentColor" stroke-width="1.2"/>
          <path d="M275 195 L292 52 L298 52 L315 195 M281 142 H309 M286 105 H304 M295 28 V52" stroke="currentColor" stroke-width="1.1"/>
          <circle cx="96" cy="54" r="24" stroke="currentColor" stroke-width="0.9" stroke-dasharray="3 4"/>
        </svg>

        <div class="cover-copy">
          <p class="cover-kicker">${escAttr(ch.eyebrow)}</p>
          <div class="cover-title-wrap">
            <div class="cover-vertical-jp" aria-hidden="true">${escAttr(ch.verticalJp)}</div>
            <h1 class="cover-title">
              ${escAttr(ch.shortTitle)}
              <em>${escAttr(ch.subtitle)}</em>
            </h1>
          </div>
          <p class="cover-lead">${escAttr(ch.title)}</p>
          <div class="techo-sticker-row">
            <div class="postage-stamp">
              <div class="postage-stamp-art" aria-hidden="true">${escAttr(ch.stamp.char)}</div>
              <div class="postage-stamp-copy">
                <b>${escAttr(ch.stamp.head)}</b>
                ${escAttr(ch.stamp.line1)}<br>${escAttr(ch.stamp.line2)}
              </div>
            </div>
            <span class="techo-sticker" style="--sticker-bg:${sticker[2]};--sticker-rot:${sticker[3]};">
              <i>${sticker[0]}</i>${escAttr(sticker[1])}
            </span>
          </div>
          <div class="cover-colophon-row">
            ${ch.telemetry.map(([k, v]) => `<span>${escAttr(k)} <b>${escAttr(v)}</b></span>`).join('')}
          </div>
          <div class="cover-cta-row">
            <a class="editorial-link" href="#${escAttr(ch.sections[0]?.id || 'ch-cover')}">开始阅读本章 →</a>
            <button type="button" class="editorial-link ghost" data-open-map>四折行程地图</button>
            <a class="editorial-link ghost" href="contact-sheet.html">136 张印相表 ↗</a>
          </div>
        </div>

        <figure class="cover-plate">
          <div class="cover-plate-frame">
            <img src="${escAttr(ch.coverPhoto)}" alt="${escAttr(ch.shortTitle)}" data-zoom data-caption="${escAttr(ch.coverCaption)}" fetchpriority="high">
          </div>
          <div class="hanko-seal" aria-hidden="true"><span>${escAttr(ch.seal[0])}<small>${escAttr(ch.seal[1])}</small></span></div>
          <figcaption><span><b>${escAttr(ch.coverCaption)}</b></span><span>CLICK TO ZOOM</span></figcaption>
        </figure>
      </section>`;

    const plateCounter = { n: 0, pairFlip: false };
    const sectionsHtml = ch.sections.map((s) => {
      const isSideVellum = Boolean(s.widget?.type === 'vellumStamp' && s.widget.sideSpread);
      const hasSidebar = Boolean(s.sidenote || s.ticket || s.scribble || s.placeCard || s.handNote || (s.stickers && s.stickers.length));
      const videosHtml = (s.videos || []).map((vUrl) => `
        <figure class="video-plate reveal">
          <div class="video-plate-frame">
            <iframe src="${escAttr(vUrl)}" allowfullscreen loading="lazy" scrolling="no" title="旅途实拍视频"></iframe>
          </div>
          <figcaption><span>旅途实拍影像 · BILIBILI ARCHIVE</span><span>16:9</span></figcaption>
        </figure>`).join('');

      let bodyHtml = '';
      if (isSideVellum) {
        bodyHtml = `
          <div class="editorial-grid is-vellum-spread">
            <div class="grid-prose prose reveal">${renderBlocks(s.blocks)}</div>
            <div class="grid-side-vellum reveal">
              ${renderVellumCore(s.widget)}
            </div>
          </div>`;
      } else if (hasSidebar) {
        bodyHtml = `
          <div class="editorial-grid">
            <div class="grid-prose prose reveal">${renderBlocks(s.blocks)}</div>
            <aside class="grid-side reveal">
              ${s.ticket ? renderTicket(s.ticket) : ''}
              ${s.placeCard ? renderPlaceCard(s.placeCard) : ''}
              ${s.sidenote ? `<div class="sidenote"><p class="sidenote-label">${escAttr(s.sidenote.label)}</p><h4>${escAttr(s.sidenote.title)}</h4><p>${escAttr(s.sidenote.text)}</p></div>` : ''}
              ${s.handNote ? renderHandNote(s.handNote) : ''}
              ${s.stickers ? renderStickers(s.stickers) : ''}
              ${s.scribble ? `<div class="margin-scribble">${escAttr(s.scribble)}</div>` : ''}
            </aside>
          </div>`;
      } else {
        bodyHtml = `<div class="prose reveal" style="max-width:740px;">${renderBlocks(s.blocks)}</div>`;
      }

      return `
        <section class="spread" id="${escAttr(s.id)}" data-scene="${escAttr(s.id)}" data-mood="${escAttr(s.mood || ch.mood)}" data-weather="${escAttr(s.weather || ch.weather)}">
          <header class="chapter-header reveal">
            <p class="chapter-eyebrow">${escAttr(s.eyebrow)}</p>
            <h2>${escAttr(s.title)}</h2>
            <p class="chapter-sub">${escAttr(s.sub)}</p>
          </header>

          ${bodyHtml}

          ${s.quote ? `
            <div class="dawn-quote-stage reveal" id="dawnQuoteStage">
              <div class="dawn-sun-arc" aria-hidden="true"></div>
              <blockquote>${escAttr(s.quote.text)}</blockquote>
              <cite>${escAttr(s.quote.cite)}</cite>
            </div>` : ''}

          ${renderWidget(s.widget)}
          ${videosHtml}
          ${renderPhotoGroup(s.photos, plateCounter)}
        </section>`;
    }).join('');

    const targetNext = nextCh || CHAPTERS[0];
    const pagerHtml = `
      <nav class="chapter-pager-card reveal" aria-label="章节翻页">
        <button type="button" class="chapter-next-teaser" data-flip-ch="${escAttr(targetNext.id)}">
          <div class="chapter-next-thumb">
            <img src="${escAttr(targetNext.coverPhoto)}" alt="${escAttr(targetNext.shortTitle)}" loading="lazy">
          </div>
          <div class="chapter-next-copy">
            <small>${nextCh ? `NEXT CHAPTER · ${escAttr(nextCh.tabNum)}` : 'COLOPHON · 合卷重读'}</small>
            <strong>${escAttr(targetNext.shortTitle)} →</strong>
            <span>${escAttr(targetNext.subtitle)}</span>
          </div>
        </button>
        <div class="chapter-pager-actions">
          <button type="button" class="editorial-link" data-flip-ch="${escAttr(targetNext.id)}">${nextCh ? `翻至下一章 →` : '回到序幕 ↺'}</button>
          ${prevCh ? `<button type="button" class="editorial-link ghost" data-flip-ch="${escAttr(prevCh.id)}">← 上一章：${escAttr(prevCh.tabNum)}</button>` : `<a class="editorial-link ghost" href="contact-sheet.html">136 张印相表 ↗</a>`}
        </div>
      </nav>`;

    stageEl.classList.remove('chapter-stage');
    void stageEl.offsetWidth;
    stageEl.innerHTML = auraHtml + coverHtml + sectionsHtml + pagerHtml;
    stageEl.classList.add('chapter-stage');

    bindDynamicInteractions(ch);
  }

  function bindDynamicInteractions(ch) {
    // Re-bind open-map & chapter flip buttons
    $$('[data-open-map]', stageEl).forEach((b) => b.addEventListener('click', openMap));
    $$('[data-flip-ch]', stageEl).forEach((b) => {
      b.addEventListener('click', () => loadChapter(b.dataset.flipCh, true));
    });

    // Re-bind Lightbox images & thumbnail rail
    zoomableImgs = $$('[data-zoom]', stageEl);
    buildLightboxThumbs();
    zoomableImgs.forEach((img, idx) => {
      img.tabIndex = 0;
      img.setAttribute('role', 'button');
      img.addEventListener('click', () => openLightbox(idx));
      img.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(idx); }
      });
    });

    // Aspect-aware photo pair balancing so mixed landscape + portrait pairs align optically
    $$('[data-photo-pair]', stageEl).forEach((pair) => {
      const imgs = $$('img', pair);
      if (imgs.length !== 2) return;
      const updateTracks = () => {
        const r0 = imgs[0].naturalWidth && imgs[0].naturalHeight ? imgs[0].naturalWidth / imgs[0].naturalHeight : 0;
        const r1 = imgs[1].naturalWidth && imgs[1].naturalHeight ? imgs[1].naturalWidth / imgs[1].naturalHeight : 0;
        if (!r0 || !r1) return;
        const p0 = r0 < 0.92;
        const p1 = r1 < 0.92;
        pair.classList.remove('pair-lp', 'pair-pl', 'pair-pp');
        if (!p0 && p1) pair.classList.add('pair-lp');
        else if (p0 && !p1) pair.classList.add('pair-pl');
        else if (p0 && p1) pair.classList.add('pair-pp');
      };
      imgs.forEach((im) => {
        if (im.complete && im.naturalWidth) updateTracks();
        else im.addEventListener('load', updateTracks, { once: true });
      });
    });

    // 35mm Filmstrip: Negative Develop toggle OR Reversal Slide Light-Table Backlight toggle + Drag-to-Pull
    $$('[data-film-roll]', stageEl).forEach((roll) => {
      const btn = $('[data-film-develop]', roll);
      const isSlide = roll.dataset.rollKind === 'slide';
      btn?.addEventListener('click', () => {
        const active = roll.classList.toggle(isSlide ? 'is-lightbox-lit' : 'is-developed');
        btn.setAttribute('aria-pressed', String(active));
        if (isSlide) {
          btn.textContent = active ? '关闭背光 ☾' : '观片台背光 ☀';
        } else {
          btn.textContent = active ? '恢复负片 🎞' : '显影全卷 ☀';
        }
        audio?.playFoldClick();
      });

      const strip = $('[data-film-drag]', roll);
      if (strip) {
        let down = false;
        let moved = false;
        let startX = 0;
        let startScroll = 0;
        strip.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          down = true;
          moved = false;
          startX = e.clientX;
          startScroll = strip.scrollLeft;
          strip.classList.add('is-grabbing');
        });
        strip.addEventListener('pointermove', (e) => {
          if (!down) return;
          const dx = e.clientX - startX;
          if (Math.abs(dx) > 6) moved = true;
          if (moved) strip.scrollLeft = startScroll - dx;
        });
        const stop = () => {
          down = false;
          strip.classList.remove('is-grabbing');
        };
        strip.addEventListener('pointerup', stop);
        strip.addEventListener('pointercancel', stop);
        strip.addEventListener('pointerleave', stop);
        strip.addEventListener('click', (e) => {
          if (moved) {
            e.preventDefault();
            e.stopPropagation();
            moved = false;
          }
        }, true);
      }
    });

    // Interactive Die-Cut Paper Stickers
    $$('[data-craft-sticker]', stageEl).forEach((stBtn) => {
      stBtn.addEventListener('click', () => {
        stBtn.classList.remove('is-popped');
        void stBtn.offsetWidth;
        stBtn.classList.add('is-popped');
        const snd = stBtn.dataset.sound;
        if (snd === 'alarm') audio?.playAlarmChime();
        else if (snd === 'beep') audio?.playFocusBeep();
        else if (snd === 'stamp') audio?.playStampThud();
        else audio?.playFoldClick();
        setTimeout(() => stBtn.classList.remove('is-popped'), 700);
      });
    });

    // 1. Boarding passes
    $$('[data-boarding-card]', stageEl).forEach((card) => {
      const nextCh = card.dataset.nextCh;
      const hint = card.parentElement.querySelector('[data-pass-hint]');
      const tear = () => {
        if (card.classList.contains('is-torn')) {
          if (nextCh) loadChapter(nextCh, true);
          return;
        }
        card.classList.add('is-torn');
        audio?.playPaperRip();
        markDiscovered(card.dataset.boardingCard);
        const nextObj = CHAPTERS.find((c) => c.id === nextCh);
        if (hint) hint.textContent = nextCh ? `已检票撕票 · 再点一次前往 ${nextObj ? nextObj.shortTitle : '下一章'} ↓` : '已检票撕票 · 保持松弛候机中';
        const cta = card.querySelector('.pass-tear-cta');
        if (cta && nextCh) cta.textContent = `已检票 · 前往 ${nextObj ? nextObj.tabNum : '下一章'} →`;
        setTimeout(() => audio?.playStampThud(), 220);
      };
      $$('[data-tear-trigger]', card).forEach((el) => el.addEventListener('click', tear));
    });

    // 2. Vellum guard sheets
    $$('[data-vellum-stage]', stageEl).forEach((vs) => {
      const id = vs.dataset.vellumStage;
      const btn = $(`[data-vellum-btn="${id}"]`, stageEl);
      const toggle = () => {
        const lifted = vs.classList.toggle('is-lifted');
        audio?.playVellumFlip();
        markDiscovered(`vellum-${id}`);
        if (btn) btn.textContent = lifted ? '合上硫酸纸 ↩' : '掀开硫酸纸 ↗';
      };
      $('[data-vellum-toggle]', vs)?.addEventListener('click', toggle);
      btn?.addEventListener('click', toggle);
    });

    // 3. Stamps (in current chapter & Day X Atlas) with physical stamp-down & ink-bloom pulse
    $$('[data-stamp-id]', stageEl).forEach((btn) => {
      if (btn.classList.contains('is-locked')) return;
      btn.addEventListener('click', () => {
        const id = btn.dataset.stampId;
        collected[id] = !collected[id];
        if (collected[id]) {
          btn.classList.remove('is-just-stamped');
          void btn.offsetWidth;
          btn.classList.add('is-just-stamped');
          setTimeout(() => btn.classList.remove('is-just-stamped'), 760);
          audio?.playStampThud();
          markDiscovered(`stamp-${id}`);
        }
        syncAllStampUI();
      });
    });
    syncAllStampUI();

    // 4. Liquid Glass Optical Apertures (Day 1 Roppongi & Day 5 Hakodate Mountain)
    $$('[data-ap-stage]', stageEl).forEach((stage) => {
      const wrap = stage.closest('.twilight-aperture-wrap');
      const slider = wrap?.querySelector('[data-ap-slider]');
      const clock = wrap?.querySelector('[data-ap-clock]');
      const moodTag = wrap?.querySelector('[data-ap-mood]');
      const badgeL = wrap?.querySelector('[data-ap-badge-l]');
      const badgeR = wrap?.querySelector('[data-ap-badge-r]');
      const snapBtns = wrap ? $$('[data-ap-snap]', wrap) : [];
      let currentMix = Number(slider?.value ?? 32) / 100;
      let animId = null;

      const setMix = (ratio, user = false) => {
        const t = clamp(ratio, 0, 1);
        currentMix = t;
        stage.style.setProperty('--mix', t.toFixed(4));
        if (slider) slider.value = String(Math.round(t * 100));
        if (badgeL) badgeL.classList.toggle('is-faded', t < 0.22);
        if (badgeR) badgeR.classList.toggle('is-faded', t > 0.78);
        snapBtns.forEach((b) => {
          const target = Number(b.dataset.apSnap);
          b.classList.toggle('is-active', target === 0 ? t < 0.45 : t >= 0.45);
        });
        if (clock) {
          const mins = Math.round(1005 + t * 80);
          clock.textContent = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
        }
        if (moodTag) {
          moodTag.textContent = t < 0.35 ? '夕阳微霞 · GOLDEN HOUR' : t < 0.72 ? '日落交界 · TWILIGHT' : '蓝调入夜 · BLUE HOUR';
        }
        if (user) {
          markDiscovered(`aperture-${ch.id}`);
          applyMood(t > 0.45 ? 'twilight' : 'dusk');
        }
      };

      const animateMixTo = (target) => {
        if (animId) cancelAnimationFrame(animId);
        const start = currentMix;
        const t0 = performance.now();
        const dur = 420;
        const step = (now) => {
          const p = clamp((now - t0) / dur, 0, 1);
          const eased = 1 - Math.pow(1 - p, 3);
          setMix(start + (target - start) * eased, true);
          if (p < 1) animId = requestAnimationFrame(step);
          else animId = null;
        };
        animId = requestAnimationFrame(step);
      };

      snapBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          audio?.playFoldClick();
          animateMixTo(Number(btn.dataset.apSnap));
        });
      });

      slider?.addEventListener('input', () => {
        if (animId) { cancelAnimationFrame(animId); animId = null; }
        setMix(Number(slider.value) / 100, true);
      });

      let drag = false;
      const move = (cx) => {
        const r = stage.getBoundingClientRect();
        setMix(clamp((cx - r.left) / r.width, 0, 1), true);
      };
      stage.addEventListener('pointerdown', (e) => {
        if (animId) { cancelAnimationFrame(animId); animId = null; }
        drag = true;
        stage.classList.add('is-dragging');
        stage.setPointerCapture?.(e.pointerId);
        move(e.clientX);
      });
      stage.addEventListener('pointermove', (e) => { if (drag) move(e.clientX); });
      const endDrag = () => { drag = false; stage.classList.remove('is-dragging'); };
      stage.addEventListener('pointerup', endDrag);
      stage.addEventListener('pointercancel', endDrag);
      setMix(currentMix, false);
    });

    // 5. Mt. Fuji Optical Blur-to-Focus Viewfinder, Pentax 67 Specimen, McDonald's Dressing, Bedside Alarm
    const fujiBtn = $('#fujiFocusBtn', stageEl);
    const fujiVf = $('#fujiViewfinder', stageEl);
    const fujiBadge = $('#fujiAfBadge', stageEl);
    if (fujiBtn && fujiVf) {
      let afTimer = null;
      fujiBtn.addEventListener('click', () => {
        clearTimeout(afTimer);
        const alreadyLocked = fujiVf.classList.contains('is-focused');
        if (alreadyLocked) {
          fujiVf.classList.remove('is-focused', 'is-focusing');
          if (fujiBadge) fujiBadge.textContent = 'AF-S · OUT OF FOCUS';
          fujiBtn.textContent = '半按快门对焦富士山 ◎';
          audio?.playFoldClick();
          return;
        }
        fujiVf.classList.remove('is-focusing');
        void fujiVf.offsetWidth;
        fujiVf.classList.add('is-focusing');
        if (fujiBadge) fujiBadge.textContent = 'AF-S · HUNTING...';
        fujiBtn.textContent = '正在拉动 200mm 对焦环…';
        afTimer = setTimeout(() => {
          fujiVf.classList.remove('is-focusing');
          fujiVf.classList.add('is-focused');
          if (fujiBadge) fujiBadge.textContent = 'AF-S LOCKED · ∞ 80KM';
          fujiBtn.textContent = '✓ 已合焦 · 点击重新失焦';
          audio?.playFocusBeep();
          markDiscovered('fuji-af');
        }, 420);
      });
    }

    const dressingBtn = $('#dressingBtn', stageEl);
    const dinerReceipt = $('#dinerReceipt', stageEl);
    if (dressingBtn && dinerReceipt) {
      let n = 0;
      dressingBtn.addEventListener('click', () => {
        n += 1;
        const s = document.createElement('span');
        s.className = 'oil-spot';
        const sz = 28 + Math.random() * 44;
        s.style.width = `${sz}px`;
        s.style.height = `${sz * 0.9}px`;
        s.style.left = `${12 + Math.random() * 72}%`;
        s.style.top = `${16 + Math.random() * 64}%`;
        dinerReceipt.appendChild(s);
        audio?.playStampThud();
        markDiscovered('dressing');
        dressingBtn.textContent = n === 1 ? '糟糕，溅了一身色拉油…（再挤）' : `色拉油事故 × ${n} · 感谢吸油纸`;
      });
    }

    const alarmBtn = $('#alarmToggleBtn', stageEl);
    const alarmReadout = $('#alarmReadout', stageEl);
    if (alarmBtn && alarmReadout) {
      let armed = false;
      alarmBtn.addEventListener('click', () => {
        armed = !armed;
        alarmBtn.setAttribute('aria-pressed', String(armed));
        if (armed) {
          audio?.playAlarmChime();
          markDiscovered('alarm');
          alarmReadout.innerHTML = '07:00 <small>闹钟已定 · 实际上明早 06:30 第一个响</small>';
          alarmBtn.textContent = '✓ 已定好 07:00 闹钟';
        } else {
          alarmReadout.innerHTML = '22:40 <small>泡完澡轻飘飘 · 还没定明早闹钟</small>';
          alarmBtn.textContent = '定一下 07:00 闹钟先';
        }
      });
    }

    // 6. Day 2 Asakusa Omikuji Cylinder
    const omikujiBtn = $('#omikujiBtn', stageEl);
    if (omikujiBtn) {
      const fortunes = [
        ['末吉', '同伴同款运势：末吉', '平平淡淡才是真，今天会看到银座飘雪与秋叶原霓虹。'],
        ['凶', '恭喜解锁完整流程：凶！', '按规矩把签系在浅草寺架子上，消除业障，今天一定能买到便宜二手盘！'],
        ['小吉', '小吉 · 顺遂平安', '今日宜在新宿御苑找凉亭、不宜在银座十点前逛 Loft。'],
        ['大吉', '大吉 · 欧皇附体', '浅草寺超级稀有的大吉——但明天去新千岁雪未来盲盒依然玄学。']
      ];
      let fIdx = 0;
      omikujiBtn.addEventListener('click', () => {
        fIdx = (fIdx + 1) % fortunes.length;
        const [rank, title, desc] = fortunes[fIdx];
        const card = $('#omikujiCard', stageEl);
        const slip = $('#omikujiSlip', stageEl);
        card?.classList.remove('is-shaking');
        slip?.classList.remove('is-shaking');
        void card?.offsetWidth;
        card?.classList.add('is-shaking');
        slip?.classList.add('is-shaking');
        audio?.playOmikujiShake();
        setTimeout(() => audio?.playStampThud(), 240);
        markDiscovered('omikuji');
        $('#omikujiRank', stageEl).textContent = rank;
        $('#omikujiTitle', stageEl).textContent = title;
        $('#omikujiDesc', stageEl).textContent = desc;
      });
    }

    // 7. Day 2 Akihabara Nixie Divergence Meter
    const nixieBtn = $('#nixieSwitchBtn', stageEl);
    if (nixieBtn) {
      let isAlpha = false;
      nixieBtn.addEventListener('click', () => {
        isAlpha = !isAlpha;
        const target = isAlpha ? '1.048596' : '1.130426';
        const tubes = $$('.nixie-digit', stageEl);
        audio?.playPentaxShutter();
        markDiscovered('nixie');
        let ticks = 0;
        const timer = setInterval(() => {
          ticks += 1;
          tubes.forEach((el, i) => {
            if (target[i] === '.') { el.textContent = '.'; return; }
            el.textContent = ticks < 8 ? String(Math.floor(Math.random() * 10)) : target[i];
          });
          if (ticks >= 8) {
            clearInterval(timer);
            const lbl = $('#nixieLineLabel', stageEl);
            if (lbl) lbl.textContent = isAlpha ? 'α WORLDLINE · STEINS;GATE' : 'β WORLDLINE · 秋叶原之夜';
          }
        }, 48);
      });
    }

    // 8. Day 4 Goryokaku Star Blueprint Overlay
    const starBtn = $('#starToggleBtn', stageEl);
    starBtn?.addEventListener('click', () => {
      const on = $('#starOverlayWrap', stageEl)?.classList.toggle('show-star');
      audio?.playFoldClick();
      markDiscovered('star-fort');
      starBtn.textContent = on ? '隐藏五棱星测绘线 ★' : '叠加五棱星几何测绘线 ★';
    });

    // 9. Day 5 Hokkaido Shima Enaga (Snow Fairy)
    const enagaCard = $('#enagaCard', stageEl);
    const enagaBtn = $('#enagaBtn', stageEl);
    const enagaTap = $('#enagaTap', stageEl);
    const enagaMsg = $('#enagaMsg', stageEl);
    if (enagaCard && (enagaBtn || enagaTap)) {
      const lines = [
        '啾啾！（从大沼国定公园的枯枝上抖落一小撮粉雪）',
        '圆滚滚地歪了歪头，似乎在围观刚滑完冰回来的人类。',
        '蓬松度 +100%！零下五度的北海道果然还是团子最抗冻。',
        '扑棱一下翅膀，提醒你傍晚别忘了去函馆山抢百万美元夜景机位！'
      ];
      let eIdx = 0;
      const pokeEnaga = () => {
        enagaCard.classList.remove('is-hopping');
        void enagaCard.offsetWidth;
        enagaCard.classList.add('is-hopping');
        audio?.playBirdChirp();
        markDiscovered('shima-enaga');
        if (enagaMsg) enagaMsg.textContent = lines[eIdx % lines.length];
        eIdx += 1;
      };
      enagaBtn?.addEventListener('click', pokeEnaga);
      enagaTap?.addEventListener('click', pokeEnaga);
      enagaTap?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pokeEnaga(); }
      });
    }

    // 10. Day 6 Snow Miku Blind-Box Machine
    const mikuBtn = $('#mikuGachaBtn', stageEl);
    if (mikuBtn) {
      const mikuSection = ch.sections.find((s) => s.widget?.type === 'mikuGacha');
      const imgs = mikuSection?.widget?.images || [];
      const outcomes = ['钥匙扣一枚（无雪未来）', 'CD 一张（无雪未来）', '北海道限定徽章（仍无雪未来）', '1:1 雪未来（只能看不能带走）'];
      mikuBtn.addEventListener('click', () => {
        if (!imgs.length || mikuBtn.disabled) return;
        mikuBtn.disabled = true;
        const box = $('#mikuGacha', stageEl);
        const imgEl = $('#mikuGachaImg', stageEl);
        const resEl = $('#mikuGachaResult', stageEl);
        box?.classList.add('is-rolling');
        audio?.playFoldClick();
        markDiscovered('miku-gacha');
        let step = 0;
        const t = setInterval(() => {
          imgEl.src = imgs[step % imgs.length];
          step += 1;
          if (step >= 9) {
            clearInterval(t);
            const pick = Math.floor(Math.random() * imgs.length);
            imgEl.src = imgs[pick];
            resEl.textContent = `本次结果：${outcomes[pick % outcomes.length]}。`;
            box?.classList.remove('is-rolling');
            mikuBtn.disabled = false;
            audio?.playStampThud();
          }
        }, 70);
      });
    }

    // Setup scroll sections & reveal observer for new chapter DOM
    activeSections = $$('[data-scene]', stageEl);
    activeSpineStops = $$('.route-stop', spineEl || document);
    if (revealObserver) revealObserver.disconnect();
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add('is-visible');
          revealObserver.unobserve(en.target);
        }
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -5% 0px' });
    $$('.reveal', stageEl).forEach((el) => revealObserver.observe(el));

    // Apply initial chapter mood & weather cleanly
    applyMood(ch.mood);
    atmos?.setAutoMode(ch.weather);
    handleScroll();
  }

  function loadChapter(chapterId, pushHash = false) {
    let idx = CHAPTERS.findIndex((c) => c.id === chapterId);
    if (idx < 0) idx = 0;
    renderChapter(idx);
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (pushHash) {
      try { history.replaceState(null, '', `#${CHAPTERS[idx].id}`); } catch (_) {}
    }
    const ch = CHAPTERS[idx];
    document.title = `${ch.tabNum} · ${ch.shortTitle} — 2026.02 Japan Journi`;
    audio?.playFoldClick();
  }

  /* ------------------------------------------------------------------------
     Scroll Sync: Ribbon, Left Spine, Mood, Weather & Dawn Quote
     ------------------------------------------------------------------------ */
  const ribbonBar = $('.reading-ribbon i');
  const chapterPill = $('#chapterPill');
  let scrollQueued = false;

  function handleScroll() {
    scrollQueued = false;
    const maxS = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    const ratio = clamp(scrollY / maxS, 0, 1);
    if (ribbonBar) ribbonBar.style.transform = `scaleX(${ratio})`;
    const spProg = $('#spineProgress');
    if (spProg) spProg.style.height = `${(ratio * 100).toFixed(1)}%`;

    if (!activeSections.length) return;
    const probeY = scrollY + innerHeight * 0.42;
    let curSec = activeSections[0];
    for (const sec of activeSections) {
      const top = sec.getBoundingClientRect().top + scrollY;
      if (probeY >= top) curSec = sec;
    }

    const activeId = curSec.dataset.scene;
    const activeMood = curSec.dataset.mood || 'day';
    const activeWeather = curSec.dataset.weather || 'sunlight';

    if (!atmos?.manualOverride) {
      applyMood(activeMood);
      atmos?.setAutoMode(activeWeather);
    }

    let stopIdx = 0;
    activeSpineStops.forEach((s, i) => { if (s.dataset.stop === activeId) stopIdx = i; });
    activeSpineStops.forEach((s, i) => {
      s.classList.toggle('is-active', i === stopIdx);
      s.classList.toggle('is-passed', i < stopIdx);
    });

    const curCh = CHAPTERS.find((c) => c.id === window.__v2Book.chapterId);
    const stopEl = activeSpineStops[stopIdx];
    if (chapterPill && curCh) {
      const stopTitle = stopEl?.querySelector('span')?.childNodes[0]?.textContent?.trim() || curCh.shortTitle;
      chapterPill.innerHTML = `<b>${curCh.tabNum} · ${curCh.shortTitle}</b><span>${stopTitle}</span>`;
    }

    const dawn = $('#dawnQuoteStage');
    if (dawn && !document.body.classList.contains('quiet-mode')) {
      const r = dawn.getBoundingClientRect();
      dawn.style.setProperty('--dawn-p', clamp((innerHeight - r.top) / (innerHeight + r.height), 0, 1).toFixed(3));
    }
  }

  window.addEventListener('scroll', () => {
    if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(handleScroll); }
  }, { passive: true });
  window.addEventListener('resize', () => requestAnimationFrame(handleScroll), { passive: true });
  window.addEventListener('hashchange', () => {
    const hashId = location.hash.replace('#', '');
    if (hashId && hashId !== window.__v2Book.chapterId && CHAPTERS.some((c) => c.id === hashId)) {
      loadChapter(hashId, false);
    }
  });

  /* ------------------------------------------------------------------------
     Boot Full Book
     ------------------------------------------------------------------------ */
  buildTopRibbon();
  buildAccordionBookIndex();
  const discEl = $('#discoveryCount');
  if (discEl) discEl.textContent = `${discovered.size}/11`;
  syncAllStampUI();

  const initialHash = location.hash.replace('#', '');
  const startId = CHAPTERS.some((c) => c.id === initialHash) ? initialHash : 'prologue';
  loadChapter(startId, false);
  window.__v2Book.ready = true;
})();
