// ===== planta-mobilia.js — mobília automática dos ambientes lidos de uma planta/croqui =====
// Quando a leitura não traz móveis, cada ambiente recebe o mobiliário típico pelo nome (quarto, sala, cozinha,
// banheiro, serviço, escritório, garagem, varanda…), no mesmo catálogo e padrão do estúdio da obra: encostado nas
// paredes (costas para a parede, CONTRACT.md §1), longe do giro das portas e, para móveis altos, fora das janelas.
// Tudo continua editável no estúdio. Usado por planta-ia.html e pelos testes (node tools/test-planta-ia.js).
(function (root) {
  'use strict';

  // medidas do catálogo (src/11-catalog.js): [largura, profundidade, altura] — test-planta-ia confere
  const T = {
    sofa3: [2100, 900, 850], sofa2: [1600, 880, 850], armchair: [800, 820, 900], coffeeTable: [1100, 600, 400],
    tvUnit: [1800, 450, 1350], bookshelf: [1200, 350, 2000], dining4: [1200, 1600, 750], dining6: [1800, 1700, 750],
    sideboard: [1600, 450, 800], bedQueen: [1600, 2100, 1050], bedDouble: [1400, 1950, 1000], bedSingle: [900, 1950, 900],
    nightstand: [450, 400, 550], wardrobe: [2000, 600, 2300], desk: [1200, 600, 750], officeChair: [620, 620, 1000],
    closetIsland: [1200, 600, 900], kitchenSink: [2000, 600, 900], counter: [1000, 600, 900], stove: [760, 650, 900],
    fridge: [700, 750, 1850], washer: [600, 650, 850], tanque: [600, 550, 900], shelves: [900, 400, 1800],
    toilet: [380, 650, 780], basin: [800, 460, 850], shower: [900, 900, 2000], car: [1850, 4600, 1650], bbq: [900, 600, 2400],
    outdoorTable: [1800, 1800, 2300], outdoorSofa: [1800, 800, 700], lounger: [700, 1900, 400], rug: [2000, 1400, 10],
    plant: [550, 550, 1300],
  };
  const LADOS = ['top', 'right', 'bottom', 'left'];
  const ROT = { top: 0, right: 90, bottom: 180, left: 270 };
  const OPOSTO = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
  const FOLGA = 15; // mm entre o móvel e a face da parede

  const sem = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const sobrepoe = (a, b, m) => a.x0 < b.x1 - (m || 0) && b.x0 < a.x1 - (m || 0) && a.y0 < b.y1 - (m || 0) && b.y0 < a.y1 - (m || 0);
  const dentro = (a, R) => a.x0 >= R.x0 - 1 && a.y0 >= R.y0 - 1 && a.x1 <= R.x1 + 1 && a.y1 <= R.y1 + 1;

  /** Qual mobília um ambiente recebe, pelo nome (e pelo tamanho). */
  function tipoDeAmbiente(nome, externo, area) {
    const n = sem(nome);
    if (/circul|corredor|hall|escada|passag|deposito|shaft|poco|vazio|jardim|area tecnica/.test(n)) return null;
    if (/garag|abrigo|vaga/.test(n)) return 'garagem';
    if (/gourmet|churrasq|espaco gourmet/.test(n)) return 'gourmet';
    if (/varanda|sacada|terraco|deck|area externa|quintal|piscina/.test(n) || externo) return 'varanda';
    if (/lavabo|^lav\b|^lav\./.test(n)) return 'lavabo';
    if (/banh|wc|bwc|sanit|toalete/.test(n) || (/suite/.test(n) && area > 0 && area < 6)) return 'banheiro';
    if (/servico|lavand|tanque/.test(n)) return 'servico';
    if (/closet/.test(n)) return 'closet';
    if (/escrit|estudo|office|biblio/.test(n)) return 'escritorio';
    if (/cozinha|copa|kitchen/.test(n)) return 'cozinha';
    if (/jantar/.test(n) && !/estar|sala de tv|living/.test(n)) return 'jantar';
    if (/sala|estar|living|tv|home/.test(n)) return 'sala';
    if (/despensa|^desp\b/.test(n)) return 'despensa';
    if (/master|casal|principal/.test(n)) return 'quartoCasal';
    if (/quarto|dorm|suite/.test(n)) return 'quarto';
    return null;
  }

  // ------------------------------------------------------------------ geometria do ambiente
  /** Maior retângulo alinhado aos eixos dentro do polígono do ambiente (ambientes em L: o corpo principal). */
  function maiorRetangulo(poly) {
    if (!poly || poly.length < 3) return null;
    const xs = [...new Set(poly.map((p) => Math.round(p.x)))].sort((a, b) => a - b);
    const ys = [...new Set(poly.map((p) => Math.round(p.y)))].sort((a, b) => a - b);
    if (xs.length > 40 || ys.length > 40) return null;
    const arestas = poly.map((p, i) => [p, poly[(i + 1) % poly.length]]);
    const pip = (x, y) => {
      let c = false;
      arestas.forEach(([a, b]) => {
        if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
      });
      return c;
    };
    let best = null, bestA = 0;
    for (let i = 0; i < xs.length; i++)
      for (let j = i + 1; j < xs.length; j++)
        for (let k = 0; k < ys.length; k++)
          for (let l = k + 1; l < ys.length; l++) {
            const x0 = xs[i], x1 = xs[j], y0 = ys[k], y1 = ys[l];
            const area = (x1 - x0) * (y1 - y0);
            if (area <= bestA || x1 - x0 < 600 || y1 - y0 < 600) continue;
            if (!pip((x0 + x1) / 2, (y0 + y1) / 2)) continue;
            const corta = arestas.some(([a, b]) => {
              if (Math.abs(a.x - b.x) < 1) {
                const lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y);
                return a.x > x0 + 1 && a.x < x1 - 1 && lo < y1 - 1 && hi > y0 + 1;
              }
              if (Math.abs(a.y - b.y) < 1) {
                const lo = Math.min(a.x, b.x), hi = Math.max(a.x, b.x);
                return a.y > y0 + 1 && a.y < y1 - 1 && lo < x1 - 1 && hi > x0 + 1;
              }
              return true; // aresta inclinada: não arrisca
            });
            if (!corta) (bestA = area), (best = { x0, y0, x1, y1 });
          }
    return best;
  }

  /** Portas e janelas que ficam nos lados do retângulo do ambiente: { lado, a, b, tipo, peitoril, giro } (a..b ao longo do lado). */
  function vaosDoAmbiente(doc, floorId, R) {
    const out = [];
    const paredes = new Map(doc.walls.filter((w) => w.floor === floorId).map((w) => [w.id, w]));
    (doc.openings || []).forEach((o) => {
      const w = paredes.get(o.wall);
      if (!w) return;
      const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
      if (L < 1) return;
      const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
      const c = { x: w.a.x + ux * o.t, y: w.a.y + uy * o.t };
      const meio = (w.thick || 150) / 2 + 120;
      const horiz = Math.abs(uy) < 0.05, vert = Math.abs(ux) < 0.05;
      const tipo = o.type === 'window' ? 'janela' : 'porta';
      const giro = o.type !== 'window' && /swing|double|gate/.test(o.style || '');
      if (horiz) {
        const a = c.x - o.width / 2, b = c.x + o.width / 2;
        if (b <= R.x0 || a >= R.x1) return;
        if (Math.abs(c.y - R.y0) <= meio) out.push({ lado: 'top', a, b, tipo, peitoril: o.sill || 0, giro });
        else if (Math.abs(c.y - R.y1) <= meio) out.push({ lado: 'bottom', a, b, tipo, peitoril: o.sill || 0, giro });
      } else if (vert) {
        const a = c.y - o.width / 2, b = c.y + o.width / 2;
        if (b <= R.y0 || a >= R.y1) return;
        if (Math.abs(c.x - R.x0) <= meio) out.push({ lado: 'left', a, b, tipo, peitoril: o.sill || 0, giro });
        else if (Math.abs(c.x - R.x1) <= meio) out.push({ lado: 'right', a, b, tipo, peitoril: o.sill || 0, giro });
      }
    });
    return out;
  }

  /** Faixa livre na frente de um vão (giro da porta, passagem) como caixa dentro do ambiente. */
  function caixaNoLado(R, lado, a, b, prof) {
    if (lado === 'top') return { x0: a, x1: b, y0: R.y0, y1: R.y0 + prof };
    if (lado === 'bottom') return { x0: a, x1: b, y0: R.y1 - prof, y1: R.y1 };
    if (lado === 'left') return { x0: R.x0, x1: R.x0 + prof, y0: a, y1: b };
    return { x0: R.x1 - prof, x1: R.x1, y0: a, y1: b };
  }
  const comprimento = (R, lado) => (lado === 'top' || lado === 'bottom' ? R.x1 - R.x0 : R.y1 - R.y0);
  const inicio = (R, lado) => (lado === 'top' || lado === 'bottom' ? R.x0 : R.y0);

  // ------------------------------------------------------------------ colocação
  /**
   * Um ambiente em montagem: retângulo útil R, vãos, áreas proibidas e móveis já postos.
   * coloca(spec) procura, em todos os lados e posições (passo de 50 mm), o lugar válido de menor custo.
   */
  function Ambiente(R, vaos) {
    const proib = []; // caixas onde nada entra (giro de porta, passagem)
    vaos.forEach((v) => {
      if (v.tipo !== 'porta') return;
      const largura = v.b - v.a;
      proib.push(caixaNoLado(R, v.lado, v.a - 80, v.b + 80, v.giro ? Math.min(largura + 150, 1100) : 750));
    });
    const corpos = [], frentes = [];
    const itens = [];

    function caixaEncostada(lado, u, w, d) {
      const R2 = { x0: R.x0 + FOLGA, y0: R.y0 + FOLGA, x1: R.x1 - FOLGA, y1: R.y1 - FOLGA };
      const box = caixaNoLado(R2, lado, u - w / 2, u + w / 2, d);
      let cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
      return { box, cx, cy };
    }
    function frenteDe(lado, box, prof) {
      if (!prof) return null;
      if (lado === 'top') return { x0: box.x0, x1: box.x1, y0: box.y1, y1: box.y1 + prof };
      if (lado === 'bottom') return { x0: box.x0, x1: box.x1, y0: box.y0 - prof, y1: box.y0 };
      if (lado === 'left') return { x0: box.x1, x1: box.x1 + prof, y0: box.y0, y1: box.y1 };
      return { x0: box.x0 - prof, x1: box.x0, y0: box.y0, y1: box.y1 };
    }
    function livre(box, frente, plano) {
      if (!dentro(box, R)) return false;
      if (plano) return true;
      if (proib.some((p) => sobrepoe(box, p))) return false;
      if (corpos.some((c) => sobrepoe(box, c, 1)) || frentes.some((f) => sobrepoe(box, f, 1))) return false;
      if (frente) {
        if (!dentro(frente, R)) return false;
        if (corpos.some((c) => sobrepoe(frente, c, 1))) return false;
      }
      return true;
    }
    function janelaAtras(lado, box, h) {
      const a = lado === 'top' || lado === 'bottom' ? box.x0 : box.y0, b = lado === 'top' || lado === 'bottom' ? box.x1 : box.y1;
      return vaos.some((v) => v.tipo === 'janela' && v.lado === lado && v.a < b - 20 && v.b > a + 20 && v.peitoril < h);
    }
    function poe(tipo, cx, cy, rot, w, d, lado, box, frente, plano) {
      const it = { type: tipo, x: Math.round(cx), y: Math.round(cy), rot, w: Math.round(w), d: Math.round(d), lado, box };
      if (!plano) {
        corpos.push(box);
        if (frente) frentes.push(frente);
      }
      itens.push(it);
      return it;
    }

    /**
     * spec: { tipo, w?, d?, wMin?, frente? (mm livres na frente), lados?, custo?(lado,u,box,w) , alto? (evita janela) }
     */
    function coloca(spec) {
      const def = T[spec.tipo];
      if (!def) return null;
      const d = spec.d || def[1];
      const h = def[2];
      const larguras = [];
      for (let w = spec.w || def[0]; w >= (spec.wMin || spec.w || def[0]) - 1; w -= 100) larguras.push(w);
      let best = null;
      larguras.forEach((w, wi) => {
        (spec.lados || LADOS).forEach((lado) => {
          const L = comprimento(R, lado) - 2 * FOLGA;
          if (L < w) return;
          const s0 = inicio(R, lado) + FOLGA;
          for (let u = s0 + w / 2; u <= s0 + L - w / 2 + 0.5; u += 50) {
            const { box, cx, cy } = caixaEncostada(lado, u, w, d);
            const frente = frenteDe(lado, box, spec.frente || 0);
            if (!livre(box, frente)) continue;
            let custo = wi * 400; // prefere a largura padrão
            if (janelaAtras(lado, box, h)) custo += spec.alto === false ? 0 : 3000;
            if (spec.custo) custo += spec.custo(lado, u, box, w);
            if (!best || custo < best.custo - 1e-6) best = { custo, lado, u, w, box, cx, cy, frente };
          }
          // última posição exata (encostada no canto do fim)
        });
      });
      if (!best) return null;
      return poe(spec.tipo, best.cx, best.cy, ROT[best.lado], best.w, d, best.lado, best.box, best.frente);
    }
    /** Móvel solto (mesa, tapete, cadeira) com centro dado; confere o espaço livre. */
    function solto(tipo, cx, cy, rot, w, d, opts) {
      opts = opts || {};
      const def = T[tipo];
      w = w || def[0];
      d = d || def[1];
      const giro = rot === 90 || rot === 270;
      const bw = giro ? d : w, bd = giro ? w : d;
      const box = { x0: cx - bw / 2, x1: cx + bw / 2, y0: cy - bd / 2, y1: cy + bd / 2 };
      const folga = opts.folga || 0;
      const area = { x0: box.x0 - folga, x1: box.x1 + folga, y0: box.y0 - folga, y1: box.y1 + folga };
      if (!opts.forca && !livre(opts.plano ? box : area, null, opts.plano)) return null;
      if (opts.forca && !dentro(box, R)) return null;
      return poe(tipo, cx, cy, rot, w, d, null, opts.plano ? box : area, null, opts.plano);
    }
    /** Procura o centro livre mais perto do centro do ambiente para um móvel solto. */
    function soltoNoMeio(tipo, rot, opts) {
      const def = T[tipo];
      const mx = (R.x0 + R.x1) / 2, my = (R.y0 + R.y1) / 2;
      let best = null;
      for (let x = R.x0; x <= R.x1; x += 100)
        for (let y = R.y0; y <= R.y1; y += 100) {
          const giro = rot === 90 || rot === 270;
          const bw = (giro ? def[1] : def[0]) + 2 * (opts.folga || 0), bd = (giro ? def[0] : def[1]) + 2 * (opts.folga || 0);
          const box = { x0: x - bw / 2, x1: x + bw / 2, y0: y - bd / 2, y1: y + bd / 2 };
          if (!livre(box)) continue;
          const c = Math.hypot(x - (opts.alvo ? opts.alvo.x : mx), y - (opts.alvo ? opts.alvo.y : my));
          if (!best || c < best.c) best = { c, x, y };
        }
      return best ? solto(tipo, best.x, best.y, rot, def[0], def[1], opts) : null;
    }
    return { R, vaos, coloca, solto, soltoNoMeio, itens, proib };
  }

  // custo: preferências usadas pelas receitas
  const noMeio = (R) => (lado, u) => Math.abs(u - (inicio(R, lado) + comprimento(R, lado) / 2)) * 0.5;
  const noCanto = (R) => (lado, u, box, w) => {
    const s0 = inicio(R, lado) + FOLGA, s1 = inicio(R, lado) + comprimento(R, lado) - FOLGA;
    return Math.min(u - w / 2 - s0, s1 - (u + w / 2)) * 0.6;
  };
  const ladoLongo = (R) => (lado) => (comprimento(R, lado) >= comprimento(R, OPOSTO[lado === 'top' || lado === 'bottom' ? 'left' : 'top']) ? 0 : 400);
  const semPorta = (amb) => (lado) => (amb.vaos.some((v) => v.lado === lado && v.tipo === 'porta') ? 600 : 0);
  const comJanela = (amb) => (lado) => (amb.vaos.some((v) => v.lado === lado && v.tipo === 'janela') ? 0 : 500);
  const soma = (...fs) => (...a) => fs.reduce((s, f) => s + f(...a), 0);
  const junto = (ref) => (lado, u, box) => {
    if (!ref || lado !== ref.lado) return 5000;
    const gap = lado === 'top' || lado === 'bottom' ? Math.max(box.x0 - ref.box.x1, ref.box.x0 - box.x1) : Math.max(box.y0 - ref.box.y1, ref.box.y0 - box.y1);
    return Math.abs(gap) * 3;
  };
  /** posição ao longo do lado do móvel ref, para ficar defronte dele no lado oposto */
  const defronte = (ref) => (lado, u) => {
    if (!ref || lado !== OPOSTO[ref.lado]) return 4000;
    const uref = ref.lado === 'top' || ref.lado === 'bottom' ? ref.x : ref.y;
    return Math.abs(u - uref);
  };
  const outroLado = (ref) => (lado) => (ref && lado === ref.lado ? 1500 : 0);

  // ------------------------------------------------------------------ receitas por tipo de ambiente
  const RECEITAS = {
    quartoCasal(a) {
      const R = a.R, menor = Math.min(R.x1 - R.x0, R.y1 - R.y0);
      const cama = menor >= 3000 ? 'bedQueen' : 'bedDouble';
      const cw = T[cama][0];
      // a cama com os dois criados: reserva 2×450 nos lados
      const conj = a.coloca({ tipo: cama, w: cw + 900, frente: 600, custo: soma(noMeio(R), semPorta(a), ladoLongo(R)) }) ||
        a.coloca({ tipo: 'bedDouble', w: 1400, frente: 500, custo: soma(noMeio(R), semPorta(a)) });
      if (!conj) return;
      separaConjunto(a, conj, cama);
      a.coloca({ tipo: 'wardrobe', wMin: 1200, frente: 550, custo: soma(outroLado(conj), noCanto(R)) });
    },
    quarto(a) {
      const R = a.R, menor = Math.min(R.x1 - R.x0, R.y1 - R.y0), area = ((R.x1 - R.x0) * (R.y1 - R.y0)) / 1e6;
      if (area >= 10.5 && menor >= 2900) return RECEITAS.quartoCasal(a);
      const cama = a.coloca({ tipo: 'bedSingle', frente: 500, lados: null, custo: soma(noCanto(R), semPorta(a)) });
      if (cama) {
        // criado ao lado da cabeceira
        a.coloca({ tipo: 'nightstand', alto: false, custo: junto(cama) });
      }
      a.coloca({ tipo: 'wardrobe', wMin: 1000, frente: 550, custo: soma(outroLado(cama), noCanto(R)) });
      if (area >= 8) a.coloca({ tipo: 'desk', wMin: 900, frente: 650, alto: false, custo: comJanela(a) });
    },
    sala(a) {
      const R = a.R, area = ((R.x1 - R.x0) * (R.y1 - R.y0)) / 1e6;
      const sofa = a.coloca({ tipo: 'sofa3', frente: 1500, alto: false, custo: soma(noMeio(R), semPorta(a), ladoLongo(R)) }) ||
        a.coloca({ tipo: 'sofa2', frente: 1200, alto: false, custo: soma(noMeio(R), semPorta(a)) });
      let tv = null;
      if (sofa) tv = a.coloca({ tipo: 'tvUnit', wMin: 1200, frente: 300, custo: defronte(sofa) });
      if (sofa && tv) {
        const mx = (sofa.x + tv.x) / 2, my = (sofa.y + tv.y) / 2;
        a.solto('rug', mx, my, sofa.rot, Math.min(2400, T.rug[0]), 1600, { plano: true });
        a.solto('coffeeTable', mx, my, sofa.rot, null, null, { forca: true });
      }
      if (area >= 22 || /jantar/.test(a.nome)) a.soltoNoMeio(area >= 30 ? 'dining6' : 'dining4', 0, { folga: 150, alvo: longeDe(R, sofa) });
    },
    jantar(a) {
      const R = a.R, area = ((R.x1 - R.x0) * (R.y1 - R.y0)) / 1e6;
      a.soltoNoMeio(area >= 14 ? 'dining6' : 'dining4', (R.x1 - R.x0) > (R.y1 - R.y0) ? 90 : 0, { folga: 150 });
      a.coloca({ tipo: 'sideboard', wMin: 1000, frente: 400, alto: false, custo: semPorta(a) });
    },
    cozinha(a) {
      const R = a.R, area = ((R.x1 - R.x0) * (R.y1 - R.y0)) / 1e6;
      const pia = a.coloca({ tipo: 'kitchenSink', wMin: 1200, frente: 800, alto: false, custo: soma(comJanela(a), noCanto(R)) });
      const fogao = a.coloca({ tipo: 'stove', frente: 800, alto: false, custo: junto(pia) });
      a.coloca({ tipo: 'counter', wMin: 600, frente: 800, alto: false, custo: junto(fogao || pia) });
      a.coloca({ tipo: 'fridge', frente: 800, custo: noCanto(R) });
      if (area >= 9) a.soltoNoMeio('dining4', (R.x1 - R.x0) > (R.y1 - R.y0) ? 90 : 0, { folga: 200 });
    },
    banheiro(a) {
      const R = a.R, area = ((R.x1 - R.x0) * (R.y1 - R.y0)) / 1e6;
      if (area >= 2.2) a.coloca({ tipo: 'shower', w: 900, d: 900, alto: false, custo: noCanto(R) });
      a.coloca({ tipo: 'toilet', frente: 500, alto: false, custo: noCanto(R) });
      a.coloca({ tipo: 'basin', wMin: 500, frente: 500, alto: false, custo: noMeio(R) });
    },
    lavabo(a) {
      const R = a.R;
      a.coloca({ tipo: 'toilet', frente: 450, alto: false, custo: noCanto(R) });
      a.coloca({ tipo: 'basin', wMin: 450, frente: 450, alto: false, custo: noMeio(R) });
    },
    servico(a) {
      const R = a.R;
      const tq = a.coloca({ tipo: 'tanque', frente: 600, alto: false, custo: noCanto(R) });
      a.coloca({ tipo: 'washer', frente: 600, alto: false, custo: junto(tq) });
    },
    closet(a) {
      const R = a.R, area = ((R.x1 - R.x0) * (R.y1 - R.y0)) / 1e6;
      const g1 = a.coloca({ tipo: 'wardrobe', wMin: 1000, frente: 600, custo: ladoLongo(R) });
      a.coloca({ tipo: 'wardrobe', wMin: 1000, frente: 600, custo: outroLado(g1) });
      if (area >= 9) a.soltoNoMeio('closetIsland', 0, { folga: 700 });
    },
    escritorio(a) {
      const R = a.R;
      const mesa = a.coloca({ tipo: 'desk', wMin: 900, frente: 800, alto: false, custo: soma(comJanela(a), noMeio(R)) });
      if (mesa) cadeiraNaMesa(a, mesa);
      a.coloca({ tipo: 'bookshelf', wMin: 800, frente: 500, custo: outroLado(mesa) });
    },
    despensa(a) {
      a.coloca({ tipo: 'shelves', wMin: 600, frente: 500, custo: ladoLongo(a.R) });
    },
    garagem(a) {
      const R = a.R, lx = R.x1 - R.x0, ly = R.y1 - R.y0;
      const ao = ly >= lx; // carro no sentido do lado maior
      const cw = T.car[0], cd = T.car[1];
      const larg = ao ? lx : ly, comp = ao ? ly : lx;
      if (larg < cw + 300 || comp < 3900) return;
      const cdx = Math.min(cd, comp - 150); // garagem curta: carro compacto
      const n = Math.max(1, Math.min(3, Math.floor((larg - 300) / (cw + 700))));
      for (let i = 0; i < n; i++) {
        const pos = (ao ? R.x0 : R.y0) + (larg / n) * (i + 0.5);
        const cx = ao ? pos : (R.x0 + R.x1) / 2, cy = ao ? (R.y0 + R.y1) / 2 : pos;
        a.solto('car', cx, cy, ao ? frenteCarro(a, 'v') : frenteCarro(a, 'h'), cw, cdx, { forca: true });
      }
    },
    gourmet(a) {
      const R = a.R;
      const ch = a.coloca({ tipo: 'bbq', frente: 900, custo: soma(noCanto(R), semPorta(a)) });
      a.coloca({ tipo: 'counter', w: 1500, wMin: 800, frente: 800, alto: false, custo: junto(ch) });
      a.soltoNoMeio('dining6', (R.x1 - R.x0) > (R.y1 - R.y0) ? 90 : 0, { folga: 150 });
    },
    varanda(a) {
      const R = a.R, menor = Math.min(R.x1 - R.x0, R.y1 - R.y0);
      if (menor >= 2200) a.soltoNoMeio('outdoorTable', 0, { folga: 100 });
      else if (menor >= 1300) a.coloca({ tipo: 'outdoorSofa', wMin: 1200, frente: 400, alto: false, custo: soma(noMeio(R), semPorta(a)) });
      a.coloca({ tipo: 'plant', alto: false, custo: noCanto(R) });
    },
  };

  /** A cama foi posta com a largura do conjunto (cama + 2 criados): separa em três móveis. */
  function separaConjunto(a, conj, cama) {
    const i = a.itens.indexOf(conj);
    a.itens.splice(i, 1);
    const cw = T[cama][0], cd = T[cama][1];
    const L = conj.lado, horiz = L === 'top' || L === 'bottom';
    const sinal = L === 'top' || L === 'left' ? 1 : -1; // para dentro do ambiente
    const costas = horiz ? (L === 'top' ? conj.box.y0 : conj.box.y1) : L === 'left' ? conj.box.x0 : conj.box.x1;
    const u = horiz ? conj.x : conj.y;
    const mk = (tipo, uu, w, d) => {
      const c = costas + (sinal * d) / 2;
      const it = { type: tipo, x: Math.round(horiz ? uu : c), y: Math.round(horiz ? c : uu), rot: conj.rot, w, d, lado: L, box: null };
      a.itens.push(it);
      return it;
    };
    mk(cama, u, cw, cd);
    const off = cw / 2 + 40 + T.nightstand[0] / 2;
    mk('nightstand', u - off, T.nightstand[0], T.nightstand[1]);
    mk('nightstand', u + off, T.nightstand[0], T.nightstand[1]);
  }
  function cadeiraNaMesa(a, mesa) {
    const L = mesa.lado, d = T.desk[1];
    const dist = d / 2 + 250;
    const dx = L === 'left' ? dist : L === 'right' ? -dist : 0, dy = L === 'top' ? dist : L === 'bottom' ? -dist : 0;
    a.itens.push({ type: 'officeChair', x: mesa.x + dx, y: mesa.y + dy, rot: (mesa.rot + 180) % 360, w: T.officeChair[0], d: T.officeChair[1], lado: null, box: null });
  }
  function longeDe(R, it) {
    if (!it) return null;
    const mx = (R.x0 + R.x1) / 2, my = (R.y0 + R.y1) / 2;
    return { x: 2 * mx - it.x, y: 2 * my - it.y };
  }
  /** Frente do carro virada para o portão/abertura maior da garagem (rot 0 = frente para baixo). */
  function frenteCarro(a, eixo) {
    const R = a.R;
    let best = null;
    a.vaos.forEach((v) => {
      const largura = v.b - v.a;
      if (v.tipo !== 'porta' || (best && best.largura >= largura)) return;
      best = { lado: v.lado, largura };
    });
    if (eixo === 'v') return best && best.lado === 'top' ? 180 : 0;
    return best && best.lado === 'left' ? 90 : 270;
  }

  /**
   * Põe a mobília típica nos ambientes que ainda não têm móveis. Muda doc.furniture (cópia) e devolve
   * { doc, colocados, ambientes: [{ nome, tipo, n }] }.  DD = núcleo do estúdio (DD.rooms.compute).
   */
  function mobiliar(doc, DD, opts) {
    opts = opts || {};
    const out = Object.assign({}, doc, { furniture: (doc.furniture || []).slice() });
    const relato = [];
    let seq = 0;
    (doc.floors || []).forEach((f) => {
      let rooms = [];
      try {
        rooms = DD.rooms.compute(doc, f.id);
      } catch (e) {
        return;
      }
      rooms.forEach((room) => {
        if (room.open || !room.outer) return;
        const seed = (doc.roomSeeds || []).find((s) => room.seedIds && room.seedIds[0] === s.id);
        const tipo = tipoDeAmbiente(room.name, room.outdoor || (seed && seed.outdoor), room.area);
        if (!tipo || !RECEITAS[tipo]) return;
        const bb = room.bbox;
        const jaTem = out.furniture.some((m) => m.floor === f.id && m.x > bb.minX && m.x < bb.maxX && m.y > bb.minY && m.y < bb.maxY && pontoNoPoligono(m, room.outer));
        if (jaTem) return;
        const R = maiorRetangulo(room.outer);
        if (!R || R.x1 - R.x0 < 900 || R.y1 - R.y0 < 900) return;
        const amb = Ambiente(R, vaosDoAmbiente(doc, f.id, R));
        amb.nome = sem(room.name);
        try {
          RECEITAS[tipo](amb);
        } catch (e) {
          return;
        }
        amb.itens.forEach((it) => {
          const def = T[it.type];
          out.furniture.push({
            id: f.id + '_a' + ++seq, floor: f.id, type: it.type, x: Math.round(it.x), y: Math.round(it.y), rot: it.rot || 0,
            w: Math.round(it.w || def[0]), d: Math.round(it.d || def[1]), h: def[2], elev: 0, color: null,
          });
        });
        relato.push({ nome: room.name, tipo, n: amb.itens.length });
      });
    });
    return { doc: out, colocados: seq, ambientes: relato };
  }
  function pontoNoPoligono(p, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  }

  const API = { mobiliar, tipoDeAmbiente, maiorRetangulo, MEDIDAS: T };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.PlantaMobilia = API;
})(typeof window !== 'undefined' ? window : this);
