// Planta salva antes do as built → migrateAsBuilt leva as alterações sem perder o que o usuário fez.
// Run: node tools/test-asbuilt.js   (a planta "antiga" é montada aqui com os valores da planta aprovada)
'use strict';
global.window = global;
global.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
require('../src/00-data.js');
require('../src/01-core.js');
require('../src/11-catalog.js');
const DD = window.DD;
let fails = 0;
const check = (name, cond, info) => {
  if (!cond) fails++;
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || info === undefined ? '' : ' — ' + info));
};
// ---- planta como era antes (projeto aprovado)
const oldDoc = DD.data.initialState();
oldDoc.furniture = DD.catalog.defaultLayout(oldDoc);
delete oldDoc.meta.asBuilt;
oldDoc.meta.name = 'Casa — projeto aprovado';
const op = (id) => oldDoc.openings.find((o) => o.id === id);
const J2 = { code: 'J2', width: 2000, height: 1300, sill: 1100 };
oldDoc.walls.find((w) => w.id === 'w0_despSuiteDiv').a.x = 5475;
oldDoc.walls.find((w) => w.id === 'w0_despSuiteDiv').b.x = 5475;
op('o0_j1_desp').t = 3170;
Object.assign(op('o0_j2_coz'), J2);
Object.assign(op('o0_j2_quarto'), J2);
Object.assign(op('o0_p1_quarto'), { t: 2675, hinge: 'end' });
Object.assign(op('o0_p3_entrada'), { t: 1377, width: 800 });
oldDoc.openings = oldDoc.openings.filter((o) => ['o0_j8_coz2', 'o0_j9_garagemA', 'o0_j9_garagemB'].indexOf(o.id) < 0);
const J7 = { wall: 'w0_salaFront', code: 'J7', type: 'window', width: 500, height: 2100, sill: 0, style: 'pivot', hinge: 'start', side: 1 };
oldDoc.openings.push(Object.assign({ id: 'o0_j7_a', t: 600 }, J7), Object.assign({ id: 'o0_j7_b', t: 2150 }, J7));
oldDoc.roomSeeds.find((r) => r.id === 'r0_desp').x = 4850;
oldDoc.openings = oldDoc.openings.filter((o) => !/^o1_(j8|p10)_q/.test(o.id));
const P5 = { wall: 'w1_front', code: 'P5', type: 'door', width: 1600, height: 2100, sill: 0, style: 'double', hinge: 'start', side: 1 };
oldDoc.openings.push(Object.assign({ id: 'o1_p5_q1', t: 2500 }, P5), Object.assign({ id: 'o1_p5_q2', t: 5950 }, P5));
DD.catalog.AS_BUILT_MOVES.forEach(([from, to], i) => {
  const p = from[4] || {}, t = DD.catalog.types[from[0]];
  const item = { id: 'old' + i, floor: 'f0', type: from[0], x: from[1], y: from[2], rot: from[3], w: p.w || t.w, d: p.d || t.d, h: t.h, elev: 0, color: null };
  const k = to ? oldDoc.furniture.findIndex((f) => f.type === to[0] && f.x === to[1] && f.y === to[2]) : -1;
  if (k >= 0) oldDoc.furniture[k] = item;
  else oldDoc.furniture.push(item);
});
oldDoc.furniture.push({ id: 'meu', floor: 'f0', type: 'plant', x: 5000, y: 12000, rot: 0, w: 400, d: 400, h: 900, elev: 0, color: null });
oldDoc.furniture.find((f) => f.type === 'desk').x += 10; // escrivaninha que o usuário mexeu: fica onde está

const saved = DD.persist.validate(JSON.parse(JSON.stringify(oldDoc)));
check('planta antiga sem marca de as built', !saved.meta.asBuilt);
const { doc, changed } = DD.data.migrateAsBuilt(saved);
check('migrou', changed && doc.meta.asBuilt === DD.data.AS_BUILT.version);
check('não altera o documento recebido', !saved.meta.asBuilt && saved.openings.some((o) => o.id === 'o0_j7_a'));
const fresh = DD.data.initialState();
const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.keys(v).sort().reduce((o, k) => ((o[k] = sortKeys(v[k])), o), {}) : v);
const byId = (a, b) => (a.id < b.id ? -1 : 1);
const pick = (d) => JSON.stringify(sortKeys({ w: d.walls.slice().sort(byId), o: d.openings.slice().sort(byId), r: d.roomSeeds.slice().sort(byId) }));
// planta nova passa pelo mesmo validate (mesmos campos normalizados)
const freshV = DD.persist.validate(fresh);
check('paredes, vãos e cômodos iguais aos de uma planta nova', pick(doc) === pick(freshV));
check('móvel do usuário mantido', doc.furniture.some((f) => f.id === 'meu'));
check('estante da despensa ajustada', doc.furniture.some((f) => f.type === 'shelves' && f.x === 4600 && f.w === 600));
check('segunda estante da despensa removida', !doc.furniture.some((f) => f.type === 'shelves' && f.x === 5200));
check('guarda-roupa saiu da frente da porta', doc.furniture.some((f) => f.type === 'wardrobe' && f.x === 6450 && f.y === 8300));
check('escrivaninha mexida pelo usuário fica onde está', doc.furniture.some((f) => f.type === 'desk' && f.x === 5960));
const again = DD.data.migrateAsBuilt(DD.persist.validate(JSON.parse(JSON.stringify(doc))));
check('segunda migração não muda nada (marca preservada pelo validate)', !again.changed);
check('áreas', DD.rooms.compute(doc, 'f0').filter((r) => /Desp|Suíte/.test(r.name)).map((r) => r.area.toFixed(2)).join() === '0.96,3.68');
// planta já na rodada 1, com a porta do quarto ajustada pelo usuário: a rodada 2 só acrescenta as J9
const v1 = DD.persist.validate(JSON.parse(JSON.stringify(fresh)));
v1.meta.asBuilt = 1;
v1.openings = v1.openings.filter((o) => !/^o0_j9_/.test(o.id));
v1.openings.find((o) => o.id === 'o0_p1_quarto').t = 900;
const m2 = DD.data.migrateAsBuilt(v1);
check('rodada 2 acrescenta as duas J9', m2.changed && m2.doc.openings.filter((o) => /^o0_j9_/.test(o.id)).length === 2);
check('rodada 2 não mexe no que a rodada 1 já trocou', m2.doc.openings.find((o) => o.id === 'o0_p1_quarto').t === 900);
// rodada 3: só a J9 da frente desce 30 cm
const v2 = DD.persist.validate(JSON.parse(JSON.stringify(fresh)));
v2.meta.asBuilt = 2;
v2.openings.find((o) => o.id === 'o0_j9_garagemB').sill = 1100;
const m3 = DD.data.migrateAsBuilt(v2);
const sill = (id) => m3.doc.openings.find((o) => o.id === id).sill;
check('rodada 3: J9 perto da porta da sala com peitoril 0,80, a outra 1,10', m3.changed && sill('o0_j9_garagemB') === 800 && sill('o0_j9_garagemA') === 1100);
check('rodada 4: quartos da frente sem P5, com porta 0,80 e janela 1,20', !doc.openings.some((o) => o.code === 'P5') &&
  doc.openings.filter((o) => /^o1_(j8|p10)_q/.test(o.id)).map((o) => o.code + o.width).sort().join() === 'J81200,J81200,P10800,P10800');
// rodada 5: pé-direito do 1º maior — laje do 2º sobe para 6,34, paredes do 1º de piso a piso, escada com leque
const v4 = DD.persist.validate(JSON.parse(JSON.stringify(fresh)));
v4.meta.asBuilt = 4;
Object.assign(v4.floors.find((f) => f.id === 'f1'), { height: 2880, ceiling: 2780 });
v4.floors.find((f) => f.id === 'f2').level = 5760;
v4.walls.filter((w) => w.floor === 'f1' && (w.kind === 'structural' || w.kind === 'partition')).forEach((w) => (w.height = 2880));
v4.walls.find((w) => w.id === 'w1_quartosDiv').height = 1100; // meia parede que o usuário fez: fica
delete v4.stairs.find((s) => s.id === 'st1').winders;
const m5 = DD.data.migrateAsBuilt(v4).doc;
const fl = (id) => m5.floors.find((f) => f.id === id);
check('rodada 5: 2º pavimento no nível 6,34 e 1º com 3,46 m de piso a piso', fl('f2').level === 6340 && fl('f1').height === 3460 && fl('f1').ceiling === 3360);
check('rodada 5: paredes do 1º vão de piso a piso', m5.walls.filter((w) => w.floor === 'f1' && w.kind === 'structural').every((w) => w.height === 3460));
check('rodada 5: parede baixa do usuário fica como está', m5.walls.find((w) => w.id === 'w1_quartosDiv').height === 1100);
check('rodada 5: escada do 1º com degraus em leque', m5.stairs.find((s) => s.id === 'st1').winders === 2 && !m5.stairs.find((s) => s.id === 'st0').winders);
check('rodada 5: térreo sem mudança', fl('f0').height === 2880 && fl('f0').ceiling === 2780);
// rodada 6: pé-direito do 2º igual ao do 1º — cobertura em 9,80, paredes do 2º de piso a piso
const v5 = DD.persist.validate(JSON.parse(JSON.stringify(fresh)));
v5.meta.asBuilt = 5;
Object.assign(v5.floors.find((f) => f.id === 'f2'), { height: 2880, ceiling: 2780 });
v5.walls.filter((w) => w.floor === 'f2' && (w.kind === 'structural' || w.kind === 'partition')).forEach((w) => (w.height = 2880));
const m6 = DD.data.migrateAsBuilt(v5).doc;
const f6 = (id) => m6.floors.find((f) => f.id === id);
check('rodada 6: 2º com 3,46 m de piso a piso (cobertura em 9,80) e forro igual ao 1º', f6('f2').level === 6340 && f6('f2').height === 3460 && f6('f2').ceiling === 3360 && f6('f1').height === 3460);
check('rodada 6: paredes do 2º de piso a piso; muros e guarda-corpos do terraço sem mudança', m6.walls.filter((w) => w.floor === 'f2' && w.kind === 'structural').every((w) => w.height === 3460) && m6.walls.filter((w) => w.floor === 'f2' && /muro|railing/.test(w.kind)).every((w) => w.height === fresh.walls.find((x) => x.id === w.id).height));
// rodada 7: troca closet/escritório no 1º e armário de gesso de 3,00 m (planta da nuvem salva em nov/2026)
{
  const mobiliada = Object.assign(DD.data.initialState(), {});
  mobiliada.furniture = DD.catalog.defaultLayout(mobiliada);
  const v6 = DD.persist.validate(JSON.parse(JSON.stringify(mobiliada)));
  v6.meta.asBuilt = 6;
  v6.roomSeeds.find((r) => r.id === 'r1_closetE').name = 'Closet';
  const novos = ['armarioGesso', 'desk', 'officeChair', 'bookshelf'];
  v6.furniture = v6.furniture.filter((it) => !(it.floor === 'f1' && novos.indexOf(it.type) >= 0 && it.y < 4700));
  const old = [[2725, 950], [3675, 950], [4913, 1225], [6138, 1225]];
  old.forEach(([x, w], i) => v6.furniture.push({ id: 'velho' + i, floor: 'f1', type: 'wardrobe', x, y: 3300, rot: 0, w, d: 600, h: 2300, elev: 0, color: null }));
  v6.furniture.find((it) => it.id === 'velho3').x = 6100; // um guarda-roupa que o usuário mexeu fica
  const m7 = DD.data.migrateAsBuilt(v6).doc;
  const f1 = m7.furniture.filter((it) => it.floor === 'f1');
  check('rodada 7: Escritório e Closet com os nomes novos', m7.roomSeeds.find((r) => r.id === 'r1_closetE').name === 'Escritório' && m7.roomSeeds.find((r) => r.id === 'r1_closetD').name === 'Closet');
  check('rodada 7: guarda-roupas do layout antigo saem; o que o usuário mexeu fica', f1.filter((it) => it.type === 'wardrobe' && it.y === 3300).map((it) => it.id).join() === 'velho3');
  // a rodada 7 põe o armário de gesso de 2,45 e a rodada 8 o troca pelos armários das três paredes
  check('rodadas 7 e 8: armário de 2,45 trocado pelos três do croqui', !f1.some((it) => it.type === 'armarioGesso') &&
    ['armarioClosetP1', 'armarioClosetP2', 'armarioClosetP3'].every((t) => f1.filter((it) => it.type === t && it.h === 3000).length === 1));
  check('rodada 7: escritório com mesa, cadeira e estante', ['desk', 'officeChair', 'bookshelf'].every((t) => f1.some((it) => it.type === t && it.y < 4700)));
  check('rodada 7: ids de móveis únicos', new Set(m7.furniture.map((it) => it.id)).size === m7.furniture.length);
  const renomeado = JSON.parse(JSON.stringify(v6));
  renomeado.roomSeeds.find((r) => r.id === 'r1_closetE').name = 'Ateliê';
  check('rodada 7: nome escolhido pelo usuário fica', DD.data.migrateAsBuilt(renomeado).doc.roomSeeds.find((r) => r.id === 'r1_closetE').name === 'Ateliê');
  const baixo = DD.persist.validate(JSON.parse(JSON.stringify(mobiliada)));
  baixo.meta.asBuilt = 6;
  baixo.furniture.filter((it) => it.type === 'armarioGesso').forEach((it) => (it.h = 2850));
  const mb = DD.data.migrateAsBuilt(baixo).doc;
  check('rodadas 7 e 8: armário de 2,85 no lugar padrão também é trocado, sem duplicar', !mb.furniture.some((it) => it.type === 'armarioGesso') && mb.furniture.filter((it) => it.type === 'armarioClosetP1').length === 1);
  check('planta nova já tem os armários de 3,00 m', ['armarioClosetP1', 'armarioClosetP2', 'armarioClosetP3'].every((t) => mobiliada.furniture.find((it) => it.type === t).h === 3000));
}
// rodada 8: closet sem porta e sem a J6, armário de gesso nas três paredes
{
  const v7 = DD.persist.validate(JSON.parse(JSON.stringify(fresh)));
  v7.meta.asBuilt = 7;
  const porta = v7.openings.find((o) => o.id === 'o1_p2_closet');
  Object.assign(porta, { code: 'P2', style: 'swing' });
  v7.openings.push({ id: 'o1_j6_closetD', wall: 'w1_right', code: 'J6', type: 'window', t: 950, width: 1000, height: 1200, sill: 1100, style: 'slide2', hinge: 'start', side: 1 });
  v7.furniture = [
    { id: 'a1', floor: 'f1', type: 'armarioGesso', x: 5525, y: 3300, rot: 0, w: 2450, d: 600, h: 3000, elev: 0, color: null },
    { id: 'r1', floor: 'f1', type: 'rug', x: 5900, y: 4100, rot: 0, w: 1400, d: 700, h: 10, elev: 0, color: null },
    { id: 'q1', floor: 'f1', type: 'bedQueen', x: 5050, y: 6740, rot: 0, w: 1600, d: 2100, h: 1050, elev: 0, color: null },
  ];
  const m8 = DD.data.migrateAsBuilt(v7).doc;
  check('rodada 8: J6 do closet removida, a do escritório fica', !m8.openings.some((o) => o.id === 'o1_j6_closetD') && m8.openings.some((o) => o.id === 'o1_j6_closetE'));
  const v = m8.openings.find((o) => o.id === 'o1_p2_closet');
  check('rodada 8: closet com vão livre (sem folha)', v.code === 'V1' && v.style === 'vao' && v.width === 700);
  check('rodada 8: armário antigo e tapete do closet saem; o resto fica', !m8.furniture.some((it) => it.id === 'a1' || it.id === 'r1') && m8.furniture.some((it) => it.id === 'q1'));
  const p = (t) => m8.furniture.find((it) => it.type === t);
  check('rodada 8: três armários nas paredes 1, 2 e 3', p('armarioClosetP1').x === 5825 && p('armarioClosetP1').rot === 0 && p('armarioClosetP2').rot === 90 && p('armarioClosetP3').rot === 180 && p('armarioClosetP3').w === 2200);
  const de2 = DD.data.migrateAsBuilt(DD.persist.validate(m8)).doc;
  check('rodada 8: migrar de novo não duplica', de2.furniture.filter((it) => /^armarioCloset/.test(it.type)).length === 3);
}
console.log(fails ? `test-asbuilt: ${fails} falha(s)` : 'test-asbuilt: todos os testes ok');
process.exitCode = fails ? 1 : 0;
