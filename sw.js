// Hors ligne : en ligne on charge toujours la version la plus récente ; sans réseau (ou s'il traîne) on prend la copie.
// Toutes les pages cbenh.github.io partagent la même adresse : on ne touche qu'aux caches qui portent notre préfixe.
const PREFIXE = 'jeu-de-voile-', CACHE = PREFIXE + 'v3', ATTENTE = 5000;
const FICHIERS = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-512.png', 'lib/three.min.js', 'lib/BufferGeometryUtils.js', 'lib/saira-500.woff2', 'lib/saira-700.woff2',
  ...['jeu', 'stockage', 'physique', 'vagues', 'parcours', 'pilote', 'ciel', 'mer', 'effets', 'bateau', 'son', 'geographie', 'navigation', 'trafic', 'carte', 'monde', 'ocean'].map(n => `js/${n}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith(PREFIXE) && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), copie = () => c.match(r, { ignoreSearch: true }).then(x => x || (r.mode === 'navigate' ? c.match('index.html') : undefined));
    const reseau = fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).then(x => { if (x.ok) { const y = x.clone(); e.waitUntil(c.put(r.url.split('?')[0], y).catch(() => { })); } return x; });
    try { const x = await Promise.race([reseau, new Promise((_, non) => setTimeout(non, ATTENTE, new Error('lent')))]); if (x.ok) return x; return (await copie()) || x; }
    catch { return (await copie()) || reseau; }
  })());
});
