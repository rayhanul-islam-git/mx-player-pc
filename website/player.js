(() => {
  const stage = document.getElementById('mx-stage');
  const video = document.getElementById('mx-video');
  const emptyOverlay = document.getElementById('mx-empty');
  const filenameLabel = document.getElementById('demo-filename');
  const subtitleBox = document.getElementById('mx-subtitle');

  const osd = document.getElementById('mx-osd');
  const osdTitle = document.getElementById('mx-osd-title');
  const osdBarWrap = document.getElementById('mx-osd-bar-wrap');
  const osdBar = document.getElementById('mx-osd-bar');
  const osdSub = document.getElementById('mx-osd-sub');

  const hudTop = document.getElementById('hud-top');
  const hudBottom = document.getElementById('hud-bottom');
  const btnUnlock = document.getElementById('btn-unlock');

  const btnPlay = document.getElementById('btn-play');
  const iconPlay = document.getElementById('icon-play');
  const iconPause = document.getElementById('icon-pause');
  const btnBack10 = document.getElementById('btn-back10');
  const btnFwd10 = document.getElementById('btn-fwd10');
  const btnMute = document.getElementById('btn-mute');
  const btnFs = document.getElementById('btn-fs');
  const btnSpeed = document.getElementById('btn-speed');
  const btnAspect = document.getElementById('btn-aspect');
  const btnLock = document.getElementById('btn-lock');
  const btnDecoder = document.getElementById('btn-decoder');

  const seekSlider = document.getElementById('seek-slider');
  const volSlider = document.getElementById('vol-slider');
  const volLabel = document.getElementById('vol-label');
  const timeCurrent = document.getElementById('time-current');
  const timeTotal = document.getElementById('time-total');

  const videoInputs = [document.getElementById('video-input'), document.getElementById('video-input-2')];
  const subInputs = [document.getElementById('sub-input'), document.getElementById('sub-input-2')];

  // State
  let audioCtx = null;
  let gainNode = null;
  let volumePct = 100;
  let brightnessPct = 100;
  let muted = false;
  let locked = false;
  let speedIdx = 3;
  const speeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
  let aspectIdx = 0;
  const aspects = ['contain', 'cover', 'fill'];
  const aspectNames = ['Fit', 'Crop', 'Stretch'];
  const YT_VIDEO_ID = 'LXb3EKWsInQ';
  const YT_EMBED_URL = `https://www.youtube-nocookie.com/embed/${YT_VIDEO_ID}?autoplay=1&rel=0&modestbranding=1&start=0&playsinline=1`;

  let decoderIdx = 0;
  const decoders = ['HW', 'HW+', 'SW'];
  let cues = [];
  let osdTimer = null;
  let hudTimer = null;

  const demoPoster = document.getElementById('demo-poster');
  const demoYtSlot = document.getElementById('demo-yt-slot');
  const demoCenterPlay = document.getElementById('demo-center-play');

  const heroScreen = document.getElementById('hero-3d-screen');
  const heroPoster = document.getElementById('hero-poster');
  const heroYtSlot = document.getElementById('hero-yt-slot');
  const heroTopbar = document.getElementById('hero-topbar');
  const heroCenter = document.getElementById('hero-center');
  const heroFooter = document.getElementById('hero-footer');

  filenameLabel.textContent = '· COSTA RICA IN 4K 60fps HDR (YouTube 4K)';

  function makeYtIframe(title) {
    const iframe = document.createElement('iframe');
    iframe.src = YT_EMBED_URL;
    iframe.title = title;
    iframe.allow =
      'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    iframe.allowFullscreen = true;
    return iframe;
  }

  function stopHeroYt() {
    if (!heroYtSlot || heroYtSlot.hidden) return;
    heroYtSlot.innerHTML = '';
    heroYtSlot.hidden = true;
    heroScreen?.classList.remove('is-yt-active');
    if (heroPoster) heroPoster.hidden = false;
    if (heroTopbar) heroTopbar.hidden = false;
    if (heroCenter) heroCenter.hidden = false;
    if (heroFooter) heroFooter.hidden = false;
  }

  function stopDemoYt() {
    if (!demoYtSlot || demoYtSlot.hidden) return;
    demoYtSlot.innerHTML = '';
    demoYtSlot.hidden = true;
  }

  function startHeroYt() {
    if (!heroYtSlot || !heroScreen) return;
    stopDemoYt();
    if (!video.paused) video.pause();
    heroYtSlot.innerHTML = '';
    heroYtSlot.appendChild(makeYtIframe('Costa Rica in 4K 60fps HDR — Hero Preview'));
    heroYtSlot.hidden = false;
    heroScreen.classList.add('is-yt-active');
    if (heroPoster) heroPoster.hidden = true;
    if (heroTopbar) heroTopbar.hidden = true;
    if (heroCenter) heroCenter.hidden = true;
    if (heroFooter) heroFooter.hidden = true;
  }

  function startDemoYt() {
    if (!demoYtSlot) return;
    stopHeroYt();
    if (!video.paused) video.pause();
    video.hidden = true;
    if (demoPoster) demoPoster.hidden = true;
    emptyOverlay.style.display = 'none';
    hudBottom.classList.add('hud-hidden');
    demoYtSlot.innerHTML = '';
    demoYtSlot.appendChild(makeYtIframe('Costa Rica in 4K 60fps HDR — MX Demo'));
    demoYtSlot.hidden = false;
    filenameLabel.textContent = '· COSTA RICA IN 4K 60fps HDR (Playing 4K)';
  }

  if (heroScreen) {
    heroScreen.addEventListener('click', () => {
      if (heroYtSlot && heroYtSlot.hidden) startHeroYt();
    });
    heroScreen.addEventListener('keydown', (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && heroYtSlot && heroYtSlot.hidden) {
        e.preventDefault();
        startHeroYt();
      }
    });
  }

  demoCenterPlay?.addEventListener('click', (e) => {
    e.stopPropagation();
    startDemoYt();
  });

  function fmt(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const s = Math.floor(sec);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const p = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${p(m)}:${p(r)}` : `${p(m)}:${p(r)}`;
  }

  function showOsd(title, sub = '', pct = null, isBoost = false) {
    osdTitle.textContent = title;
    osdSub.textContent = sub;
    if (pct === null) {
      osdBarWrap.hidden = true;
    } else {
      osdBarWrap.hidden = false;
      osdBar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      osdBar.style.background = isBoost
        ? 'linear-gradient(90deg, #29b6f6, #f59e0b)'
        : 'linear-gradient(90deg, #1e88e5, #29b6f6)';
    }
    osd.hidden = false;
    clearTimeout(osdTimer);
    osdTimer = setTimeout(() => {
      osd.hidden = true;
    }, 1000);
  }

  function ensureAudioBoost() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return;
    }
    try {
      audioCtx = new AudioContext();
      const src = audioCtx.createMediaElementSource(video);
      gainNode = audioCtx.createGain();
      src.connect(gainNode);
      gainNode.connect(audioCtx.destination);
    } catch {
      // fallback to native volume
    }
  }

  function applyVolume(pct) {
    volumePct = Math.max(0, Math.min(200, Math.round(pct)));
    volSlider.value = String(muted ? 0 : volumePct);
    volLabel.textContent = muted ? '0%' : `${volumePct}%`;
    volLabel.style.color = volumePct > 100 && !muted ? '#f59e0b' : '#cbd5e1';
    video.muted = muted;
    video.volume = muted ? 0 : Math.min(1, volumePct / 100);
    if (gainNode && audioCtx) {
      const boost = muted ? 0 : volumePct > 100 ? volumePct / 100 : 1;
      gainNode.gain.setTargetAtTime(boost, audioCtx.currentTime, 0.02);
    }
  }

  function applyBrightness(pct) {
    brightnessPct = Math.max(25, Math.min(150, Math.round(pct)));
    video.style.filter = `brightness(${brightnessPct}%)`;
  }

  function loadVideoFile(file) {
    if (!file) return;
    stopHeroYt();
    stopDemoYt();
    if (demoPoster) demoPoster.hidden = true;
    video.hidden = false;
    hudBottom.classList.remove('hud-hidden');
    const url = URL.createObjectURL(file);
    video.src = url;
    filenameLabel.textContent = `· ${file.name} (MX Gestures Active)`;
    emptyOverlay.style.display = 'none';
    ensureAudioBoost();
    applyVolume(volumePct);
    video.play().catch(() => {});
  }

  function parseSubtitles(text) {
    const clean = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    const blocks = clean.split(/\n{2,}/);
    const out = [];
    const toSec = (ts) => {
      const parts = ts.trim().replace(',', '.').split(':').map(Number);
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      return parts[0] || 0;
    };
    for (const b of blocks) {
      const lines = b.split('\n').map((l) => l.trim()).filter(Boolean);
      const idx = lines.findIndex((l) => l.includes('-->'));
      if (idx === -1) continue;
      const [a, rest] = lines[idx].split('-->');
      const end = toSec(rest.trim().split(/\s+/)[0]);
      const start = toSec(a);
      const body = lines.slice(idx + 1).join('\n').replace(/<[^>]+>/g, '');
      if (body) out.push({ start, end, text: body });
    }
    return out;
  }

  videoInputs.forEach((input) => {
    input?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) loadVideoFile(file);
    });
  });

  subInputs.forEach((input) => {
    input?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      cues = parseSubtitles(text);
      showOsd('Subtitle Loaded', `${file.name} (${cues.length} cues)`);
    });
  });

  // Drag & Drop onto player stage
  stage.addEventListener('dragover', (e) => e.preventDefault());
  stage.addEventListener('drop', async (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    if (file.name.endsWith('.srt') || file.name.endsWith('.vtt')) {
      cues = parseSubtitles(await file.text());
      showOsd('Subtitle Loaded', file.name);
    } else {
      loadVideoFile(file);
    }
  });

  // Video events
  video.addEventListener('loadedmetadata', () => {
    timeTotal.textContent = fmt(video.duration);
    seekSlider.max = String(video.duration || 100);
  });

  video.addEventListener('timeupdate', () => {
    timeCurrent.textContent = fmt(video.currentTime);
    seekSlider.value = String(video.currentTime);
    if (cues.length > 0) {
      const active = cues.find((c) => video.currentTime >= c.start && video.currentTime <= c.end);
      if (active) {
        subtitleBox.textContent = active.text;
        subtitleBox.hidden = false;
      } else {
        subtitleBox.hidden = true;
      }
    }
  });

  video.addEventListener('play', () => {
    iconPlay.hidden = true;
    iconPause.hidden = false;
  });

  video.addEventListener('pause', () => {
    iconPlay.hidden = false;
    iconPause.hidden = true;
  });

  function togglePlay() {
    if (!video.src) {
      startDemoYt();
      return;
    }
    emptyOverlay.style.display = 'none';
    ensureAudioBoost();
    if (video.paused) {
      stopHeroYt();
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }

  btnPlay.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePlay();
  });

  btnBack10.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!video.src) return;
    video.currentTime = Math.max(0, video.currentTime - 10);
    showOsd(fmt(video.currentTime), '[-10s]');
  });

  btnFwd10.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!video.src) return;
    video.currentTime = Math.min(video.duration || 0, video.currentTime + 10);
    showOsd(fmt(video.currentTime), '[+10s]');
  });

  seekSlider.addEventListener('input', () => {
    if (!video.src) return;
    video.currentTime = Number(seekSlider.value);
  });

  volSlider.addEventListener('input', () => {
    ensureAudioBoost();
    muted = false;
    applyVolume(Number(volSlider.value));
  });

  btnMute.addEventListener('click', (e) => {
    e.stopPropagation();
    muted = !muted;
    applyVolume(volumePct);
    showOsd(muted ? 'Muted' : `Volume ${volumePct}%`);
  });

  btnSpeed.addEventListener('click', (e) => {
    e.stopPropagation();
    speedIdx = (speedIdx + 1) % speeds.length;
    const sp = speeds[speedIdx];
    video.playbackRate = sp;
    btnSpeed.textContent = `${sp}x`;
    showOsd(`Speed ${sp}x`);
  });

  btnAspect.addEventListener('click', (e) => {
    e.stopPropagation();
    aspectIdx = (aspectIdx + 1) % aspects.length;
    video.style.objectFit = aspects[aspectIdx];
    btnAspect.textContent = aspectNames[aspectIdx];
    showOsd(`Display: ${aspectNames[aspectIdx]}`);
  });

  btnDecoder.addEventListener('click', (e) => {
    e.stopPropagation();
    decoderIdx = (decoderIdx + 1) % decoders.length;
    btnDecoder.textContent = decoders[decoderIdx];
    showOsd(`Decoder: ${decoders[decoderIdx]}`);
  });

  btnLock.addEventListener('click', (e) => {
    e.stopPropagation();
    locked = true;
    hudTop.classList.add('hud-hidden');
    hudBottom.classList.add('hud-hidden');
    btnUnlock.hidden = false;
    showOsd('Screen Locked');
  });

  btnUnlock.addEventListener('click', (e) => {
    e.stopPropagation();
    locked = false;
    btnUnlock.hidden = true;
    hudTop.classList.remove('hud-hidden');
    hudBottom.classList.remove('hud-hidden');
    showOsd('Screen Unlocked');
  });

  btnFs.addEventListener('click', (e) => {
    e.stopPropagation();
    if (document.fullscreenElement) document.exitFullscreen();
    else stage.requestFullscreen?.();
  });

  // Signature MX Mouse & Touch Drag Gestures
  const g = { active: false, mode: 'none', x: 0, y: 0, startVal: 0, target: 0, moved: false };

  function startGesture(clientX, clientY, targetEl) {
    if (!video.src || locked || targetEl.closest('.hud-top, .hud-bottom, .player-empty')) return;
    g.active = true;
    g.mode = 'none';
    g.x = clientX;
    g.y = clientY;
    g.moved = false;
  }

  function moveGesture(clientX, clientY) {
    if (!g.active || locked) return;
    const dx = clientX - g.x;
    const dy = clientY - g.y;
    const rect = stage.getBoundingClientRect();

    if (g.mode === 'none') {
      if (Math.hypot(dx, dy) < 12) return;
      g.moved = true;
      if (Math.abs(dx) > Math.abs(dy) * 1.2) {
        g.mode = 'seek';
        g.startVal = video.currentTime;
      } else if ((g.x - rect.left) / rect.width < 0.5) {
        g.mode = 'brightness';
        g.startVal = brightnessPct;
      } else {
        g.mode = 'volume';
        g.startVal = volumePct;
        ensureAudioBoost();
      }
    }

    if (g.mode === 'brightness') {
      const next = g.startVal + (-dy / (rect.height * 0.6)) * 100;
      applyBrightness(next);
      showOsd(`Brightness ${brightnessPct}%`, '', ((brightnessPct - 25) / 125) * 100);
    } else if (g.mode === 'volume') {
      muted = false;
      const next = g.startVal + (-dy / (rect.height * 0.6)) * 150;
      applyVolume(next);
      showOsd(
        `Volume ${volumePct}%`,
        volumePct > 100 ? 'SW BOOST' : '',
        (volumePct / 200) * 100,
        volumePct > 100
      );
    } else if (g.mode === 'seek') {
      const delta = (dx / rect.width) * 90;
      g.target = Math.max(0, Math.min(video.duration || 0, g.startVal + delta));
      const sign = g.target - g.startVal >= 0 ? '+' : '-';
      showOsd(fmt(g.target), `[${sign}${fmt(Math.abs(g.target - g.startVal))}]`);
    }
  }

  function endGesture() {
    if (!g.active) return;
    if (g.mode === 'seek' && g.moved) {
      video.currentTime = g.target;
    } else if (!g.moved) {
      togglePlay();
    }
    g.active = false;
    g.mode = 'none';
  }

  stage.addEventListener('mousedown', (e) => startGesture(e.clientX, e.clientY, e.target));

  stage.addEventListener('mousemove', (e) => {
    if (!locked && video.src) {
      hudTop.classList.remove('hud-hidden');
      hudBottom.classList.remove('hud-hidden');
      clearTimeout(hudTimer);
      hudTimer = setTimeout(() => {
        if (!video.paused && !locked) {
          hudTop.classList.add('hud-hidden');
          hudBottom.classList.add('hud-hidden');
        }
      }, 2800);
    }
    moveGesture(e.clientX, e.clientY);
  });

  window.addEventListener('mouseup', endGesture);

  stage.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      startGesture(t.clientX, t.clientY, e.target);
    },
    { passive: true }
  );

  stage.addEventListener(
    'touchmove',
    (e) => {
      if (!g.active || e.touches.length !== 1) return;
      const t = e.touches[0];
      moveGesture(t.clientX, t.clientY);
      if (g.moved) e.preventDefault();
    },
    { passive: false }
  );

  stage.addEventListener('touchend', endGesture);

  // Copy SHA-256 button
  const copyBtn = document.getElementById('btn-copy-sha');
  const shaText = document.getElementById('sha-text');
  copyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(shaText.textContent.trim());
      copyBtn.textContent = 'Copied!';
      setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1500);
    } catch {
      // ignore clipboard errors
    }
  });

  // Day / Night Theme Toggle
  const themeBtn = document.getElementById('theme-toggle');
  const iconSun = document.getElementById('icon-sun');
  const iconMoon = document.getElementById('icon-moon');
  const themeLabel = document.getElementById('theme-label');

  function syncThemeUi(theme) {
    const isLight = theme === 'light';
    document.documentElement.setAttribute('data-theme', isLight ? 'light' : 'dark');
    if (iconSun && iconMoon && themeLabel && themeBtn) {
      iconSun.hidden = isLight;
      iconMoon.hidden = !isLight;
      themeLabel.textContent = isLight ? 'Night' : 'Day';
      themeBtn.setAttribute('aria-label', isLight ? 'Switch to Night Mode' : 'Switch to Day Mode');
    }
  }

  syncThemeUi(localStorage.getItem('mx-theme') === 'dark' ? 'dark' : 'light');

  themeBtn?.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    const next = current === 'light' ? 'dark' : 'light';
    localStorage.setItem('mx-theme', next);
    syncThemeUi(next);
  });
})();
