/* global self, caches, URL, fetch, Response */
/* Service worker do LicitAI Pro.
 * Regras: dados (/api) nunca vêm do cache; telas sempre tentam a rede primeiro e, sem internet,
 * mostram a página offline; só arquivos estáticos com versão no nome (_next/static) e ícones
 * ficam guardados. Assim um deploy novo aparece na hora, sem tela velha presa no celular. */
const VERSAO = 'licitaipro-v2';
const OFFLINE = '/offline.html';
const PRECACHE = [OFFLINE, '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSAO)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((nomes) =>
        Promise.all(nomes.filter((nome) => nome !== VERSAO).map((nome) => caches.delete(nome))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const pedido = event.request;
  if (pedido.method !== 'GET') return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (pedido.mode === 'navigate') {
    event.respondWith(
      fetch(pedido).catch(() =>
        caches
          .match(OFFLINE)
          .then((pagina) => pagina || new Response('Sem conexão.', { status: 503 })),
      ),
    );
    return;
  }

  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(pedido).then(
        (guardado) =>
          guardado ||
          fetch(pedido).then((resposta) => {
            if (resposta.ok) {
              const copia = resposta.clone();
              caches.open(VERSAO).then((cache) => cache.put(pedido, copia));
            }
            return resposta;
          }),
      ),
    );
  }
});
