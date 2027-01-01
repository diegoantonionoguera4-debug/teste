// Service worker do Jardim Botanico 3D (v7): abertura leve primeiro,
// pacote pesado guardado no aparelho depois (consentimento no site).
// - Cache base: runtime cache-first do que a primeira visita baixou
//   (HTML/CSS/JS/GLB) => segunda abertura instantanea e offline.
// - Cache do pacote: texturas HD + GLB de detalhe, so entra o que o
//   visitante mandou baixar (js/pacote.js); apagar = caches.delete.
// - Versionamento: subir a versao apaga os caches antigos no activate.
// - O GLB vem pre-comprimido (Content-Encoding: br via _headers) e o
//   fetch entrega o corpo ja decodificado: ao guardar, tiramos os
//   cabecalhos de codificacao/tamanho para o cache nao tentar
//   decodificar de novo (ERR_CONTENT_DECODING_FAILED).
const VERSAO = "v7";
const CACHE_BASE = `jardim-base-${VERSAO}`;
const CACHE_PACOTE = "jardim-pacote-v1"; // pacote.js usa o mesmo nome

self.addEventListener("install", (evento) => {
  evento.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil((async () => {
    const nomes = await caches.keys();
    await Promise.all(nomes
      .filter((n) => n.startsWith("jardim-") &&
        n !== CACHE_BASE && n !== CACHE_PACOTE)
      .map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

async function guardar(cache, pedido, resposta) {
  const cabecalhos = new Headers(resposta.headers);
  cabecalhos.delete("content-encoding");
  cabecalhos.delete("content-length");
  const corpo = await resposta.clone().blob();
  await cache.put(pedido, new Response(corpo, {
    status: resposta.status,
    statusText: resposta.statusText,
    headers: cabecalhos,
  }));
}

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  if (pedido.method !== "GET") return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return;
  const ehPacote = url.pathname.includes("/pacote/");
  evento.respondWith((async () => {
    const cache = await caches.open(ehPacote ? CACHE_PACOTE : CACHE_BASE);
    const guardado = await cache.match(pedido, { ignoreSearch: ehPacote });
    if (guardado) return guardado;
    try {
      const resposta = await fetch(pedido);
      if (resposta.ok) {
        // pacote so e guardado pelo fluxo com consentimento (pacote.js
        // baixa e guarda); aqui so a base entra sozinha no cache
        if (!ehPacote) await guardar(cache, pedido, resposta);
      }
      return resposta;
    } catch (erro) {
      // offline sem cache: navegacao cai para a pagina guardada
      if (pedido.mode === "navigate") {
        const pagina = await cache.match("./index.html") ||
          await cache.match("./");
        if (pagina) return pagina;
      }
      throw erro;
    }
  })());
});
