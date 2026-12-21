// Testes da leitura de planta por IA → documento do estúdio (planta-ia.js) e do esquema da função ler-planta.
//   node tools/test-planta-ia.js
// A planta da casa (src/00-data.js) vira uma "leitura" como a da IA, com erros de até ±20 mm nas pontas das paredes;
// a conversão tem de fechar os ambientes de novo e chegar às áreas da planta aprovada.
'use strict';
global.window = global;
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
require('../src/00-data.js');
require('../src/01-core.js');
require('../src/11-catalog.js');
const fs = require('fs');
const path = require('path');
const P = require('../planta-ia.js');
const DD = global.DD;
const schema = JSON.parse(fs.readFileSync(path.join(__dirname, '../../supabase/functions/ler-planta/leitura-schema.json'), 'utf8'));

let fails = 0;
const ok = (nome, cond, extra) => {
  console.log((cond ? 'PASS ' : 'FAIL ') + nome + (extra ? ' — ' + extra : ''));
  if (!cond) fails++;
};

// ------------------------------------------------------------------ validador mínimo de JSON Schema (o que o esquema usa)
function valida(s, v, p, erros) {
  if (s.anyOf) {
    if (!s.anyOf.some((alt) => valida(alt, v, p, []).length === 0)) erros.push(p + ': nenhuma alternativa');
    return erros;
  }
  const t = s.type;
  const tipoOk =
    (t === 'object' && v && typeof v === 'object' && !Array.isArray(v)) || (t === 'array' && Array.isArray(v)) ||
    (t === 'string' && typeof v === 'string') || (t === 'number' && typeof v === 'number') ||
    (t === 'integer' && Number.isInteger(v)) || (t === 'boolean' && typeof v === 'boolean') || (t === 'null' && v === null);
  if (!tipoOk) return erros.push(p + ': tipo ' + t), erros;
  if (s.enum && s.enum.indexOf(v) < 0) erros.push(p + ': fora do enum (' + v + ')');
  if (t === 'object') {
    (s.required || []).forEach((k) => k in v || erros.push(p + '.' + k + ': faltando'));
    Object.keys(v).forEach((k) => (s.properties[k] ? valida(s.properties[k], v[k], p + '.' + k, erros) : erros.push(p + '.' + k + ': sobrando')));
  }
  if (t === 'array') v.forEach((it, i) => valida(s.items, it, p + '[' + i + ']', erros));
  return erros;
}
// o esquema cumpre as regras da saída estruturada: todo objeto com additionalProperties false e todas as chaves exigidas
(function regras(s, p) {
  if (s.type === 'object') {
    ok('esquema ' + p + ' fechado', s.additionalProperties === false && JSON.stringify(Object.keys(s.properties).sort()) === JSON.stringify((s.required || []).slice().sort()));
    Object.keys(s.properties).forEach((k) => regras(s.properties[k], p + '.' + k));
  }
  if (s.items) regras(s.items, p + '[]');
  (s.anyOf || []).forEach((a) => regras(a, p));
  ['minimum', 'maximum', 'minLength', 'maxLength', 'minItems'].forEach((k) => k in s && ok('esquema ' + p + ' sem ' + k, false));
})(schema, 'leitura');

// enums do esquema = listas do conversor = catálogo/materiais do estúdio
const props = schema.properties;
ok('móveis do esquema = catálogo', JSON.stringify(props.moveis.items.properties.tipo.enum.slice().sort()) === JSON.stringify(Object.keys(DD.catalog.types).sort()));
ok('móveis do conversor = catálogo (medidas)', Object.keys(DD.catalog.types).every((k) => {
  const t = DD.catalog.types[k], m = P.MOVEIS[k];
  return m && m[0] === t.w && m[1] === t.d && m[2] === t.h;
}));
ok('pisos do esquema = conversor', JSON.stringify(props.ambientes.items.properties.piso.enum) === JSON.stringify(P.PISOS));
ok('estilos do esquema = conversor', JSON.stringify(props.aberturas.items.properties.estilo.enum.slice().sort()) === JSON.stringify(Object.keys(P.ESTILO).sort()));

// ------------------------------------------------------------------ a casa como leitura da IA
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1; // −1..1
const casa = DD.data.initialState();
const TIPO = { structural: 'externa', partition: 'interna', muro: 'muro', railing: 'guarda_corpo' };
const ESTILO_INV = {};
Object.keys(P.ESTILO).forEach((k) => (ESTILO_INV[P.ESTILO[k][1]] = k));
function leituraDaCasa(f, ruido) {
  const ws = casa.walls.filter((w) => w.floor === f.id);
  const j = () => Math.round(rnd() * ruido);
  const L = {
    pavimento: f.name, unidade_cotas: 'm', origem: 'lote', lote: { largura: 9000, profundidade: 20000 }, pe_direito: f.ceiling,
    calibracao: { a: { px_x: 100, px_y: 50, x: 0, y: 0 }, b: { px_x: 1000, px_y: 2050, x: 9000, y: 20000 } },
    paredes: ws.map((w) => ({ id: w.id, x1: w.a.x + j(), y1: w.a.y + j(), x2: w.b.x + j(), y2: w.b.y + j(), espessura: w.thick, tipo: TIPO[w.kind] })),
    aberturas: casa.openings.filter((o) => ws.some((w) => w.id === o.wall)).map((o) => ({
      parede: o.wall, tipo: o.type === 'window' ? 'janela' : /gate/.test(o.style) ? 'portao' : 'porta', estilo: ESTILO_INV[o.style], centro: o.t, largura: o.width,
      altura: o.height, peitoril: o.type === 'window' ? o.sill : null, codigo: o.code, lado: o.side === 1 ? 'direita' : 'esquerda', dobradica: o.hinge === 'end' ? 'fim' : 'inicio',
    })),
    ambientes: casa.roomSeeds.filter((r) => r.floor === f.id).map((r) => ({ nome: r.name, x: r.x, y: r.y, area_m2: r.planArea, piso: r.material, externo: !!r.outdoor })),
    divisorias: casa.separators.filter((s) => s.floor === f.id).map((s) => ({ x1: s.a.x + j(), y1: s.a.y + j(), x2: s.b.x + j(), y2: s.b.y + j() })),
    escadas: casa.stairs.filter((s) => s.floor === f.id).map((s) => ({ tipo: 'U', x0: s.x, y0: s.y, x1: s.x + s.length, y1: s.y + s.width, degraus: s.lowerCount + s.upperCount, sobe_para: 'direita' })),
    moveis: [{ tipo: 'bedQueen', x: 4000, y: 5000, rot: 0, largura: null, profundidade: null }],
    duvidas: [],
  };
  return L;
}
const leituras = casa.floors.map((f) => ({ leitura: leituraDaCasa(f, 20), peDireito: f.ceiling, imagem: { w: 1100, h: 2100 } }));
leituras.forEach((e, i) => {
  const er = valida(schema, e.leitura, 'leitura', []);
  ok('leitura ' + i + ' segue o esquema', er.length === 0, er.slice(0, 3).join('; '));
});

const R = P.paraDoc(leituras, { nome: 'Casa lida' });
const doc = R.doc;
ok('documento passa na validação do estúdio', !!DD.persist.validate(doc) && DD.persist.lastDropped === 0, 'descartados ' + DD.persist.lastDropped);
ok('mesmo número de paredes e vãos', doc.walls.length === casa.walls.length && doc.openings.length === casa.openings.length, doc.walls.length + '/' + casa.walls.length + ' paredes, ' + doc.openings.length + '/' + casa.openings.length + ' vãos');
ok('lote lido e sem deslocamento', doc.site.lot.w === 9000 && doc.site.lot.h === 20000);
ok('pavimentos empilhados pelo pé-direito', doc.floors.map((f) => f.level).join(',') === '0,' + (casa.floors[0].ceiling + 100) + ',' + (casa.floors[0].ceiling + casa.floors[1].ceiling + 200), doc.floors.map((f) => f.level).join(','));
ok('escadas em U convertidas', doc.stairs.length === casa.stairs.length);
ok('calibração', R.planos.f0 && Math.abs(R.planos.f0.sx - 10) < 1e-9 && Math.abs(R.planos.f0.ox + 1000) < 1e-6, JSON.stringify(R.planos.f0));

let fechados = 0, abertos = 0, piorDif = 0, pior = '';
doc.floors.forEach((f) => {
  DD.rooms.compute(doc, f.id).forEach((r) => {
    if (r.open) return abertos++;
    fechados++;
    if (r.planArea) {
      const d = Math.abs(r.area - r.planArea) / r.planArea;
      if (d > piorDif) (piorDif = d), (pior = f.id + ' ' + r.name + ' ' + r.area.toFixed(2) + ' × ' + r.planArea);
    }
  });
});
const abertosCasa = casa.floors.reduce((s, f) => s + DD.rooms.compute(casa, f.id).filter((r) => r.open).length, 0);
ok('ambientes fecham como na planta (±20 mm nas pontas)', abertos === abertosCasa, fechados + ' fechados, ' + abertos + ' abertos (casa: ' + abertosCasa + ')');
ok('áreas a menos de 3% da planta aprovada', piorDif < 0.03, 'pior: ' + pior + ' (' + (piorDif * 100).toFixed(1) + '%)');
const conf = P.conferir(doc, DD);
ok('conferência roda', Array.isArray(conf), conf.length + ' avisos');
const q = P.quadro(doc);
ok('quadro de esquadrias com os códigos lidos', q.J2 && q.J2.width === 2000 && q.P1 && q.P1.type === 'door');
ok('móvel com medida do catálogo', doc.furniture[0] && doc.furniture[0].w === 1600 && doc.furniture[0].d === 2100);

// ------------------------------------------------------------------ croqui sem lote (origem no contorno) e casos ruins
{
  const L = {
    pavimento: 'Croqui', unidade_cotas: 'cm', origem: 'contorno', lote: null, pe_direito: null,
    calibracao: { a: { px_x: 0, px_y: 0, x: 0, y: 0 }, b: { px_x: 10, px_y: 10, x: 50, y: 50 } },
    paredes: [
      { id: 'a', x1: 0, y1: 0, x2: 6000, y2: 40, espessura: 150, tipo: 'externa' }, // quase horizontal: endireita
      { id: 'b', x1: 6020, y1: 0, x2: 6000, y2: 4000, espessura: 150, tipo: 'externa' },
      { id: 'c', x1: 6000, y1: 4000, x2: 0, y2: 4000, espessura: 150, tipo: 'externa' },
      { id: 'd', x1: 0, y1: 4030, x2: 0, y2: 0, espessura: 150, tipo: 'externa' },
      { id: 'e', x1: 3000, y1: 30, x2: 3000, y2: 3960, espessura: 100, tipo: 'interna' }, // T nas duas pontas
      { id: 'f', x1: 1, y1: 1, x2: 1, y2: 1, espessura: 100, tipo: 'interna' }, // comprimento zero
    ],
    aberturas: [
      { parede: 'c', tipo: 'porta', estilo: 'giro', centro: 5900, largura: 900, altura: null, peitoril: null, codigo: null, lado: 'direita', dobradica: 'inicio' },
      { parede: 'zz', tipo: 'janela', estilo: 'janela_correr', centro: 100, largura: 1000, altura: null, peitoril: null, codigo: null, lado: 'direita', dobradica: 'inicio' },
      { parede: 'a', tipo: 'janela', estilo: 'giro', centro: 1500, largura: 1200, altura: null, peitoril: null, codigo: 'J1', lado: 'esquerda', dobradica: 'inicio' },
    ],
    ambientes: [
      { nome: 'Sala', x: 1500, y: 2000, area_m2: 11.6, piso: 'porcelanato', externo: false },
      { nome: 'Quarto', x: 4500, y: 2000, area_m2: 11.4, piso: 'madeira', externo: false },
    ],
    divisorias: [],
    escadas: [{ tipo: 'reta', x0: 100, y0: 100, x1: 900, y1: 3000, degraus: 14, sobe_para: 'cima' }],
    moveis: [{ tipo: 'naoExiste', x: 1, y: 1, rot: 0, largura: null, profundidade: null }],
    duvidas: ['cota da sala ilegível'],
  };
  const semMovel = Object.assign({}, L, { moveis: [] }); // o móvel desconhecido é de propósito (o esquema já impede)
  ok('croqui segue o esquema', valida(schema, semMovel, 'croqui', []).length === 0, valida(schema, semMovel, 'croqui', []).join('; '));
  ok('esquema recusa móvel fora do catálogo', valida(schema, L, 'croqui', []).length === 1);
  const r = P.paraDoc([{ leitura: L }], { espessura: 120 });
  const d = r.doc;
  ok('paredes arrumadas (horizontal/vertical exatas, comprimento zero fora)', d.walls.length === 5 && d.walls.every((w) => w.a.x === w.b.x || w.a.y === w.b.y), d.walls.map((w) => JSON.stringify([w.a, w.b])).join(' '));
  const xs = d.walls.map((w) => w.b.x).concat(d.walls.map((w) => w.a.x)), ys = d.walls.map((w) => w.a.y).concat(d.walls.map((w) => w.b.y));
  const larg = Math.max(...xs) - Math.min(...xs) + 150, prof = Math.max(...ys) - Math.min(...ys) + 150;
  ok('margem de 1,50 m em volta e lote calculado', d.site.lot.w === larg + 3000 && d.site.lot.h === prof + 3000 && Math.min(...xs) === 1575 && Math.min(...ys) === 1575, JSON.stringify(d.site.lot) + ' ' + JSON.stringify(d.walls[0].a));
  const rooms = DD.rooms.compute(d, 'f0');
  ok('croqui fecha dois ambientes', rooms.filter((x) => !x.open).length === 2, rooms.map((x) => x.name + ' ' + x.area.toFixed(2) + (x.open ? ' aberto' : '')).join(', '));
  const wc = d.walls.find((w) => w.id === 'f0_c'), lc = Math.hypot(wc.b.x - wc.a.x, wc.b.y - wc.a.y);
  ok('vão na ponta ajustado para dentro da parede', d.openings[0].t === Math.round(lc - 450) && d.openings[0].type === 'door', d.openings[0].t + ' / ' + lc);
  ok('estilo de porta em janela vira janela de correr', d.openings[1] && d.openings[1].type === 'window' && d.openings[1].style === 'slide2' && d.openings[1].code === 'J1');
  ok('pé-direito padrão 2,80', d.floors[0].ceiling === 2800 && d.floors[0].height === 2900);
  const txt = r.avisos.map((a) => a.texto).join(' | ');
  ok('avisos: parede não lida, escada não representada, dúvida', /parede que não foi lida/.test(txt) && /não representada/.test(txt) && /ilegível/.test(txt), txt);
  ok('móvel desconhecido ignorado', d.furniture.length === 0);
  ok('calibração com pontos próximos demais é descartada', !r.planos.f0);
  ok('documento do croqui passa na validação', !!DD.persist.validate(d) && DD.persist.lastDropped === 0);
}

// ------------------------------------------------------------------ tamanho da imagem para a API (docs: vision-coordinates)
ok('tamanho padrão 1920×1080 → 1456×819', P.tamanhoParaIA(1920, 1080, 1568, 1568).join('×') === '1456×819', P.tamanhoParaIA(1920, 1080, 1568, 1568).join('×'));
ok('tamanho padrão 1075×1520 → 924×1307', P.tamanhoParaIA(1075, 1520, 1568, 1568).join('×') === '924×1307', P.tamanhoParaIA(1075, 1520, 1568, 1568).join('×'));
const hr = P.tamanhoParaIA(4000, 3000);
ok('alta resolução cabe nos limites', Math.max(...hr) <= 2576 && Math.ceil(hr[0] / 28) * Math.ceil(hr[1] / 28) <= 4784, hr.join('×'));
ok('imagem pequena não muda', P.tamanhoParaIA(800, 600).join('×') === '800×600');

console.log(fails ? fails + ' falha(s)' : 'tudo certo');
process.exit(fails ? 1 : 0);
