// ========================
// 設定（アプリごとに変更）
// ========================

// アプリごとに固有の名前（他アプリと重複させない）
const CACHE_PREFIX = "SensorInstallationAPPForExam";

// アプリ更新時に v1 → v2 → v3 と変更する
const CACHE_VERSION = "v1";
const CACHE_NAME = `${CACHE_PREFIX}-${CACHE_VERSION}`;

// 必ず存在するファイルだけを登録する
// CSS・JS・画像など、アプリの動作に必須なものを追加してください
const CORE_FILES = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
  // 例：
  // "./css/style.css",
  // "./js/app.js",
  // "./images/logo.png"
];

// ========================
// インストール：基本ファイルをキャッシュ
// ========================
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(
        // GitHub PagesのHTTPキャッシュ（約10分）を無視して必ず最新を取得
        CORE_FILES.map(url => new Request(url, { cache: "reload" }))
      ))
      .then(() => self.skipWaiting())
  );
});

// ========================
// 有効化：同じPREFIXの古いキャッシュを削除
// ========================
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key =>
            key.startsWith(`${CACHE_PREFIX}-`) &&
            key !== CACHE_NAME
          )
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// ========================
// フェッチ処理
// ========================
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  // GET以外・外部サイトは対象外
  if (request.method !== "GET" ||
      url.origin !== self.location.origin) return;

  // ------------------------
  // ナビゲーション（ページ本体）
  // ネットワーク優先、5秒でタイムアウト→キャッシュへ
  // ------------------------
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await Promise.race([
          fetch(request),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("timeout")), 5000))
        ]);
        if (response.status === 200) {
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        return (await cache.match(request)) ||
               (await cache.match("./index.html"));
      }
    })());
    return;
  }

  // ------------------------
  // その他（CSS・JS・画像・フォントなど）
  // Stale While Revalidate：キャッシュを即返しつつ裏で更新
  // CACHE_VERSIONを上げ忘れた場合の保険として機能する
  // ------------------------
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);

    // ネットワークで最新版を取得してキャッシュを更新（裏で実行）
    const networkUpdate = fetch(request)
      .then(response => {
        if (response.status === 200) {
          cache.put(request, response.clone());
        }
        return response;
      })
      .catch(() => cached); // オフライン時はキャッシュを返す

    // キャッシュがあれば即座に返す（なければネットワーク待ち）
    return cached || networkUpdate;
  })());
});
