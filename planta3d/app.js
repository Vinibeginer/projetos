// Planta → 3D: botão "Instalar aplicativo" (Chrome/Edge) e registro do service worker.
(function () {
  var bt = document.getElementById('instalar'), inst = document.getElementById('instalador'), pedido = null;
  var janela = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
  if (janela && inst) inst.hidden = true; // já está aberto como aplicativo
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); pedido = e; if (bt) bt.hidden = false; });
  window.addEventListener('appinstalled', function () { pedido = null; if (bt) bt.hidden = true; if (inst) inst.hidden = true; });
  if (bt) bt.addEventListener('click', function () { if (!pedido) return; pedido.prompt(); pedido.userChoice.then(function () { pedido = null; bt.hidden = true; }); });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(function () {});
})();
