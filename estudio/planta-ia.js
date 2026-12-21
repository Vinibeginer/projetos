// ===== planta-ia.js — leitura de planta/croqui por IA → documento do estúdio =====
// A função ler-planta (supabase/functions/ler-planta) devolve, para cada pavimento, uma "leitura" no formato de
// supabase/functions/ler-planta/leitura-schema.json (mm, +x à direita, +y para baixo do desenho). Aqui ela vira o
// documento do estúdio (src/00-data.js / CONTRACT.md §2): paredes pelo eixo, vãos, ambientes, escadas e móveis,
// com os pavimentos empilhados pelo pé-direito. Usado pela página planta-ia.html e pelos testes (node).
// Biblioteca de projetos avulsos (no navegador): localStorage
//   dd.planta.lista.v1          → [{ id, nome, criado, atualizado, pavimentos }]
//   dd.planta.projeto.<id>      → { savedAt, doc }   (mesmo formato do DD.persist; o estúdio grava aqui)
//   dd.planta.original.<id>     → doc gerado pela leitura ("Restaurar projeto original" no estúdio)
//   dd.planta.planos.<id>       → { [floorId]: { sx, sy, ox, oy, w, h } }  (imagem de fundo: mm = o + px·s)
// e as imagens no IndexedDB "dd-planta", objeto "imagens", chave "<id>:<floorId>".
(function (root) {
  'use strict';

  const MOVEIS = {
    // tipo: [largura, profundidade, altura] (mm) — iguais ao catálogo (src/11-catalog.js); test-planta-ia confere
    sofa3: [2100, 900, 850], sofa2: [1600, 880, 850], sofaL: [2700, 1650, 850], armchair: [800, 820, 900],
    coffeeTable: [1100, 600, 400], sideTable: [450, 450, 550], tvUnit: [1800, 450, 1350], bookshelf: [1200, 350, 2000],
    floorLamp: [400, 400, 1650], dining4: [1200, 1600, 750], dining6: [1800, 1700, 750], dining8: [2600, 1800, 750],
    roundTable: [1500, 1500, 750], chair: [450, 520, 850], sideboard: [1600, 450, 800], bedQueen: [1600, 2100, 1050],
    bedDouble: [1400, 1950, 1000], bedSingle: [900, 1950, 900], nightstand: [450, 400, 550], wardrobe: [2000, 600, 2300],
    dresser: [1200, 500, 850], desk: [1200, 600, 750], officeChair: [620, 620, 1000], closetIsland: [1200, 600, 900],
    armarioGesso: [2450, 600, 3000], armarioClosetP1: [3050, 550, 3000], armarioClosetP1B: [3050, 550, 3000], armarioClosetP2: [700, 350, 3000], armarioClosetP3: [2200, 350, 3000],
    kitchenSink: [2000, 600, 900], counter: [1000, 600, 900], stove: [760, 650, 900],
    fridge: [700, 750, 1850], upperCabinet: [1200, 350, 700], island: [1600, 900, 900], washer: [600, 650, 850],
    tanque: [600, 550, 900], shelves: [900, 400, 1800], toilet: [380, 650, 780], basin: [800, 460, 850],
    shower: [900, 900, 2000], bathtub: [1700, 750, 550], car: [1850, 4600, 1650], bbq: [900, 600, 2400],
    outdoorTable: [1800, 1800, 2300], lounger: [700, 1900, 400], outdoorSofa: [1800, 800, 700], planter: [1500, 400, 500],
    bike: [600, 1750, 1050], rug: [2000, 1400, 10], plant: [550, 550, 1300],
  };
  const ELEV = { upperCabinet: 1500 };
  const PISOS = ['porcelanato', 'ceramica', 'madeira', 'madeiraEscura', 'vinilico', 'marmore', 'ladrilho', 'cimento', 'concreto', 'carpete', 'ceramicaExt', 'deck'];
  const ESTILO = {
    giro: ['door', 'swing'], giro_2_folhas: ['door', 'double'], correr: ['door', 'slide'], correr_4_folhas: ['door', 'slide4'],
    portao_abrir: ['door', 'gate'], portao_correr: ['door', 'gateSlide'], vao_livre: ['door', 'vao'],
    janela_correr: ['window', 'slide2'], maxim_ar: ['window', 'maxar'], fixa_maxim_ar: ['window', 'fixedMaxar'], pivotante: ['window', 'pivot'],
  };
  // altura e peitoril quando o desenho não diz (mm)
  const PADRAO_VAO = {
    swing: [2100, 0], double: [2100, 0], slide: [2100, 0], slide4: [2100, 0], gate: [2000, 0], gateSlide: [2000, 0], vao: [2100, 0],
    slide2: [1200, 1000], maxar: [600, 1600], fixedMaxar: [1000, 1300], pivot: [1200, 1000],
  };
  const KIND = { externa: 'structural', interna: 'partition', muro: 'muro', guarda_corpo: 'railing' };
  const ALTURA_FIXA = { muro: 1800, railing: 1000 };
  const LAJE = 100; // mm (o estúdio desenha laje de 10 cm: altura piso a piso = pé-direito + laje)
  const MARGEM = 1500; // mm de terreno em volta da construção quando o lote não está desenhado

  const num = (v) => typeof v === 'number' && isFinite(v);
  const arr = (v) => (Array.isArray(v) ? v : []);
  const r1 = (v) => Math.round(v);
  const txt = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max || 60) : '');
  const sem = (s) => txt(s, 80).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  // ------------------------------------------------------------------ paredes
  /**
   * Arruma os eixos lidos (cópias): paredes quase retas ficam exatamente horizontais/verticais; coordenadas a menos de
   * `tol` mm umas das outras viram uma só; e cada ponta solta é levada até a parede que ela quase toca (até a face
   * dela + `alcance`): no encontro em L ou em T as duas pontas passam a coincidir com os eixos, sem frestas.
   */
  function ajustaParedes(paredes, tol, alcance) {
    tol = tol || 25;
    alcance = alcance || 50;
    const ws = paredes.map((p) => Object.assign({}, p));
    ws.forEach((w) => {
      const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L = Math.hypot(dx, dy) || 1;
      if (Math.abs(dy) / L < 0.035) w.y1 = w.y2 = (w.y1 + w.y2) / 2; // < 2°
      else if (Math.abs(dx) / L < 0.035) w.x1 = w.x2 = (w.x1 + w.x2) / 2;
    });
    // agrupa coordenadas próximas por eixo (cada grupo cobre no máximo 2·tol)
    const agrupa = (vals) => {
      const ord = vals.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
      const out = new Array(vals.length);
      let g = [];
      const fecha = () => {
        if (!g.length) return;
        const m = g.reduce((s, e) => s + e[0], 0) / g.length;
        g.forEach((e) => (out[e[1]] = r1(m)));
        g = [];
      };
      ord.forEach((e) => {
        if (g.length && (e[0] - g[g.length - 1][0] > tol || e[0] - g[0][0] > 2 * tol)) fecha();
        g.push(e);
      });
      fecha();
      return out;
    };
    const xs = [], ys = [];
    ws.forEach((w) => {
      xs.push(w.x1, w.x2);
      ys.push(w.y1, w.y2);
    });
    const nx = agrupa(xs), ny = agrupa(ys);
    ws.forEach((w, i) => {
      w.x1 = nx[2 * i]; w.x2 = nx[2 * i + 1]; w.y1 = ny[2 * i]; w.y2 = ny[2 * i + 1];
    });
    const eixo = (w) => (w.y1 === w.y2 ? 'h' : w.x1 === w.x2 ? 'v' : null);
    const meia = (w) => (num(w.espessura) ? w.espessura / 2 : 75);
    ws.forEach((w) => {
      ['1', '2'].forEach((k) => {
        const p = { x: w['x' + k], y: w['y' + k] };
        if (pontaLigada(ws, w, p, 0.5)) return;
        const ew = eixo(w);
        let melhor = null;
        ws.forEach((o) => {
          if (o === w) return;
          const eo = eixo(o), r = meia(o) + alcance;
          if (ew && eo && ew !== eo) {
            // perpendiculares: a ponta anda só ao longo da própria parede até o eixo da outra
            const X = ew === 'h' ? { x: o.x1, y: p.y } : { x: p.x, y: o.y1 };
            const d = Math.hypot(X.x - p.x, X.y - p.y);
            const lo = ew === 'h' ? Math.min(o.y1, o.y2) : Math.min(o.x1, o.x2), hi = ew === 'h' ? Math.max(o.y1, o.y2) : Math.max(o.x1, o.x2);
            const c = ew === 'h' ? X.y : X.x, folga = meia(w) + alcance;
            if (d <= r && c >= lo - folga && c <= hi + folga && (!melhor || d < melhor.d)) melhor = { x: X.x, y: X.y, d };
          } else if (!ew || !eo) {
            const q = projeta(o, p);
            if (q.d <= r && q.u > 0 && q.u < 1 && (!melhor || q.d < melhor.d)) melhor = q;
          }
        });
        if (melhor) {
          w['x' + k] = r1(melhor.x);
          w['y' + k] = r1(melhor.y);
        }
      });
    });
    return ws.filter((w) => Math.hypot(w.x2 - w.x1, w.y2 - w.y1) >= 50);
  }

  function projeta(w, p) {
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1, L2 = dx * dx + dy * dy || 1;
    const u = ((p.x - w.x1) * dx + (p.y - w.y1) * dy) / L2;
    const x = w.x1 + u * dx, y = w.y1 + u * dy;
    return { u, x, y, d: Math.hypot(p.x - x, p.y - y) };
  }
  /** A ponta p de w encosta em outra parede (na ponta dela ou no meio do eixo)? */
  function pontaLigada(ws, w, p, tol) {
    return ws.some((o) => {
      if (o === w) return false;
      if (Math.hypot(o.x1 - p.x, o.y1 - p.y) <= tol || Math.hypot(o.x2 - p.x, o.y2 - p.y) <= tol) return true;
      const q = projeta(o, p);
      return q.u >= 0 && q.u <= 1 && q.d <= tol;
    });
  }

  // ------------------------------------------------------------------ calibração (imagem de fundo)
  /** Dois pontos (px ↔ mm) → mm = o + px·s. null se os pontos não servem. */
  function calibra(c) {
    if (!c || !c.a || !c.b) return null;
    const a = c.a, b = c.b;
    if (![a.px_x, a.px_y, a.x, a.y, b.px_x, b.px_y, b.x, b.y].every(num)) return null;
    const dpx = b.px_x - a.px_x, dpy = b.px_y - a.px_y, dx = b.x - a.x, dy = b.y - a.y;
    let sx = Math.abs(dpx) > 20 && Math.abs(dx) > 100 ? dx / dpx : null;
    let sy = Math.abs(dpy) > 20 && Math.abs(dy) > 100 ? dy / dpy : null;
    if (sx != null && sx <= 0) sx = null;
    if (sy != null && sy <= 0) sy = null;
    if (sx == null && sy == null) return null;
    if (sx == null) sx = sy;
    if (sy == null) sy = sx;
    return { sx, sy, ox: a.x - a.px_x * sx, oy: a.y - a.px_y * sy };
  }

  // ------------------------------------------------------------------ conversão
  /**
   * leituras: [{ leitura, nome?, peDireito?, imagem?: {w,h} }] na ordem dos pavimentos (térreo primeiro).
   * opts: { nome, espessura }.
   * → { doc, planos, avisos: [{nivel:'erro'|'alerta'|'nota', pav, texto}], resumo }
   */
  function paraDoc(leituras, opts) {
    opts = opts || {};
    const avisos = [];
    const aviso = (nivel, pav, texto) => avisos.push({ nivel, pav, texto });
    const floors = [], walls = [], openings = [], roomSeeds = [], separators = [], stairs = [], furniture = [];
    const planos = {};
    let nivel = 0, lote = null;
    const origens = new Set();
    const pendentes = []; // vãos à espera do código do quadro de esquadrias

    arr(leituras).forEach((ent, fi) => {
      const L = (ent && ent.leitura) || {};
      const fid = 'f' + fi;
      const nome = txt(ent.nome, 60) || txt(L.pavimento, 60) || (fi === 0 ? 'Térreo' : fi + 'º Pavimento');
      const pav = nome;
      const ceiling = num(ent.peDireito) && ent.peDireito > 1800 ? ent.peDireito : num(L.pe_direito) && L.pe_direito > 1800 && L.pe_direito < 6000 ? L.pe_direito : 2800;
      const height = r1(ceiling + LAJE);
      floors.push({ id: fid, name: nome, short: fi === 0 ? 'T' : String(fi), level: nivel, height, ceiling: r1(ceiling) });
      nivel += height;
      origens.add(L.origem === 'lote' ? 'lote' : 'contorno');
      if (L.origem === 'lote' && L.lote && num(L.lote.largura) && num(L.lote.profundidade) && L.lote.largura > 1000 && L.lote.profundidade > 1000)
        lote = lote || { w: r1(L.lote.largura), h: r1(L.lote.profundidade) };

      // paredes
      const brutas = arr(L.paredes).filter((p) => p && txt(p.id, 40) && [p.x1, p.y1, p.x2, p.y2].every(num));
      if (brutas.length < arr(L.paredes).length) aviso('alerta', pav, arr(L.paredes).length - brutas.length + ' parede(s) da leitura sem coordenadas foram ignoradas.');
      const ids = new Set();
      const divs = arr(L.divisorias).filter((d) => d && [d.x1, d.y1, d.x2, d.y2].every(num)).map((d, i) => Object.assign({}, d, { id: '#d' + i, espessura: 0, tipo: 'divisoria' }));
      const todas = ajustaParedes(brutas.filter((p) => (ids.has(p.id) ? false : ids.add(p.id))).concat(divs));
      const ajust = todas.filter((p) => p.tipo !== 'divisoria');
      todas.filter((p) => p.tipo === 'divisoria').forEach((d, i) => separators.push({ id: fid + '_d' + (i + 1), floor: fid, a: { x: d.x1, y: d.y1 }, b: { x: d.x2, y: d.y2 } }));
      const mapa = new Map();
      ajust.forEach((p) => {
        const kind = KIND[p.tipo] || 'partition';
        const esp = num(p.espessura) && p.espessura >= 50 && p.espessura <= 600 ? r1(p.espessura) : num(opts.espessura) ? opts.espessura : 150;
        const w = { id: fid + '_' + txt(p.id, 30), floor: fid, a: { x: p.x1, y: p.y1 }, b: { x: p.x2, y: p.y2 }, thick: esp, height: ALTURA_FIXA[kind] || height, kind };
        walls.push(w);
        mapa.set(p.id, w);
      });
      if (!ajust.length) aviso('erro', pav, 'Nenhuma parede lida neste pavimento.');
      // pontas soltas (só de paredes da casa; muro e guarda-corpo podem terminar soltos)
      const fw = ajust.filter((p) => KIND[p.tipo] !== 'muro' && KIND[p.tipo] !== 'railing');
      fw.forEach((p) => {
        ['1', '2'].forEach((k) => {
          if (!pontaLigada(ajust, p, { x: p['x' + k], y: p['y' + k] }, 1)) aviso('nota', pav, 'A parede ' + p.id + ' termina solta em (' + fmt(p['x' + k]) + '; ' + fmt(p['y' + k]) + ') m.');
        });
      });

      // vãos
      arr(L.aberturas).forEach((o, oi) => {
        const w = mapa.get(o && o.parede);
        if (!w) return aviso('alerta', pav, 'Vão ' + (txt(o && o.codigo, 12) || oi + 1) + ' está numa parede que não foi lida (' + txt(o && o.parede, 20) + '): ignorado.');
        const comp = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
        let [type, style] = ESTILO[o.estilo] || (o.tipo === 'janela' ? ['window', 'slide2'] : ['door', 'swing']);
        if (o.tipo === 'janela' && type === 'door') [type, style] = ['window', 'slide2'];
        if (o.tipo !== 'janela' && type === 'window') [type, style] = ['door', o.tipo === 'portao' ? 'gate' : 'swing'];
        let width = num(o.largura) && o.largura > 200 ? r1(o.largura) : type === 'door' ? 800 : 1200;
        if (width > comp - 60) {
          aviso('alerta', pav, 'Vão de ' + fmt(width) + ' m maior que a parede ' + w.id.slice(fid.length + 1) + ': reduzido.');
          width = r1(Math.max(200, comp - 60));
        }
        const c0 = num(o.centro) ? o.centro : comp / 2;
        const t = Math.min(Math.max(c0, width / 2), comp - width / 2);
        if (Math.abs(t - c0) > 100) aviso('nota', pav, 'Vão ' + (txt(o.codigo, 12) || oi + 1) + ' passava da ponta da parede: ajustado.');
        const pd = PADRAO_VAO[style];
        const height = num(o.altura) && o.altura > 200 && o.altura < 4000 ? r1(o.altura) : pd[0];
        let sill = type === 'window' ? (num(o.peitoril) && o.peitoril >= 0 && o.peitoril < 3000 ? r1(o.peitoril) : pd[1]) : 0;
        const op = {
          id: fid + '_o' + (oi + 1), wall: w.id, code: '', type, t: r1(t), width, height, sill, style,
          hinge: o.dobradica === 'fim' ? 'end' : 'start', side: o.lado === 'esquerda' ? -1 : 1,
        };
        openings.push(op);
        pendentes.push({ op, chave: [type, style, width, height, sill].join('|'), sug: txt(o.codigo, 12) });
      });

      // ambientes
      arr(L.ambientes).forEach((a, ai) => {
        if (!a || !num(a.x) || !num(a.y)) return;
        const nomeA = txt(a.nome, 60) || 'Ambiente';
        roomSeeds.push({
          id: fid + '_r' + (ai + 1), floor: fid, name: nomeA, x: r1(a.x), y: r1(a.y),
          material: PISOS.indexOf(a.piso) >= 0 ? a.piso : pisoPorNome(nomeA, a.externo === true),
          planArea: num(a.area_m2) && a.area_m2 > 0 ? Math.round(a.area_m2 * 100) / 100 : null, outdoor: a.externo === true,
        });
      });
      if (!roomSeeds.some((r) => r.floor === fid)) aviso('alerta', pav, 'Nenhum ambiente identificado: os pisos não serão desenhados.');

      // escadas (o estúdio desenha a escada em U com o primeiro lance para a direita, na metade de baixo)
      arr(L.escadas).forEach((e, ei) => {
        if (!e || ![e.x0, e.y0, e.x1, e.y1].every(num)) return;
        const x0 = Math.min(e.x0, e.x1), x1 = Math.max(e.x0, e.x1), y0 = Math.min(e.y0, e.y1), y1 = Math.max(e.y0, e.y1);
        const length = x1 - x0, width = y1 - y0;
        if (e.tipo !== 'U' || length < width || width < 1200) {
          aviso('alerta', pav, 'Escada ' + (ei + 1) + ' (' + (e.tipo || '?') + ', ' + fmt(length) + ' × ' + fmt(width) + ' m) não representada: o estúdio só desenha escada em U com os lances na horizontal. Desenhe-a à mão no estúdio, se precisar.');
          return;
        }
        const n = Number.isInteger(e.degraus) && e.degraus >= 4 && e.degraus <= 40 ? e.degraus : Math.round(((length - width / 2) / 280) * 2);
        const lower = Math.max(1, Math.ceil(n / 2)), upper = Math.max(1, n - lower);
        const tread = r1(Math.min(320, Math.max(220, (length - width / 2) / Math.max(lower, upper))));
        stairs.push({ id: fid + '_s' + (ei + 1), floor: fid, x: r1(x0), y: r1(y0), length: r1(length), width: r1(width), tread, lowerCount: lower, upperCount: upper });
        if (e.sobe_para && e.sobe_para !== 'direita') aviso('nota', pav, 'Escada ' + (ei + 1) + ' desenhada com o primeiro lance para a direita (o desenho indica ' + e.sobe_para + ').');
      });

      // móveis
      arr(L.moveis).forEach((m, mi) => {
        if (!m || !MOVEIS[m.tipo] || !num(m.x) || !num(m.y)) return;
        const def = MOVEIS[m.tipo];
        const ok = (v) => num(v) && v >= 200 && v <= 8000;
        furniture.push({
          id: fid + '_m' + (mi + 1), floor: fid, type: m.tipo, x: r1(m.x), y: r1(m.y), rot: num(m.rot) ? (((Math.round(m.rot) % 360) + 360) % 360) : 0,
          w: ok(m.largura) ? r1(m.largura) : def[0], d: ok(m.profundidade) ? r1(m.profundidade) : def[1], h: def[2], elev: ELEV[m.tipo] || 0, color: null,
        });
      });

      const cal = calibra(L.calibracao);
      if (cal) {
        planos[fid] = Object.assign(cal, ent.imagem && num(ent.imagem.w) ? { w: ent.imagem.w, h: ent.imagem.h } : {});
        if (Math.abs(cal.sx - cal.sy) / Math.max(cal.sx, cal.sy) > 0.06) aviso('nota', pav, 'A escala horizontal e a vertical do desenho diferem (desenho fora de escala ou croqui): a imagem de fundo pode não coincidir com o modelo.');
      } else if (ent.imagem) aviso('nota', pav, 'Sem calibração da imagem: a sobreposição na conferência fica desligada.');
      arr(L.duvidas).forEach((d) => txt(d, 300) && aviso('nota', pav, 'Leitura: ' + txt(d, 300)));
    });

    codifica(pendentes);
    if (origens.size > 1) aviso('alerta', null, 'Os pavimentos foram lidos com origens diferentes (lote e contorno): confira o alinhamento entre eles no 3D.');

    // terreno: o lote desenhado; senão a construção com uma margem em volta (tudo deslocado para dentro do lote)
    const site = { lot: null, street: 'Rua', northDeg: 0, zones: [] };
    let dx = 0, dy = 0;
    const bb = caixa(walls);
    const eixos = caixa(walls, true);
    // muros de divisa têm o eixo sobre a divisa: confere o lote pelos eixos, com folga para a imprecisão da leitura
    if (lote && eixos && eixos.x0 >= -300 && eixos.y0 >= -300 && eixos.x1 <= lote.w + 300 && eixos.y1 <= lote.h + 300) site.lot = lote;
    else {
      if (lote) aviso('alerta', null, 'A construção não cabe no lote lido (' + fmt(lote.w) + ' × ' + fmt(lote.h) + ' m): usado o contorno com margem.');
      const b = bb || { x0: 0, y0: 0, x1: 10000, y1: 10000 };
      dx = MARGEM - b.x0;
      dy = MARGEM - b.y0;
      site.lot = { w: r1(b.x1 - b.x0 + 2 * MARGEM), h: r1(b.y1 - b.y0 + 2 * MARGEM) };
    }
    site.zones.push({ id: 'z_terreno', kind: 'grass', x: 0, y: 0, w: site.lot.w, h: site.lot.h });
    if (dx || dy) {
      const mv = (p) => ({ x: r1(p.x + dx), y: r1(p.y + dy) });
      walls.concat(separators).forEach((w) => ((w.a = mv(w.a)), (w.b = mv(w.b))));
      roomSeeds.concat(stairs, furniture).forEach((it) => Object.assign(it, mv(it)));
      Object.keys(planos).forEach((k) => ((planos[k].ox += dx), (planos[k].oy += dy)));
    }

    const doc = {
      version: 1,
      meta: { name: txt(opts.nome, 80) || 'Projeto da imagem', source: 'Leitura por IA de planta/croqui' },
      floors, walls, openings, roomSeeds, separators, stairs, furniture, measures: [], site,
    };
    const resumo = { pavimentos: floors.length, paredes: walls.length, divisorias: separators.length, aberturas: openings.length, ambientes: roomSeeds.length, escadas: stairs.length, moveis: furniture.length };
    return { doc, planos, avisos, resumo };
  }

  /**
   * Códigos do quadro de esquadrias: cada vão igual (tipo, estilo, medidas) tem um código. O código lido da planta vale
   * para o primeiro tipo de vão que o usa; um código repetido com outra medida ganha o próximo número livre.
   */
  function codifica(pend) {
    const valido = (c) => /^[A-Z]{1,3}\d{1,3}[A-Z]?$/.test(c);
    const reserva = new Map(); // código → chave
    pend.forEach((p) => valido(p.sug) && !reserva.has(p.sug) && reserva.set(p.sug, p.chave));
    const porChave = new Map();
    reserva.forEach((chave, c) => porChave.has(chave) || porChave.set(chave, c));
    const usados = new Set(reserva.keys());
    pend.forEach((p) => {
      if (!porChave.has(p.chave)) {
        const pref = p.op.type === 'door' ? 'P' : 'J';
        let n = 1;
        while (usados.has(pref + n)) n++;
        usados.add(pref + n);
        porChave.set(p.chave, pref + n);
      }
      p.op.code = porChave.get(p.chave);
    });
  }
  function pisoPorNome(nome, externo) {
    const n = sem(nome);
    if (/garag|abrigo/.test(n)) return 'concreto';
    if (externo || /quintal|varanda|sacada|terraco|area externa|churrasq|gourmet|piscina/.test(n)) return 'ceramicaExt';
    if (/banh|wc|lavabo|sanit|servico|lavand|cozinha|copa|despensa/.test(n)) return 'ceramica';
    if (/quarto|dorm|suite|closet|escrit/.test(n)) return 'madeira';
    return 'porcelanato';
  }
  function caixa(walls, soEixo) {
    if (!walls.length) return null;
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    walls.forEach((w) => {
      const h = soEixo ? 0 : w.thick / 2;
      b.x0 = Math.min(b.x0, w.a.x - h, w.b.x - h); b.x1 = Math.max(b.x1, w.a.x + h, w.b.x + h);
      b.y0 = Math.min(b.y0, w.a.y - h, w.b.y - h); b.y1 = Math.max(b.y1, w.a.y + h, w.b.y + h);
    });
    return b;
  }
  const fmt = (mm) => (mm / 1000).toFixed(2).replace('.', ',');

  /** Quadro de esquadrias do projeto (para o estúdio mostrar a descrição certa de cada código). */
  const NOME_ESTILO = {
    swing: 'Porta de giro, 1 folha', double: 'Porta de giro, 2 folhas', slide: 'Porta de correr, 1 folha', slide4: 'Porta de correr, 4 folhas',
    gate: 'Portão de abrir', gateSlide: 'Portão de correr', slide2: 'Janela de correr, 2 folhas', maxar: 'Janela máximo-ar',
    fixedMaxar: 'Janela fixa com máximo-ar', pivot: 'Janela pivotante',
  };
  function quadro(doc) {
    const q = {};
    arr(doc && doc.openings).forEach((o) => {
      if (!q[o.code]) q[o.code] = { type: o.type, width: o.width, height: o.height, sill: o.sill, style: o.style, desc: NOME_ESTILO[o.style] || (o.type === 'door' ? 'Porta' : 'Janela') };
    });
    return q;
  }

  /** Conferência com o núcleo do estúdio (DD.rooms): ambientes que não fecharam e área calculada × área escrita. */
  function conferir(doc, DD) {
    const out = [];
    if (!DD || !DD.rooms) return out;
    doc.floors.forEach((f) => {
      let rooms = [];
      try {
        rooms = DD.rooms.compute(doc, f.id);
      } catch (e) {
        out.push({ nivel: 'erro', pav: f.name, texto: 'Falha ao montar os ambientes: ' + (e && e.message) });
        return;
      }
      rooms.forEach((r) => {
        if (r.open) out.push({ nivel: 'alerta', pav: f.name, texto: r.name + ': o ambiente não fechou (há fresta entre paredes ou falta parede). O piso dele não é desenhado.' });
        else if (r.planArea) {
          const dif = (r.area - r.planArea) / r.planArea;
          if (Math.abs(dif) > 0.05) out.push({ nivel: 'alerta', pav: f.name, texto: r.name + ': área do modelo ' + r.area.toFixed(2).replace('.', ',') + ' m² × ' + r.planArea.toFixed(2).replace('.', ',') + ' m² escritos na planta (' + (dif > 0 ? '+' : '') + Math.round(dif * 100) + '%).' });
        }
        if (r.seedIds && r.seedIds.length > 1) out.push({ nivel: 'nota', pav: f.name, texto: 'Ambientes ' + r.name + ' ficaram juntos (sem parede entre eles).' });
      });
    });
    return out;
  }

  /** Tamanho em que a API processa a imagem (modelos de alta resolução: lado ≤ 2576 px, ≤ 4784 blocos de 28 px). */
  function tamanhoParaIA(width, height, maxEdge, maxTokens) {
    maxEdge = maxEdge || 2576;
    maxTokens = maxTokens || 4784;
    const fits = (w, h) => Math.ceil(w / 28) * 28 <= maxEdge && Math.ceil(h / 28) * 28 <= maxEdge && Math.ceil(w / 28) * Math.ceil(h / 28) <= maxTokens;
    if (fits(width, height)) return [width, height];
    if (height > width) {
      const t = tamanhoParaIA(height, width, maxEdge, maxTokens);
      return [t[1], t[0]];
    }
    const aspect = width / height;
    let lo = 1, hi = width;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (fits(mid, Math.max(roundHalfEven(mid / aspect), 1))) lo = mid;
      else hi = mid;
    }
    return [lo, Math.max(roundHalfEven(lo / aspect), 1)];
  }
  function roundHalfEven(v) {
    const f = Math.floor(v), d = v - f;
    if (d > 0.5) return f + 1;
    if (d < 0.5) return f;
    return f % 2 === 0 ? f : f + 1;
  }

  // ------------------------------------------------------------------ biblioteca (navegador)
  const K = { lista: 'dd.planta.lista.v1', projeto: (id) => 'dd.planta.projeto.' + id, original: (id) => 'dd.planta.original.' + id, planos: (id) => 'dd.planta.planos.' + id };
  const ls = () => (typeof localStorage !== 'undefined' ? localStorage : null);
  const leJSON = (k) => {
    try {
      return JSON.parse((ls() && ls().getItem(k)) || 'null');
    } catch (e) {
      return null;
    }
  };
  const biblioteca = {
    listar() {
      const l = leJSON(K.lista);
      return Array.isArray(l) ? l : [];
    },
    /** Guarda um projeto novo (doc gerado + calibração das imagens). → id */
    criar(doc, planos) {
      const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const agora = new Date().toISOString();
      ls().setItem(K.projeto(id), JSON.stringify({ savedAt: agora, doc }));
      ls().setItem(K.original(id), JSON.stringify(doc));
      ls().setItem(K.planos(id), JSON.stringify(planos || {}));
      const lista = biblioteca.listar().filter((p) => p.id !== id);
      lista.unshift({ id, nome: doc.meta.name, criado: agora, atualizado: agora, pavimentos: doc.floors.length });
      ls().setItem(K.lista, JSON.stringify(lista));
      return id;
    },
    ler(id) {
      const p = leJSON(K.projeto(id));
      return p && p.doc ? { doc: p.doc, savedAt: p.savedAt, original: leJSON(K.original(id)), planos: leJSON(K.planos(id)) || {} } : null;
    },
    renomear(id, nome) {
      const lista = biblioteca.listar();
      const it = lista.find((p) => p.id === id);
      if (it) it.nome = txt(nome, 80) || it.nome;
      ls().setItem(K.lista, JSON.stringify(lista));
    },
    apagar(id) {
      // .backup: cópia que o estúdio guarda antes de importar/restaurar (40-ui.js, DD.persist.key + '.backup')
      [K.projeto(id), K.projeto(id) + '.backup', K.original(id), K.planos(id)].forEach((k) => ls().removeItem(k));
      ls().setItem(K.lista, JSON.stringify(biblioteca.listar().filter((p) => p.id !== id)));
      return imagens.apagarProjeto(id);
    },
  };
  const imagens = {
    _db: null,
    abrir() {
      if (imagens._db) return imagens._db;
      imagens._db = new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') return reject(new Error('sem IndexedDB'));
        const rq = indexedDB.open('dd-planta', 1);
        rq.onupgradeneeded = () => rq.result.createObjectStore('imagens');
        rq.onsuccess = () => resolve(rq.result);
        rq.onerror = () => reject(rq.error);
      });
      return imagens._db;
    },
    _tx(modo, fn) {
      return imagens.abrir().then(
        (db) =>
          new Promise((resolve, reject) => {
            const tx = db.transaction('imagens', modo);
            const r = fn(tx.objectStore('imagens'));
            tx.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
            tx.onerror = () => reject(tx.error);
          })
      );
    },
    salvar: (id, fid, blob) => imagens._tx('readwrite', (st) => st.put(blob, id + ':' + fid)),
    ler: (id, fid) => imagens._tx('readonly', (st) => st.get(id + ':' + fid)),
    apagarProjeto: (id) => imagens._tx('readwrite', (st) => st.delete(IDBKeyRange.bound(id + ':', id + ':\uffff'))).catch(() => undefined),
  };

  const API = { paraDoc, ajustaParedes, calibra, conferir, quadro, tamanhoParaIA, pisoPorNome, biblioteca, imagens, MOVEIS, PISOS, ESTILO, CHAVES: K };
  root.PlantaIA = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
