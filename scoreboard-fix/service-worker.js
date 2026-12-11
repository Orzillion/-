// public/service-worker.js
// 캐시 버전 — 배포 시마다 올리면 이전 캐시가 activate에서 삭제됩니다.
const CACHE_NAME = 'scoreboard-v77';

/** 실제로 public 루트에 있는 파일만 넣음 (404 하나면 addAll 전체 실패) */
const ASSETS = [
  'index.html',
  'control.html',
  'control_zillion.html',
  'overlay_Z.html',
  'manifest.json',
  'manifest_zillion.json',
  'icons/icon-192.png',
  'icons/icon-512.png'
];

function isApiRequest(url) {
  return url.pathname.startsWith('/api/');
}

/** socket.io 폴링·웹소켓 — SW가 가로채면 FetchEvent 실패·재연결 지연 */
function isRealtimeRequest(url) {
  return url.pathname.startsWith('/socket.io/');
}

/** 로그인/인트로/컨트롤러 HTML — 옛 화면·옛 APP_VERSION 고정 방지 → 네트워크 우선 */
function isHtmlShellRequest(request, url) {
  if (request.mode === 'navigate') return true;
  if (request.destination === 'document') return true;
  const p = url.pathname;
  if (p === '/' || p === '/index.html') return true;
  if (p.endsWith('/index.html')) return true;
  if (/\.html$/i.test(p)) return true;
  return false;
}

/** 컨트롤러 JS(?v=버전) — 캐시 우선이면 TDZ 수정본이 안 올라감 */
function isVersionedControlJs(url) {
  if (!url.pathname.includes('/js/')) return false;
  if (url.searchParams.has('v')) return true;
  if (/control[-_].*\.js$/i.test(url.pathname)) return true;
  return false;
}

function networkFirst(request, fallbackCacheUrl) {
  return fetch(request, { cache: 'no-store' })
    .then((networkResponse) => {
      if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
        const copy = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
      }
      return networkResponse;
    })
    .catch(() =>
      caches.match(request).then((cached) => {
        if (cached) return cached;
        if (fallbackCacheUrl) return caches.match(fallbackCacheUrl);
        return new Response('', { status: 503, statusText: 'Network unavailable' });
      })
    );
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        ASSETS.map((path) =>
          cache.add(path).catch(() => {
            console.warn('[scoreboard SW] precache skip:', path);
          })
        )
      )
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (isRealtimeRequest(url)) {
    return;
  }

  if (isApiRequest(url)) {
    event.respondWith(
      fetch(event.request).catch(
        () => new Response('{}', { status: 503, headers: { 'Content-Type': 'application/json' } })
      )
    );
    return;
  }

  if (isHtmlShellRequest(event.request, url) || isVersionedControlJs(url)) {
    event.respondWith(networkFirst(event.request, '/index.html'));
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;
      return fetch(event.request).catch(() =>
        new Response('', { status: 503, statusText: 'Network unavailable' })
      );
    })
  );
});

/** 경기목록 시작 전 알림 — 서버가 보낸 푸시(본문 없음)를 받으면 서버에서 문구를 받아 표시 */
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    try {
      // 푸시를 받으면 항상 알림을 띄웁니다. iOS는 알림 없이 끝난 푸시가 몇 번 쌓이면 구독을 끊어버립니다.
      let msgs = [];
      try {
        const sub = await self.registration.pushManager.getSubscription();
        if (sub) {
          const r = await fetch('/api/match-alert/pending', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint: sub.endpoint })
          });
          const j = await r.json();
          msgs = (j && j.messages) || [];
        }
      } catch (e) { /* 아래 기본 문구 */ }
      if (!msgs.length) msgs = [{ title: '경기 알림', body: '곧 시작하는 경기가 있습니다. 경기목록을 확인하세요.' }];
      for (const m of msgs) {
        await self.registration.showNotification(m.title || '경기 알림', {
          body: m.body || '',
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
          tag: 'match-alert',
          renotify: true,
          requireInteraction: true
        });
      }
    } catch (e) { /* noop */ }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) { if ('focus' in w) { await w.focus(); return; } }
    if (self.clients.openWindow) await self.clients.openWindow('/control.html');
  })());
});
