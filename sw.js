// 서비스워커: 앱 화면은 오프라인 캐시, mp3 는 한 번 들으면 폰에 저장되어 이후 인터넷 없이 재생
const VERSION = 'db50538c';
const SHELL = `shell-${VERSION}`;
const AUDIO = 'audio-v1';
const SHELL_FILES = [
  './', 'index.html', 'style.css', 'app.js', 'tracks.json', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('shell-') && k !== SHELL) await caches.delete(k);
    // 재생목록에서 빠진 mp3 는 정리
    try {
      const tracks = await (await caches.match('tracks.json', { cacheName: SHELL })).json();
      const keep = new Set(tracks.map(t => new URL(t.file, self.registration.scope).href));
      const ac = await caches.open(AUDIO);
      for (const req of await ac.keys()) if (!keep.has(req.url)) await ac.delete(req);
    } catch (_) {}
    await self.clients.claim();
  })());
});

const downloading = new Set();
// 재생 중인 오디오가 '네트워크'로 시작했으면 끝까지 네트워크로, '저장본'으로 시작했으면 저장본으로 응답.
// (한 번의 재생 도중 응답 출처가 바뀌면 크롬 등에서 재생이 멈추는 문제 방지)
const sourceOf = new Map();

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;

  if (/\.mp3$/i.test(url.pathname)) {
    e.respondWith(serveAudio(e, url));
    return;
  }
  // 앱 화면: 네트워크 우선(최신 반영), 실패 시 캐시
  e.respondWith((async () => {
    try {
      const res = await fetch(e.request);
      if (res.ok) {
        const c = await caches.open(SHELL);
        c.put(e.request, res.clone());
      }
      return res;
    } catch (_) {
      return (await caches.match(e.request, { ignoreSearch: true })) ||
             (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error());
    }
  })());
});

async function serveAudio(e, url) {
  const key = url.origin + url.pathname;
  const tag = (e.clientId || '') + '|' + key;
  const range = e.request.headers.get('range');
  const isStart = !range || /^bytes=0-/.test(range);
  const cache = await caches.open(AUDIO);
  const cached = await cache.match(key);

  let src = isStart ? (cached ? 'cache' : 'net') : (sourceOf.get(tag) || (cached ? 'cache' : 'net'));
  if (src === 'cache' && !cached) src = 'net';
  sourceOf.set(tag, src);

  if (src === 'cache') return rangeResponse(e.request, cached);

  if (!cached && !downloading.has(key)) {
    // 재생과 별도로 전체 파일을 받아 폰에 저장 (다음부터 인터넷 없이 재생)
    downloading.add(key);
    e.waitUntil((async () => {
      try {
        const r = await fetch(key, { cache: 'no-store' });
        if (r.status === 200) {
          const blob = await r.blob();
          await cache.put(key, new Response(blob, { headers: { 'Content-Type': r.headers.get('content-type') || 'audio/mpeg' } }));
          (await self.clients.matchAll()).forEach(c => c.postMessage({ type: 'saved', url: key }));
        } else {
          (await self.clients.matchAll()).forEach(c => c.postMessage({ type: 'saveFailed', url: key, status: r.status }));
        }
      } catch (err) {
        (await self.clients.matchAll()).forEach(c => c.postMessage({ type: 'saveFailed', url: key, error: String(err) }));
      } finally { downloading.delete(key); }
    })());
  }
  try {
    return await fetch(e.request);
  } catch (err) {
    // 네트워크 끊김 → 저장본이 있으면 그걸로
    const c2 = await cache.match(key);
    if (c2) { sourceOf.set(tag, 'cache'); return rangeResponse(e.request, c2); }
    throw err;
  }
}

// 아이폰 Safari 는 오디오를 Range 요청으로 받으므로 캐시에서 206 부분 응답을 만들어 줘야 함
async function rangeResponse(request, cached) {
  const range = request.headers.get('range');
  const blob = await cached.blob();
  const type = cached.headers.get('content-type') || 'audio/mpeg';
  if (!range) {
    return new Response(blob, { status: 200, headers: { 'Content-Type': type, 'Content-Length': blob.size, 'Accept-Ranges': 'bytes' } });
  }
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  let start = m && m[1] ? parseInt(m[1], 10) : 0;
  let end = m && m[2] ? parseInt(m[2], 10) : blob.size - 1;
  if (m && !m[1] && m[2]) { start = blob.size - parseInt(m[2], 10); end = blob.size - 1; }
  end = Math.min(end, blob.size - 1);
  if (start > end || start >= blob.size) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${blob.size}` } });
  }
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': type,
      'Content-Length': end - start + 1,
      'Content-Range': `bytes ${start}-${end}/${blob.size}`,
      'Accept-Ranges': 'bytes',
    },
  });
}
