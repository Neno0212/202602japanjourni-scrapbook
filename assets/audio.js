(() => {
  'use strict';
  const actions = document.querySelector('.top-actions');
  if (!actions) return;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'motion-toggle bgm-toggle';
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-label', '播放或暂停背景音乐');
  button.innerHTML = '<span class="bgm-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="bgm-text">BGM OFF</span>';
  actions.insertBefore(button, $('#motionToggle') || actions.firstChild);

  function $(selector) { return document.querySelector(selector); }
  const audio = new Audio();
  audio.preload = 'none';
  audio.loop = true;
  audio.volume = .55;
  audio.src = 'assets/departure-ambient.mp3';
  window.__bgm = { playing: false, error: null, src: audio.src };

  let context = null;
  let analyser = null;
  let frequencyData = null;
  const bars = [...button.querySelectorAll('.bgm-bars i')];

  async function prepareAnalyser() {
    if (analyser) {
      if (context.state === 'suspended') await context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    context = new AudioContext();
    const source = context.createMediaElementSource(audio);
    analyser = context.createAnalyser();
    analyser.fftSize = 64;
    analyser.smoothingTimeConstant = .78;
    frequencyData = new Uint8Array(analyser.frequencyBinCount);
    source.connect(analyser);
    analyser.connect(context.destination);
    if (context.state === 'suspended') await context.resume();
  }

  function updateButton() {
    const playing = !audio.paused && !audio.ended;
    window.__bgm.playing = playing;
    button.classList.toggle('playing', playing);
    button.setAttribute('aria-pressed', String(playing));
    button.querySelector('.bgm-text').textContent = playing ? 'BGM ON' : 'BGM OFF';
  }

  button.addEventListener('click', async () => {
    if (!audio.paused) {
      audio.pause();
      updateButton();
      return;
    }
    try {
      button.querySelector('.bgm-text').textContent = 'LOADING…';
      await prepareAnalyser();
      await audio.play();
      updateButton();
    } catch (error) {
      window.__bgm.error = error.message;
      button.querySelector('.bgm-text').textContent = 'BGM N/A';
      button.classList.remove('playing');
    }
  });
  audio.addEventListener('pause', updateButton);
  audio.addEventListener('play', updateButton);
  audio.addEventListener('error', () => {
    window.__bgm.error = audio.error?.message || 'Audio failed to load';
    button.querySelector('.bgm-text').textContent = 'BGM N/A';
  });

  function animateBars() {
    if (analyser && !audio.paused) {
      analyser.getByteFrequencyData(frequencyData);
      bars.forEach((bar, index) => {
        const sample = frequencyData[2 + index * 3] / 255;
        bar.style.height = `${Math.max(2, Math.round(sample * 13))}px`;
      });
    } else {
      bars.forEach(bar => { bar.style.height = '2px'; });
    }
    requestAnimationFrame(animateBars);
  }
  requestAnimationFrame(animateBars);
})();
