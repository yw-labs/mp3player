(() => {
  const $ = id => document.getElementById(id);
  const audio = $('audio');
  const listEl = $('list');
  const seek = $('seek');
  const SPEEDS = [1, 1.25, 1.5, 0.75];
  const REPEATS = [['none', '반복 안 함'], ['all', '전체 반복'], ['one', '한 곡 반복']];
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem('mp3:' + k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
    set: (k, v) => { try { localStorage.setItem('mp3:' + k, JSON.stringify(v)); } catch (_) {} },
  };

  let tracks = [];
  let idx = -1;
  let speedI = Math.max(0, SPEEDS.indexOf(store.get('speed', 1)));
  let repeatI = store.get('repeat', 0) % REPEATS.length;
  let seeking = false;
  let savedSet = new Set();

  const fmt = s => {
    if (!isFinite(s) || s < 0) s = 0;
    s = Math.floor(s);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  };
  const mb = n => (n / 1048576).toFixed(1) + 'MB';
  const absUrl = f => new URL(f, location.href).href;

  async function load() {
    try {
      const r = await fetch('tracks.json', { cache: 'no-cache' });
      tracks = await r.json();
    } catch (_) {
      const c = await caches.match('tracks.json', { ignoreSearch: true });
      tracks = c ? await c.json() : [];
    }
    await refreshSaved();
    render();
    const last = store.get('last', null);
    if (last) {
      const i = tracks.findIndex(t => t.file === last.file);
      if (i >= 0) select(i, false, last.time || 0);
    }
  }

  async function refreshSaved() {
    if (!('caches' in window)) return;
    try {
      const c = await caches.open('audio-v1');
      savedSet = new Set((await c.keys()).map(r => r.url));
    } catch (_) {}
  }

  function render() {
    $('empty').hidden = tracks.length > 0;
    listEl.innerHTML = '';
    tracks.forEach((t, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.className = 'track' + (i === idx ? ' active' : '');
      const saved = savedSet.has(absUrl(t.file));
      b.innerHTML = `<span class="num">${i + 1}</span><span class="t"></span>`;
      const tt = b.querySelector('.t');
      tt.textContent = t.title;
      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = `${mb(t.size)}${saved ? ' · 폰에 저장됨 (인터넷 없이 재생 가능)' : ''}`;
      tt.appendChild(meta);
      b.onclick = () => (i === idx ? toggle() : select(i, true));
      li.appendChild(b);
      listEl.appendChild(li);
    });
  }

  function select(i, autoplay, startAt = 0) {
    idx = i;
    const t = tracks[i];
    audio.src = t.file;
    audio.playbackRate = SPEEDS[speedI];
    $('nowTitle').textContent = t.title;
    document.title = t.title;
    if (startAt > 0) {
      audio.addEventListener('loadedmetadata', () => { audio.currentTime = Math.min(startAt, audio.duration - 1); }, { once: true });
    }
    render();
    store.set('last', { file: t.file, time: startAt });
    setMediaSession(t);
    if (autoplay) play();
  }

  function play() {
    if (idx < 0 && tracks.length) return select(0, true);
    const p = audio.play();
    if (p) p.catch(() => {});
  }
  function toggle() { audio.paused ? play() : audio.pause(); }
  function next(auto) {
    if (!tracks.length) return;
    if (idx + 1 < tracks.length) select(idx + 1, true);
    else if (!auto || REPEATS[repeatI][0] === 'all') select(0, true);
  }
  function prev() {
    if (audio.currentTime > 3 || idx <= 0) { audio.currentTime = 0; return; }
    select(idx - 1, true);
  }
  const skip = d => { if (isFinite(audio.duration)) audio.currentTime = Math.max(0, Math.min(audio.duration, audio.currentTime + d)); };

  function setMediaSession(t) {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.title, artist: 'MP3 플레이어',
      artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
    });
    const h = {
      play, pause: () => audio.pause(), previoustrack: prev, nexttrack: () => next(false),
      seekbackward: () => skip(-15), seekforward: () => skip(15),
      seekto: d => { audio.currentTime = d.seekTime; },
    };
    for (const [k, fn] of Object.entries(h)) { try { navigator.mediaSession.setActionHandler(k, fn); } catch (_) {} }
  }

  // 컨트롤
  $('play').onclick = toggle;
  $('prev').onclick = prev;
  $('next').onclick = () => next(false);
  $('back').onclick = () => skip(-15);
  $('fwd').onclick = () => skip(15);
  $('speed').onclick = () => {
    speedI = (speedI + 1) % SPEEDS.length;
    audio.playbackRate = SPEEDS[speedI];
    store.set('speed', SPEEDS[speedI]);
    paintChips();
  };
  $('repeat').onclick = () => { repeatI = (repeatI + 1) % REPEATS.length; store.set('repeat', repeatI); paintChips(); };
  function paintChips() {
    $('speed').textContent = SPEEDS[speedI] + '배';
    $('repeat').textContent = REPEATS[repeatI][1];
    $('repeat').classList.toggle('on', repeatI > 0);
    $('speed').classList.toggle('on', SPEEDS[speedI] !== 1);
  }
  paintChips();

  seek.addEventListener('input', () => { seeking = true; $('cur').textContent = fmt(+seek.value); });
  seek.addEventListener('change', () => { audio.currentTime = +seek.value; seeking = false; });

  // 재생/일시정지 아이콘 전환 (SVG 는 .hidden 속성이 안 먹으므로 버튼 클래스로 제어)
  const paintPlay = () => {
    const playing = !audio.paused;
    $('play').classList.toggle('playing', playing);
    $('play').setAttribute('aria-label', playing ? '일시정지' : '재생');
  };
  ['play', 'playing', 'pause', 'ended', 'emptied'].forEach(ev => audio.addEventListener(ev, paintPlay));
  audio.addEventListener('loadedmetadata', () => { seek.max = Math.floor(audio.duration) || 0; $('dur').textContent = fmt(audio.duration); });
  let lastSave = 0;
  audio.addEventListener('timeupdate', () => {
    if (!seeking) { seek.value = Math.floor(audio.currentTime); $('cur').textContent = fmt(audio.currentTime); }
    const now = Date.now();
    if (idx >= 0 && now - lastSave > 3000) { lastSave = now; store.set('last', { file: tracks[idx].file, time: audio.currentTime }); }
  });
  audio.addEventListener('ended', () => {
    store.set('last', { file: tracks[idx].file, time: 0 });
    if (REPEATS[repeatI][0] === 'one') { audio.currentTime = 0; play(); } else next(true);
  });
  audio.addEventListener('ratechange', () => { if (audio.playbackRate !== SPEEDS[speedI]) audio.playbackRate = SPEEDS[speedI]; });

  // 설치 안내
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('installBtn').hidden = false; });
  window.addEventListener('appinstalled', () => { $('installBtn').hidden = true; });
  $('installBtn').onclick = async () => {
    if (deferred) { deferred.prompt(); await deferred.userChoice; deferred = null; $('installBtn').hidden = true; }
    else if (isIOS) $('iosGuide').hidden = false;
  };
  if (!standalone && isIOS) {
    $('installBtn').hidden = false;
    if (!store.get('iosGuideClosed', false)) $('iosGuide').hidden = false;
  }
  $('iosGuideClose').onclick = () => { $('iosGuide').hidden = true; store.set('iosGuideClosed', true); };

  // 서비스워커 (오프라인 재생)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('message', async e => {
      if (e.data && e.data.type === 'saved') { await refreshSaved(); render(); }
    });
  }

  load();
})();
