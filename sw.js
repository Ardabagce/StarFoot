// StarFoot service worker: oyun dosyalarını önbelleğe alır, çevrimdışı oynanabilir.
// Oyun web'de gizli sayfada (oyna-r8k4tq.html); ana sayfa (index.html) yalnız tanıtım sayfası ve önbelleğe alınmaz.
const CACHE = 'starfoot-v222';
const ASSETS = [
  './oyna-r8k4tq.html', './manifest.webmanifest', './css/style.css',
  './js/compat.js', './js/util.js', './js/lz-string.min.js', './js/store.js', './js/lzworker.js', './js/lang-en.js', './js/lang-es.js', './js/lang-pt.js', './js/lang-de.js', './js/lang-fr.js', './js/lang-it.js', './js/lang-id.js', './js/lang-ar.js', './js/lang-ja.js', './js/lang-zh.js', './fonts/cairo-arabic-400-normal.woff2', './fonts/cairo-arabic-600-normal.woff2', './fonts/cairo-arabic-700-normal.woff2', './fonts/cairo-arabic-900-normal.woff2', './js/i18n.js', './js/ads-config.js', './js/agegate.js', './js/admob.js', './js/remote.js', './js/icons.js', './js/data.js', './js/player.js', './js/league.js', './js/legends.js', './js/cups.js',
  './js/sprites.js', './js/shopart.js', './js/weather.js', './js/minigame.js', './js/drills.js', './js/tutorial.js', './js/radar.js', './js/match.js', './js/game.js', './js/extras.js', './js/socialart.js', './js/celebrate.js', './js/fx.js', './js/aprops.js', './js/sfa.js', './js/sfahook.js', './css/sfa.css', './js/life.js', './js/captain.js', './js/paywall.js', './css/paywall.css', './js/premium.js', './js/value.js', './js/interview.js', './js/meta.js', './js/legacy.js', './js/school.js', './js/coach.js', './js/coachlive.js', './js/coachui.js', './js/coachx.js', './js/coach3.js', './js/coach4.js', './js/coachlive2.js', './js/coach5.js', './js/coach6.js', './js/friends.js', './js/lifex.js', './js/diamond.js', './js/sale.js', './js/wc.js', './js/wcx.js', './js/lpath.js', './js/namefix.js', './js/edit.js', './js/star.js', './js/cstats.js', './js/plusx.js', './js/career2.js', './js/diamond2.js', './js/coachdiff.js', './js/v24.js', './js/msgx.js', './js/msgx-a.js', './js/msgx-b.js', './js/phone.js', './js/mallart.js', './js/mall.js', './js/slart.js', './js/starlife.js', './js/valueapp.js', './js/youthx.js', './js/hofwiki.js', './js/coachauto.js', './js/nego2.js', './js/profedit.js', './js/shootout.js', './js/comm.js', './js/quals.js', './js/hub.js', './js/tokens.js', './js/tokmode.js', './js/home3d.js', './js/places.js', './js/places-models.js', './js/places-a.js', './js/places-models-a.js', './js/places-b.js', './js/places-models-b.js', './js/places-c.js', './js/places-models-c.js', './js/places-d.js', './js/places-models-d.js', './js/places-e.js', './js/places-models-e.js', './js/places-f.js', './js/places-models-f.js', './js/places-g.js', './js/places-models-g.js', './js/phonemap.js', './js/starlife-lv.js', './js/deposit.js', './js/xp.js', './js/quests.js', './js/winter.js', './js/fans.js', './js/album.js', './js/tokhint.js', './js/rate.js', './js/duel.js', './js/pano.js', './js/starter.js', './js/welcome.js', './js/tokitems.js', './js/home3d-models.js', './js/home3d-char.js', './js/vendor/three.min.js', './js/cloud.js', './js/onboarding.js', './css/onboarding.css', './js/app.js',
  './privacy.html', './img/grass.jpg', './snd/crowd.mp3', './snd/goal.mp3', './snd/cheer.mp3', './snd/menu.mp3', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-192.png', './icons/icon-maskable-512.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Önce ağ, olmazsa önbellek: güncellemeler hemen gelir, internet yoksa oyun yine açılır
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const u = new URL(e.request.url);
        if (res.ok && u.origin === location.origin && !u.pathname.startsWith('/cfg/')) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request)),
  );
});
