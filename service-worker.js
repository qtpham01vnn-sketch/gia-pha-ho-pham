// Mỗi lần đổi code hoặc dữ liệu, tăng số phiên bản này để máy người dùng bỏ bộ nhớ đệm cũ.
const CACHE_VERSION = 'v2';
const CACHE_NAME = 'gia-pha-' + CACHE_VERSION;

// File của app (cùng tên miền) được lưu sẵn để mở khi không có mạng
const PRECACHE_ASSETS = [
    './',
    './index.html',
    './manifest.json',
    './css/main.css',
    './css/theme-traditional.css',
    './css/theme-modern.css',
    './css/tree.css',
    './css/components.css',
    './js/app.js',
    './js/data.js',
    './js/theme.js',
    './js/dashboard.js',
    './js/tree.js',
    './js/member-detail.js',
    './js/memorial.js',
    './js/family-history.js',
    './js/member-editor.js',
    './js/lunar-calendar.js',
    './js/export.js',
    './js/pwa.js',
    './data/data.json',
    './assets/icons/favicon.svg',
    './assets/icons/icon-192.png',
    './assets/icons/icon-512.png'
];

// Thư viện tải từ CDN (D3, html2canvas, jsPDF): lưu lại sau lần tải đầu để vẽ cây khi mất mạng
const CDN_HOSTS = ['d3js.org', 'cdnjs.cloudflare.com'];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(PRECACHE_ASSETS))
            .then(() => self.skipWaiting())
    );
});

// Xoá bộ nhớ đệm của các phiên bản cũ
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(names => Promise.all(
            names.filter(name => name.startsWith('gia-pha-') && name !== CACHE_NAME)
                 .map(name => caches.delete(name))
        )).then(() => self.clients.claim())
    );
});

function putInCache(request, response) {
    const copy = response.clone();
    caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
}

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);

    // File của app: lấy bản mới từ mạng trước, mất mạng thì dùng bản đã lưu.
    // Nhờ vậy sửa code hoặc data.json xong là máy người dùng thấy ngay.
    if (url.origin === self.location.origin) {
        event.respondWith(
            fetch(request)
                .then(response => {
                    if (response && response.ok) putInCache(request, response);
                    return response;
                })
                .catch(() => caches.match(request, { ignoreSearch: true })
                    .then(cached => {
                        if (cached) return cached;
                        if (request.mode === 'navigate') return caches.match('./index.html');
                        return Response.error();
                    }))
        );
        return;
    }

    // Thư viện CDN: dùng bản đã lưu nếu có, chưa có thì tải và lưu lại
    if (CDN_HOSTS.includes(url.hostname)) {
        event.respondWith(
            caches.match(request).then(cached => {
                if (cached) return cached;
                return fetch(request).then(response => {
                    // Với CDN, response.type là 'cors' hoặc 'opaque'; vẫn lưu được
                    if (response && (response.ok || response.type === 'opaque')) putInCache(request, response);
                    return response;
                });
            })
        );
    }
});
