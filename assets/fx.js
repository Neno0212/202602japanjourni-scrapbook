(() => {
  'use strict';
  const finePointer = matchMedia('(pointer: fine)');
  const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const motionAllowed = () => !document.body.classList.contains('no-motion') && !reduceQuery.matches;
  window.__fx = { ready: false, transitions: 0, gachaRolls: 0 };

  // A short departure wipe makes chapter navigation feel like one connected trip.
  const overlay = document.createElement('div');
  overlay.className = 'travel-transition';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.innerHTML = '<div class="transition-route"><span>DEPARTURE</span><i></i><b>✈</b><i></i><span>ARRIVAL</span></div><p>正在托运行李，前往下一章…</p>';
  document.body.appendChild(overlay);
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.target === '_blank' || link.hasAttribute('download') || !motionAllowed()) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || url.href === location.href) return;
    if (!/\.html$/i.test(url.pathname) && !url.pathname.endsWith('/')) return;
    event.preventDefault();
    window.__fx.transitions += 1;
    overlay.classList.add('active');
    window.setTimeout(() => { location.href = url.href; }, 620);
  });
  window.addEventListener('pageshow', () => overlay.classList.remove('active'));

  // A camera-like companion cursor; the native cursor remains visible for usability.
  if (finePointer.matches) {
    const cursor = document.createElement('div');
    cursor.className = 'agent-cursor';
    cursor.innerHTML = '<i></i><span></span>';
    document.body.appendChild(cursor);
    const label = cursor.querySelector('span');
    let targetX = -100, targetY = -100, currentX = -100, currentY = -100;
    document.addEventListener('pointermove', event => {
      if (!motionAllowed()) { cursor.classList.remove('visible'); return; }
      targetX = event.clientX;
      targetY = event.clientY;
      cursor.classList.add('visible');
      const interactive = event.target.closest?.('a, button, img');
      const text = event.target.closest?.('img') ? 'ZOOM' : event.target.closest?.('a') ? 'OPEN' : event.target.closest?.('button') ? 'CLICK' : '';
      label.textContent = text;
      cursor.classList.toggle('active', Boolean(text));
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => cursor.classList.remove('visible'));
    function moveCursor() {
      currentX += (targetX - currentX) * .2;
      currentY += (targetY - currentY) * .2;
      cursor.style.transform = `translate3d(${currentX}px,${currentY}px,0)`;
      requestAnimationFrame(moveCursor);
    }
    requestAnimationFrame(moveCursor);
  }

  // Small tactile tilt on the two large navigation surfaces.
  if (finePointer.matches) {
    document.querySelectorAll('.passport-card, .next-ticket').forEach(card => {
      card.addEventListener('pointermove', event => {
        if (!motionAllowed()) return;
        const rect = card.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - .5;
        const y = (event.clientY - rect.top) / rect.height - .5;
        card.style.transform = `perspective(1100px) rotateX(${(-y * 2.2).toFixed(2)}deg) rotateY(${(x * 2.2).toFixed(2)}deg) translateY(-3px)`;
      });
      card.addEventListener('pointerleave', () => { card.style.transform = ''; });
    });
  }

  // Day 06: a fully local, honest-about-being-fake gacha machine.
  const mikuScene = document.querySelector('.theme-snow-miku .layout-miku');
  if (mikuScene) {
    const copy = mikuScene.querySelector('.scene-copy');
    const images = [...mikuScene.querySelectorAll('.journal-photo img')];
    if (copy && images.length) {
      const machine = document.createElement('div');
      machine.className = 'gacha-machine';
      machine.innerHTML = `<div class="gacha-window"><img src="${images[0].src}" alt="盲盒机当前结果"><span class="gacha-flash"></span></div><p class="gacha-result" aria-live="polite">本次结果：没有开出雪未来，望周知。</p><button type="button" class="gacha-button">再抽一次 / BLIND BOX</button>`;
      copy.appendChild(machine);
      const button = machine.querySelector('button');
      const resultImage = machine.querySelector('img');
      const resultText = machine.querySelector('.gacha-result');
      const outcomes = ['钥匙扣一枚', 'CD 一张', '北海道限定', '盲盒又来了', '1:1 雪未来（只能看看）'];
      button.addEventListener('click', () => {
        if (button.disabled) return;
        button.disabled = true;
        machine.classList.add('rolling');
        window.__fx.gachaRolls += 1;
        let count = 0;
        const total = motionAllowed() ? 10 : 1;
        const timer = setInterval(() => {
          const image = images[count % images.length];
          resultImage.src = image.currentSrc || image.src;
          count += 1;
          if (count >= total) {
            clearInterval(timer);
            const finalIndex = Math.floor(Math.random() * images.length);
            const finalImage = images[finalIndex];
            resultImage.src = finalImage.currentSrc || finalImage.src;
            resultText.textContent = `本次结果：${outcomes[finalIndex % outcomes.length]}。`;
            machine.classList.remove('rolling');
            machine.classList.add('finished');
            button.disabled = false;
            setTimeout(() => machine.classList.remove('finished'), 700);
          }
        }, motionAllowed() ? 75 : 0);
      });
    }
  }

  // Hand-drawn SVG stickers with tiny editorial notes, never over the prose.
  const doodles = [
    ['.theme-hakodate-night .layout-paper', 'train.svg', '不是凶手，是游客！'],
    ['.theme-transfer .layout-blue', 'plane.svg', '延误，也要保持松弛'],
    ['.theme-goryokaku .layout-snow-night', 'bird.svg', '雪之妖精，rua 一下？'],
    ['.theme-hakodate-night .layout-snow-night', 'bird.svg', '百万美元的人人人人'],
    ['.theme-snow-miku .layout-miku', 'camera.svg', '没抽到，但拍到了！'],
    ['.theme-prologue .layout-mint', 'plane.svg', '下一站：东京！']
  ];
  window.__doodles = 0;
  doodles.forEach(([selector, file, note]) => {
    const scene = document.querySelector(selector);
    if (!scene) return;
    const doodle = document.createElement('div');
    doodle.className = 'scene-doodle';
    doodle.setAttribute('aria-hidden', 'true');
    doodle.innerHTML = `<img src="assets/stickers/${file}" alt="" loading="lazy"><span class="doodle-note">${note}</span>`;
    scene.appendChild(doodle);
    window.__doodles += 1;
  });

  // Passport negative film: drag, auto-advance and develop the whole roll.
  const film = document.querySelector('.film-roll');
  const filmViewport = document.querySelector('#filmViewport');
  const filmButton = document.querySelector('#filmDevelop');
  if (film && filmViewport && filmButton) {
    const filmStatus = document.querySelector('#filmStatus');
    window.__film = { developed: false, dragging: false, auto: true, scrollLeft: 0 };
    filmViewport.setAttribute('role', 'region');
    filmViewport.setAttribute('aria-label', '可拖动的旅行胶卷');
    let auto = true;
    let hovering = false;
    let dragging = false;
    let startX = 0;
    let startScroll = 0;
    let moved = 0;
    let captureId = null;
    let suppressClick = false;
    let suppressTimer = null;
    let resumeTimer = null;

    function setDeveloped(value) {
      window.__film.developed = value;
      film.classList.toggle('developed', value);
      filmButton.setAttribute('aria-pressed', String(value));
      filmButton.textContent = value ? '恢复负片' : '开始显影';
      filmStatus.textContent = value ? 'DEVELOPED / 18 FRAMES' : 'UNDEVELOPED / 18 FRAMES';
    }
    filmButton.addEventListener('click', () => setDeveloped(!window.__film.developed));

    function normalizeLoop() {
      const half = filmViewport.scrollWidth / 2;
      if (half <= 0) return;
      if (filmViewport.scrollLeft >= half) filmViewport.scrollLeft -= half;
      else if (filmViewport.scrollLeft < 0) filmViewport.scrollLeft += half;
      window.__film.scrollLeft = Math.round(filmViewport.scrollLeft);
    }
    function resumeLater() {
      clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => { auto = true; window.__film.auto = true; }, 1800);
    }
    function filmLoop() {
      if (auto && !hovering && !dragging && motionAllowed()) {
        filmViewport.scrollLeft += .28;
        normalizeLoop();
      }
      requestAnimationFrame(filmLoop);
    }
    filmViewport.addEventListener('pointerenter', () => { hovering = true; });
    filmViewport.addEventListener('pointerleave', () => { hovering = false; });
    filmViewport.addEventListener('focusin', () => { hovering = true; });
    filmViewport.addEventListener('focusout', () => { hovering = false; });
    filmViewport.addEventListener('dragstart', event => event.preventDefault());
    filmViewport.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      dragging = true;
      moved = 0;
      startX = event.clientX;
      startScroll = filmViewport.scrollLeft;
      auto = false;
      window.__film.dragging = true;
      window.__film.auto = false;
      filmViewport.classList.add('dragging');
    });
    filmViewport.addEventListener('pointermove', event => {
      if (!dragging) return;
      const distance = event.clientX - startX;
      moved = Math.max(moved, Math.abs(distance));
      if (moved > 7 && captureId === null) {
        captureId = event.pointerId;
        filmViewport.setPointerCapture?.(captureId);
      }
      filmViewport.scrollLeft = startScroll - distance;
      normalizeLoop();
    });
    function endDrag(event) {
      if (captureId !== null && filmViewport.hasPointerCapture?.(captureId)) {
        filmViewport.releasePointerCapture(captureId);
      }
      captureId = null;
      if (!dragging) return;
      dragging = false;
      window.__film.dragging = false;
      filmViewport.classList.remove('dragging');
      if (moved > 7) {
        suppressClick = true;
        clearTimeout(suppressTimer);
        suppressTimer = setTimeout(() => { suppressClick = false; }, 250);
      }
      resumeLater();
    }
    filmViewport.addEventListener('pointerup', endDrag);
    filmViewport.addEventListener('pointercancel', endDrag);
    filmViewport.addEventListener('click', event => {
      if (suppressClick) {
        event.preventDefault();
        event.stopPropagation();
        suppressClick = false;
      }
    }, true);
    filmViewport.addEventListener('scroll', () => { window.__film.scrollLeft = Math.round(filmViewport.scrollLeft); }, { passive: true });
    window.addEventListener('resize', normalizeLoop, { passive: true });
    setDeveloped(false);
    requestAnimationFrame(filmLoop);
  }

  window.__fx.ready = true;
})();
