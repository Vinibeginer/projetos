// ===== 95-avulso.js — projeto avulso: planta lida por IA (planta-ia.html), aberta com index.html?projeto=<id> =====
// O estúdio segue o mesmo (2D, 3D, móveis, pisos), mas sobre o projeto da biblioteca do navegador, não o da obra:
// • salva em dd.planta.projeto.<id> (DD.persist.key), sem nuvem da obra;
// • sem as camadas da obra (estrutura, hidrossanitário, elétrica) e sem as alterações "as built" da casa;
// • "Restaurar projeto original" volta à leitura da IA (dd.planta.original.<id>), com os móveis que ela achou;
// • o quadro de esquadrias (DD.data.SCHEDULE) é o do projeto;
// • as paredes externas também podem ser movidas e demolidas (a leitura é um rascunho a corrigir);
// • o desenho original fica por baixo da planta 2D (dd.planta.planos.<id> + IndexedDB "dd-planta"), com opacidade
//   ajustável no canto da planta, para conferir a leitura parede a parede.
// Chaves iguais às de planta-ia.js (PlantaIA.CHAVES).
(function () {
  const DD = window.DD;
  let id = null;
  try {
    const v = new URLSearchParams(location.search).get('projeto');
    id = v && /^[a-z0-9]{4,40}$/i.test(v) ? v : null;
  } catch (e) {
    id = null;
  }
  // no app do claude.ai (estudio.html) o estúdio só abre projetos lidos por imagem, nunca a casa da obra
  if (!id && window.DD_AVULSO_SEMPRE) id = 'semprojeto';
  if (!id) return;

  const K = { projeto: 'dd.planta.projeto.' + id, original: 'dd.planta.original.' + id, planos: 'dd.planta.planos.' + id };
  const leJSON = (k) => {
    try {
      return JSON.parse(localStorage.getItem(k) || 'null');
    } catch (e) {
      return null;
    }
  };
  const salvo = leJSON(K.projeto);
  const original = leJSON(K.original) || (salvo && salvo.doc);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const A = (DD.avulso = { id, encontrado: !!(salvo && salvo.doc), planos: leJSON(K.planos) || {}, img: {}, opacidade: 0.45, visivel: true });

  DD.persist.key = K.projeto;
  // camadas e sincronização que são só da obra
  ['cloud', 'structure', 'hidro', 'eletrica'].forEach((k) => delete DD[k]);
  // a casa da obra não entra aqui: o "original" é a leitura da IA
  const vazio = {
    version: 1, meta: { name: 'Projeto não encontrado', source: 'Projeto avulso' },
    floors: [{ id: 'f0', name: 'Térreo', short: 'T', level: 0, height: 2900, ceiling: 2800 }],
    walls: [], openings: [], roomSeeds: [], separators: [], stairs: [], furniture: [], measures: [],
    site: { lot: { w: 10000, h: 10000 }, street: 'Rua', northDeg: 0, zones: [{ id: 'z_terreno', kind: 'grass', x: 0, y: 0, w: 10000, h: 10000 }] },
  };
  const base = original || vazio;
  DD.data.initialState = () => Object.assign(clone(base), { furniture: [] });
  if (DD.catalog) DD.catalog.defaultLayout = () => clone(base.furniture || []);
  DD.data.migrateAsBuilt = (doc) => ({ doc, changed: false });
  // rascunho: estrutural também se move/demole (muro e guarda-corpo continuam travados)
  DD.ops.isEditableWall = (w) => !!w && (w.kind === 'partition' || w.kind === 'structural');

  // ------------------------------------------------------------------ quadro de esquadrias do projeto
  const NOME = {
    swing: 'Porta de giro, 1 folha', double: 'Porta de giro, 2 folhas', slide: 'Porta de correr, 1 folha', slide4: 'Porta de correr, 4 folhas',
    gate: 'Portão de abrir', gateSlide: 'Portão de correr', slide2: 'Janela de correr, 2 folhas', maxar: 'Janela máximo-ar',
    fixedMaxar: 'Janela fixa com máximo-ar', pivot: 'Janela pivotante', vao: 'Vão livre, sem porta',
  };
  const BASE = DD.data.SCHEDULE;
  function quadro(doc) {
    const q = {};
    ((doc && doc.openings) || []).forEach((o) => {
      if (!q[o.code]) q[o.code] = { type: o.type, width: o.width, height: o.height, sill: o.sill, style: o.style, desc: NOME[o.style] || (o.type === 'door' ? 'Porta' : 'Janela') };
    });
    // os tipos padrão do estúdio continuam disponíveis para abrir vãos novos, com códigos que o projeto não usa
    Object.keys(BASE).forEach((c) => {
      if (q[c]) return;
      const b = BASE[c];
      q[c] = Object.assign({}, b, { desc: NOME[b.style] || b.desc });
    });
    return q;
  }
  DD.data.SCHEDULE = quadro(salvo && salvo.doc);
  DD.events.on('doc:committed', () => {
    if (DD.store) DD.data.SCHEDULE = quadro(DD.store.doc);
  });

  // ------------------------------------------------------------------ desenho de fundo
  function carregaImagens() {
    if (typeof indexedDB === 'undefined') return;
    const rq = indexedDB.open('dd-planta', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('imagens');
    rq.onerror = () => {};
    rq.onsuccess = () => {
      const db = rq.result;
      Object.keys(A.planos).forEach((fid) => {
        let get;
        try {
          get = db.transaction('imagens', 'readonly').objectStore('imagens').get(id + ':' + fid);
        } catch (e) {
          return;
        }
        get.onsuccess = () => {
          const blob = get.result;
          if (!blob) return;
          const im = new Image();
          im.onload = () => {
            A.img[fid] = im;
            if (DD.plan2d && DD.plan2d.redraw) DD.plan2d.redraw();
            mostraControle();
          };
          im.src = URL.createObjectURL(blob);
        };
      });
    };
  }
  /** Camada do 2D (coordenadas do mundo, mm): mm = o + px·s. */
  A.draw2d = (rc) => {
    const im = A.img[rc.floorId], p = A.planos[rc.floorId];
    if (!im || !p || !A.visivel || A.opacidade <= 0) return;
    const ctx = rc.ctx;
    ctx.globalAlpha = A.opacidade;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(im, p.ox, p.oy, im.naturalWidth * p.sx, im.naturalHeight * p.sy);
    ctx.globalAlpha = 1;
  };

  let controle = null;
  function mostraControle() {
    if (controle || !document.getElementById('view2d')) return;
    controle = document.createElement('div');
    controle.className = 'avulso-fundo';
    controle.innerHTML =
      '<label class="avulso-fundo-chk"><input type="checkbox" checked> Desenho original</label>' +
      '<input type="range" min="0" max="100" value="' + Math.round(A.opacidade * 100) + '" aria-label="Opacidade do desenho original">';
    const chk = controle.querySelector('input[type=checkbox]'), rng = controle.querySelector('input[type=range]');
    chk.addEventListener('change', () => {
      A.visivel = chk.checked;
      DD.plan2d.redraw();
    });
    rng.addEventListener('input', () => {
      A.opacidade = rng.value / 100;
      DD.plan2d.redraw();
    });
    // as teclas do estúdio não disparam enquanto mexe no controle
    controle.addEventListener('keydown', (e) => e.stopPropagation());
    document.getElementById('view2d').appendChild(controle);
  }

  // ------------------------------------------------------------------ cabeçalho e menu
  function ajustaInterface() {
    document.title = ((salvo && salvo.doc && salvo.doc.meta && salvo.doc.meta.name) || 'Projeto') + ' — Estúdio';
    const save = document.getElementById('btn-save');
    if (save) save.setAttribute('data-tip', 'Salvar neste navegador');
    const menu = document.getElementById('menu-more');
    if (menu) {
      // as páginas da obra não valem para este projeto
      menu.querySelectorAll('a.menu-item').forEach((a) => {
        if (!/planta-ia\.html/.test(a.getAttribute('href') || '')) a.hidden = true;
      });
      const reset = menu.querySelector('[data-action="reset"] span:not(.ic)');
      if (reset) reset.textContent = 'Restaurar a leitura original';
    }
    const brand = document.querySelector('.brand');
    if (brand && !document.getElementById('avulso-voltar')) {
      const a = document.createElement('a');
      a.id = 'avulso-voltar';
      a.className = 'avulso-voltar';
      a.href = window.DD_AVULSO_VOLTAR || './planta-ia.html';
      a.textContent = '‹ Meus projetos';
      a.title = 'Voltar à lista de projetos lidos por imagem';
      brand.after(a);
    }
    if (!A.encontrado) DD.toast('Projeto não encontrado neste navegador. Abra-o pela página "Planta → 3D".', 'error');
    carregaImagens();
  }
  // depois do boot (99-boot.js inicia no mesmo DOMContentLoaded): a interface já existe
  const depois = () => setTimeout(ajustaInterface, 0);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', depois);
  else depois();
})();
