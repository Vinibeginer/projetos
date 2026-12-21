// ===== 00-data.js — plan model extracted from "Proj Aprovado.pdf" (1:100, vector) + as built =====
// As built (alterações feitas na obra): ver AS_BUILT no fim do arquivo.
// Units: millimetres. Origin: back-left corner of the 9,00 x 20,00 m lot (top-left of the drawing).
// +x → right, +y → down (towards the street).
(function () {
  const DD = (window.DD = window.DD || {});

  const FLOORS = [
    { id: 'f0', name: 'Térreo', short: 'T', level: 0, height: 2880, ceiling: 2780 },
    // as built (out/2026): pé-direito do 1º maior — fundo da laje do 2º a 3,30 m do piso no osso, laje do 2º
    // sobe do nível 5,76 para 6,34 (+58 cm); o 2º pavimento e a cobertura sobem junto (cobertura em 9,22)
    { id: 'f1', name: '1º Pavimento', short: '1', level: 2880, height: 3460, ceiling: 3360 },
    // as built (out/2026): pé-direito do 2º igual ao do 1º — cobertura sobe de 9,22 para 9,80 (+58 cm)
    { id: 'f2', name: '2º Pavimento', short: '2', level: 6340, height: 3460, ceiling: 3360 },
  ];
  const FLOOR_HEIGHT = Object.fromEntries(FLOORS.map((f) => [f.id, f.height]));
  // forro de gesso rebaixado em toda a casa (out/2026): altura da face do gesso acima do piso de cada pavimento; a
  // infraestrutura elétrica corre no vão acima do forro. Térreo: abaixo dos esgotos dos banheiros de cima que correm sob a
  // laje (~2,52 m no fundo do tubo). 1º e 2º: abaixo do fundo das vigas, para os eletrodutos passarem por baixo delas sem
  // furo (no 2º as vigas da cobertura são mais altas).
  const FORRO_GESSO = { f0: 2450, f1: 2850, f2: 2750 };

  // Door & window schedule (Quadro de esquadrias) — width x height x sill (mm)
  const SCHEDULE = {
    P1: { type: 'door', width: 800, height: 2100, sill: 0, style: 'swing', desc: 'Porta de madeira lisa de giro, 1 folha' },
    P2: { type: 'door', width: 700, height: 2100, sill: 0, style: 'swing', desc: 'Porta de madeira lisa de giro, 1 folha' },
    P3: { type: 'door', width: 1200, height: 2100, sill: 0, style: 'swing', desc: 'Porta de entrada de madeira, 1 folha (as built: 1,20 × 2,10)' },
    P4: { type: 'door', width: 2000, height: 2100, sill: 0, style: 'slide4', desc: 'Porta de correr de madeira e vidro, 4 folhas' },
    P5: { type: 'door', width: 1600, height: 2100, sill: 0, style: 'double', desc: 'Porta balcão de madeira e vidro, 2 folhas' },
    P6: { type: 'door', width: 800, height: 2100, sill: 0, style: 'slide', desc: 'Porta de madeira de correr, 1 folha' },
    P7: { type: 'door', width: 1000, height: 1800, sill: 0, style: 'gate', desc: 'Portão de alumínio de abrir' },
    P8: { type: 'door', width: 3500, height: 1900, sill: 0, style: 'gateSlide', desc: 'Portão de correr de alumínio para carro' },
    J1: { type: 'window', width: 600, height: 600, sill: 1800, style: 'maxar', desc: 'Janela de madeira e vidro máximo-ar' },
    J2: { type: 'window', width: 2000, height: 1300, sill: 1100, style: 'slide2', desc: 'Janela de madeira e vidro de correr, 2 folhas' },
    J3: { type: 'window', width: 800, height: 600, sill: 1800, style: 'maxar', desc: 'Janela de madeira e vidro máximo-ar' },
    J4: { type: 'window', width: 2000, height: 1800, sill: 600, style: 'slide2', desc: 'Janela de madeira e vidro de correr, 2 folhas' },
    J5: { type: 'window', width: 1200, height: 1600, sill: 2200, style: 'fixedMaxar', desc: 'Janela de madeira e vidro fixo e máximo-ar' },
    J6: { type: 'window', width: 1000, height: 1200, sill: 1100, style: 'slide2', desc: 'Janela de vidro e madeira de correr, 2 folhas' },
    J7: { type: 'window', width: 500, height: 2100, sill: 0, style: 'pivot', desc: 'Janela pivotante de vidro e madeira' },
    P10: { type: 'door', width: 800, height: 2100, sill: 0, style: 'swing', desc: 'Porta de giro para a sacada, 1 folha (as built: 0,80 × 2,10)' },
    J8: { type: 'window', width: 1200, height: 1200, sill: 1100, style: 'slide2', desc: 'Janela de correr, 2 folhas (as built: 1,20 × 1,20)' },
    J9: { type: 'window', width: 500, height: 1200, sill: 1100, style: 'pivot', desc: 'Janela vertical pivotante (as built: 0,50 × 1,20)' },
    V1: { type: 'door', width: 700, height: 2100, sill: 0, style: 'vao', desc: 'Vão livre, sem porta (closet, dez/2026)' },
  };

  // Wall helpers. kind: structural | partition | muro | railing
  const KIND_HEIGHT = { structural: 2880, partition: 2880, muro: 1800, railing: 1000 };
  // paredes de vedação e estruturais vão de piso a piso (pé-direito do pavimento)
  const wallHeight = (floor, kind) => (kind === 'structural' || kind === 'partition' ? FLOOR_HEIGHT[floor] || KIND_HEIGHT[kind] : KIND_HEIGHT[kind]);
  // extra: optional overrides, e.g. { height } or { mureta } (solid base height of a railing, mm)
  function W(id, floor, x1, y1, x2, y2, kind, thick, extra) {
    return Object.assign({ id, floor, a: { x: x1, y: y1 }, b: { x: x2, y: y2 }, thick: thick || 150, height: wallHeight(floor, kind), kind }, extra || {});
  }
  const H = (id, floor, y, x1, x2, kind, t, extra) => W(id, floor, x1, y, x2, y, kind, t, extra);
  const V = (id, floor, x, y1, y2, kind, t, extra) => W(id, floor, x, y1, x, y2, kind, t, extra);
  const MURO_TERREO = { height: 2000 }; // cortes: boundary walls 2,00 m on the ground (1,80 m on the terrace)

  // Opening helper. t = distance (mm) from wall.a to the opening centre.
  // hinge: 'start' | 'end' (jamb nearer wall.a / wall.b); side: +1 swings/slides towards the wall's
  // left normal n = (-dir.y, dir.x) (for a wall drawn +x that is +y), -1 the opposite side.
  function O(id, wall, code, t, extra) {
    const s = SCHEDULE[code];
    return Object.assign(
      { id, wall, code, type: s.type, t, width: s.width, height: s.height, sill: s.sill, style: s.style, hinge: 'start', side: 1 },
      extra || {}
    );
  }

  const walls = [
    // ---------------- TÉRREO (f0) ----------------
    H('w0_back', 'f0', 2925, 1500, 7500, 'structural'),
    V('w0_left', 'f0', 1575, 2850, 10500, 'structural'),
    V('w0_right', 'f0', 7425, 2850, 8675, 'structural'),
    H('w0_salaTop', 'f0', 8675, 4150, 8850, 'structural'),
    H('w0_cozBottom', 'f0', 8675, 1500, 4150, 'partition'),
    V('w0_cozDesp', 'f0', 4225, 2925, 4675, 'partition'),
    V('w0_cozQuarto', 'f0', 4225, 4675, 8675, 'partition'),
    H('w0_despSuite', 'f0', 4675, 4225, 7425, 'partition'),
    V('w0_despSuiteDiv', 'f0', 4975, 2925, 4675, 'partition'), // as built: banheiro +0,50 m sobre a despensa
    V('w0_divisaDir', 'f0', 8925, 8000, 16200, 'structural'),
    H('w0_salaFront', 'f0', 14925, 4150, 8925, 'structural'),
    V('w0_garagemSala', 'f0', 4225, 10425, 15000, 'structural'),
    H('w0_lavBottom', 'f0', 10425, 1500, 4300, 'structural'),
    V('w0_lavRight', 'f0', 3075, 8675, 10425, 'structural'),
    V('w0_garagemEsq', 'f0', 75, 10500, 16200, 'structural'),
    // muros de divisa (A = 2,00 m no térreo, conforme os cortes)
    H('m0_fundos', 'f0', 75, 0, 9000, 'muro', 150, MURO_TERREO),
    V('m0_esqFundos', 'f0', 75, 0, 10500, 'muro', 150, MURO_TERREO),
    V('m0_dirFundos', 'f0', 8925, 0, 8000, 'muro', 150, MURO_TERREO),
    V('m0_esqFrente', 'f0', 75, 16200, 20000, 'muro', 150, MURO_TERREO),
    V('m0_dirFrente', 'f0', 8925, 16200, 20000, 'muro', 150, MURO_TERREO),
    H('m0_frente', 'f0', 19925, 0, 9000, 'muro', 150, MURO_TERREO),

    // ---------------- 1º PAVIMENTO (f1) ----------------
    H('w1_back', 'f1', 2925, 1500, 7500, 'structural'),
    V('w1_left', 'f1', 1575, 2850, 10500, 'structural'),
    V('w1_right', 'f1', 7425, 2850, 8675, 'structural'),
    H('w1_closetBottom', 'f1', 4675, 1500, 7425, 'partition'),
    V('w1_closetDiv', 'f1', 4225, 2925, 4675, 'partition'),
    V('w1_suiteBanho', 'f1', 3075, 4675, 10425, 'structural'),
    H('w1_suiteBanhoDiv', 'f1', 7575, 1575, 3075, 'partition'),
    H('w1_masterBottom', 'f1', 8675, 3075, 8850, 'structural'),
    V('w1_divisaDir', 'f1', 8925, 8000, 16200, 'structural'),
    H('w1_quartosTop', 'f1', 10425, 0, 8925, 'structural'),
    V('w1_quartosDiv', 'f1', 4225, 10425, 14925, 'partition'),
    V('w1_esq', 'f1', 75, 10350, 16200, 'structural'),
    H('w1_front', 'f1', 14925, 0, 8925, 'structural'),
    // "Guarda corpo A=0,90 / Mureta A=0,30" → top rail at 1,20 m over a 0,30 m mureta
    H('w1_guardaCorpo', 'f1', 16125, 150, 8850, 'railing', 150, { height: 1200, mureta: 300 }),

    // ---------------- 2º PAVIMENTO (f2) ----------------
    H('w2_back', 'f2', 2925, 1500, 7500, 'structural'),
    V('w2_left', 'f2', 1575, 2850, 10500, 'structural'),
    V('w2_right', 'f2', 7425, 2850, 8675, 'structural'),
    H('w2_lavTop', 'f2', 8675, 1575, 3075, 'partition'),
    V('w2_lavRight', 'f2', 3075, 7900, 10425, 'partition'),
    H('w2_escadaTop', 'f2', 8675, 6170, 8925, 'structural'),
    V('w2_divisaDir', 'f2', 8925, 8000, 10500, 'structural'),
    H('w2_front', 'f2', 10425, 1500, 9000, 'structural'),
    V('m2_esq', 'f2', 75, 10350, 15000, 'muro'),
    V('m2_dir', 'f2', 8925, 10500, 15000, 'muro'),
    // terraço: platibanda 0,80 m + guarda-corpo preto (corte longitudinal / fachada)
    H('w2_guardaCorpoFrente', 'f2', 14925, 150, 8850, 'railing', 150, { height: 1100, mureta: 800 }),
    H('w2_guardaCorpoFundo', 'f2', 10425, 0, 1500, 'railing', 150, { height: 1100, mureta: 800 }),
    // guard on the open side of the stair void (drop onto the flight below)
    V('w2_guardaEscada', 'f2', 6125, 9550, 10425, 'railing', 50, { height: 1000, mureta: 0 }),
  ];

  const openings = [
    // Térreo
    O('o0_p1_fundos', 'w0_back', 'P1', 2125, { hinge: 'end', side: 1 }),
    O('o0_j1_desp', 'w0_back', 'J1', 3100), // as built: centrada na despensa reduzida
    O('o0_j1_suite', 'w0_back', 'J1', 4450),
    O('o0_j2_coz', 'w0_left', 'J8', 2150), // as built: 1,20 × 1,20 antes do pilar P6
    O('o0_j8_coz2', 'w0_left', 'J8', 5030), // as built: janela nova depois do pilar P6
    O('o0_j1_lav', 'w0_left', 'J1', 7100),
    O('o0_j2_quarto', 'w0_right', 'J8', 3000), // as built: 1,20 × 1,20
    O('o0_p1_quarto', 'w0_salaTop', 'P1', 850, { hinge: 'start', side: -1 }), // as built: saiu de baixo da escada, logo após o pilar P7
    O('o0_j5_escada', 'w0_salaTop', 'J5', 4025),
    O('o0_p1_coz', 'w0_cozBottom', 'P1', 2125, { hinge: 'end', side: -1 }),
    O('o0_p6_desp', 'w0_cozDesp', 'P6', 1250, { side: 1 }),
    O('o0_p2_suite', 'w0_despSuite', 'P2', 2700, { hinge: 'end', side: -1 }),
    // as built: as duas J7 ao lado da entrada foram eliminadas; porta de entrada maior (1,20 × 2,10)
    O('o0_p3_entrada', 'w0_salaFront', 'P3', 1400, { hinge: 'start', side: -1 }),
    O('o0_j4_sala', 'w0_salaFront', 'J4', 3600),
    // as built: duas janelas verticais na parede sala/garagem, uma no meio de cada trecho entre os pilares P12, P14 e P16
    O('o0_j9_garagemA', 'w0_garagemSala', 'J9', 1345),
    O('o0_j9_garagemB', 'w0_garagemSala', 'J9', 3545, { sill: 800 }), // a mais perto da porta da sala: 30 cm mais baixa
    O('o0_p1_garagem', 'w0_lavBottom', 'P1', 2150, { hinge: 'start', side: -1 }),
    O('o0_p2_lav', 'w0_lavRight', 'P2', 500, { hinge: 'start', side: 1 }),
    O('o0_p8_portao', 'm0_frente', 'P8', 2400, { side: -1 }),
    O('o0_p7_portao', 'm0_frente', 'P7', 5770, { hinge: 'start', side: -1 }),
    // 1º pavimento
    O('o1_j6_closetE', 'w1_left', 'J6', 1150),
    O('o1_j3_suite', 'w1_left', 'J3', 3250),
    O('o1_j3_banho', 'w1_left', 'J3', 6200),
    // dez/2026: a J6 do closet (leste) sai — a parede 2 do armário de gesso fica no lugar dela
    O('o1_j2_master', 'w1_right', 'J2', 3000),
    O('o1_p6_closet', 'w1_closetBottom', 'P6', 2150, { side: 1 }),
    O('o1_p2_closet', 'w1_closetBottom', 'V1', 3275, { hinge: 'start', side: -1 }), // dez/2026: closet sem porta (vão livre)
    O('o1_p2_suite', 'w1_suiteBanho', 'P2', 550, { hinge: 'start', side: 1 }),
    O('o1_p2_banho', 'w1_suiteBanho', 'P2', 5200, { hinge: 'end', side: 1 }),
    O('o1_p2_master', 'w1_masterBottom', 'P2', 550, { hinge: 'start', side: -1 }),
    O('o1_j5_escada', 'w1_masterBottom', 'J5', 5100),
    O('o1_p2_q1', 'w1_quartosTop', 'P2', 3675, { hinge: 'end', side: 1 }),
    O('o1_p2_q2', 'w1_quartosTop', 'P2', 4775, { hinge: 'start', side: 1 }),
    // as built: as portas balcão P5 dos quartos da frente viraram porta de 0,80 + janela 1,20 × 1,20
    O('o1_j8_q1', 'w1_front', 'J8', 1700),
    O('o1_p10_q1', 'w1_front', 'P10', 3100, { hinge: 'end', side: 1 }),
    O('o1_p10_q2', 'w1_front', 'P10', 5400, { hinge: 'start', side: 1 }),
    O('o1_j8_q2', 'w1_front', 'J8', 6600),
    // 2º pavimento
    O('o2_j2_esq', 'w2_left', 'J2', 2150),
    O('o2_j1_lav', 'w2_left', 'J1', 6900),
    O('o2_j2_dir', 'w2_right', 'J2', 3000),
    O('o2_p2_lav', 'w2_lavRight', 'P2', 1250, { hinge: 'start', side: 1 }),
    O('o2_p4_terraco', 'w2_front', 'P4', 2750, { side: 1 }),
  ];

  // Room seeds: a named point inside each room. Rooms themselves are detected automatically from
  // the walls (see core: DD.rooms), so demolishing a wall merges the rooms on both sides.
  // planArea = area printed on the approved drawing (m²), used only for comparison in the UI.
  const S = (id, floor, name, x, y, material, planArea, extra) =>
    Object.assign({ id, floor, name, x, y, material, planArea: planArea == null ? null : planArea, outdoor: false }, extra || {});
  const roomSeeds = [
    S('r0_cozinha', 'f0', 'Cozinha', 2900, 6200, 'porcelanato', 14.0),
    S('r0_desp', 'f0', 'Desp.', 4600, 3800, 'ceramica', null), // as built: 0,50 m menor
    S('r0_suite', 'f0', 'Suíte', 6450, 3900, 'ceramica', null), // as built: 0,50 m maior
    S('r0_quarto', 'f0', 'Quarto', 5825, 6700, 'vinilico', 11.74),
    S('r0_lav', 'f0', 'Lav.', 2325, 9550, 'ceramica', 2.16),
    S('r0_sala', 'f0', 'Sala', 6500, 12200, 'porcelanato', 29.6),
    S('r0_garagem', 'f0', 'Garagem', 2150, 12750, 'concreto', 18.0),
    S('r1_closetE', 'f1', 'Escritório', 2900, 3800, 'madeira', 4.0), // dez/2026: o closet de 4,00 m² (J6 a oeste) vira escritório
    S('r1_closetD', 'f1', 'Closet', 5800, 3800, 'madeira', 4.88), // e o escritório de 4,88 m² (J6 a leste) vira o closet
    S('r1_master', 'f1', 'Quarto Master', 5250, 6700, 'madeira', 16.17),
    S('r1_suite', 'f1', 'Suíte', 2325, 6100, 'ceramica', 3.71),
    S('r1_banho', 'f1', 'Banhº', 2325, 9000, 'ceramica', 3.65),
    S('r1_circ', 'f1', 'Circulação', 4700, 9550, 'porcelanato', 9.12),
    S('r1_q1', 'f1', 'Quarto 1', 2150, 12700, 'vinilico', 17.4),
    S('r1_q2', 'f1', 'Quarto 2', 6575, 12700, 'vinilico', 19.79),
    S('r1_varanda', 'f1', 'Varanda', 7000, 15550, 'ceramicaExt', 9.14, { outdoor: true }),
    S('r2_gourmet', 'f2', 'Varanda coberta', 4800, 6000, 'porcelanato', null),
    S('r2_lav', 'f2', 'Lav.', 2325, 9550, 'ceramica', 2.16),
    S('r2_terraco', 'f2', 'Varanda descoberta', 4500, 12700, 'deck', 37.85, { outdoor: true }),
  ];

  // Room-separation lines (bound a room without building a wall, e.g. the open garage front).
  const separators = [
    { id: 's0_garagemTopo', floor: 'f0', a: { x: 150, y: 10500 }, b: { x: 1500, y: 10500 } },
    { id: 's0_garagemFrente', floor: 'f0', a: { x: 150, y: 15000 }, b: { x: 4150, y: 15000 } },
  ];

  // U-shaped stair: 16 risers of 18 cm, treads of 27 cm, landing (step 8) at 1,44 m. `floor` = the floor it rises from.
  // st1 (1º → 2º, 3,46 m): mesmo vão da laje, 19 espelhos de 18,2 cm — o patamar vira 4 degraus em leque
  // (2 em cada quarto), porque o vão da laje do 2º é fixo (viga na borda da escada).
  const stairs = [
    { id: 'st0', floor: 'f0', x: 6150, y: 8750, length: 2700, width: 1600, tread: 270, lowerCount: 7, upperCount: 7 },
    { id: 'st1', floor: 'f1', x: 6150, y: 8750, length: 2700, width: 1600, tread: 270, lowerCount: 7, upperCount: 7, winders: 2 },
  ];

  // Ground-level site surfaces (decorative; drawn under the plan on the Térreo and as ground in 3D).
  const site = {
    lot: { w: 9000, h: 20000 },
    street: 'Rua',
    northDeg: 41, // north arrow, degrees clockwise from "up" on the drawing
    zones: [
      { id: 'z_grama', kind: 'grass', x: 0, y: 0, w: 9000, h: 20000 },
      { id: 'z_calcadaFundos', kind: 'paving', x: 150, y: 2050, w: 8700, h: 800 },
      { id: 'z_calcadaEsq', kind: 'paving', x: 150, y: 2850, w: 1350, h: 7650 },
      { id: 'z_calcadaDir', kind: 'paving', x: 7500, y: 2850, w: 650, h: 5150 },
      { id: 'z_coberta', kind: 'paving', x: 150, y: 15000, w: 8700, h: 1200 },
      { id: 'z_rampa', kind: 'driveway', x: 650, y: 16200, w: 3500, h: 3650 },
      { id: 'z_acesso', kind: 'paving', x: 4850, y: 16200, w: 1900, h: 3650 },
    ],
  };

  // ---------------------------------------------------------------- as built
  // Alterações feitas na obra em relação à planta aprovada. `version` sobe a cada nova rodada de alterações:
  // uma planta salva no navegador com versão menor é atualizada no boot por migrateAsBuilt().
  const AS_BUILT = {
    version: 8,
    date: '2026-12-21',
    changes: [
      { floor: 'f0', text: 'Banheiro da suíte do térreo 0,50 m maior, avançando sobre a despensa (a despensa ficou 0,50 m menor).' },
      { floor: 'f0', text: 'Porta do quarto (P1) saiu de baixo da escada: agora fica logo após o pilar P7, ao lado da porta da cozinha.' },
      { floor: 'f0', text: 'Sala: as duas janelas J7 ao lado da entrada foram eliminadas; porta de entrada maior, 1,20 × 2,10.' },
      { floor: 'f0', text: 'Janelas da cozinha e do quarto passaram a 1,20 × 1,20 (peitoril 1,10).' },
      { floor: 'f0', text: 'Cozinha: nova janela 1,20 × 1,20 depois do pilar P6 (uma antes e outra depois do pilar).' },
      { floor: 'f0', text: 'Parede entre a sala e a garagem: duas janelas verticais 0,50 × 1,20, uma em cada trecho entre os pilares; a mais perto da porta da sala fica 30 cm mais baixa (peitoril 0,80, a outra 1,10).' },
      { floor: 'f1', text: 'Quartos 1 e 2 (frente): cada porta balcão da sacada (P5, 1,60 m) virou uma porta de 0,80 × 2,10 e uma janela de 1,20 × 1,20 (peitoril 1,10).' },
      { floor: 'f1', text: 'Pé-direito do 1º pavimento maior: fundo da laje do 2º a 3,30 m do piso (no osso). A laje do 2º sobe do nível 5,76 para 6,34 (+58 cm), e o 2º pavimento e a cobertura sobem junto.' },
      { floor: 'f1', text: 'Escada do 1º para o 2º: 19 espelhos de 18,2 cm no mesmo vão da laje; o patamar virou 4 degraus em leque.' },
      { floor: 'f1', text: 'Closet e escritório trocados: o cômodo de 4,00 m² (J6 a oeste) é o Escritório e o de 4,88 m² (J6 a leste) é o Closet, com armário de gesso de 3,00 m de altura na parede do fundo.' },
      { floor: 'f1', text: 'Closet sem porta (vão livre de 0,70) e sem a janela J6: armário de gesso de 3,00 m de altura nas três paredes, conforme os croquis — parede 1 de 3,05 m (frente da entrada, 0,55 de fundo), parede 2 de 0,70 (fundo, no lugar da janela) e parede 3 de 2,20 (ao lado da entrada, 0,35 de fundo), com corredor de 0,70.' },
      { floor: 'f1', text: 'Lajes de 13 cm (antes 10 cm no 3D): níveis e piso a piso não mudam.' },
      { floor: 'f2', text: 'Pé-direito do 2º pavimento igual ao do 1º: a cobertura sobe do nível 9,22 para 9,80 (+58 cm), 3,46 m de piso a piso. Com forro de gesso abaixo das vigas, a elétrica passa por baixo delas sem furar.' },
    ],
    // o que cada rodada troca (uma planta salva recebe só as rodadas que ainda não tem)
    rounds: [
      {
        version: 1,
        walls: ['w0_despSuiteDiv'],
        openings: ['o0_j1_desp', 'o0_j2_coz', 'o0_j8_coz2', 'o0_j2_quarto', 'o0_p1_quarto', 'o0_p3_entrada'],
        removedOpenings: ['o0_j7_a', 'o0_j7_b'],
        roomSeeds: ['r0_desp', 'r0_suite'],
      },
      { version: 2, walls: [], openings: ['o0_j9_garagemA', 'o0_j9_garagemB'], removedOpenings: [], roomSeeds: [] },
      { version: 3, walls: [], openings: ['o0_j9_garagemB'], removedOpenings: [], roomSeeds: [] },
      { version: 4, walls: [], openings: ['o1_j8_q1', 'o1_p10_q1', 'o1_p10_q2', 'o1_j8_q2'], removedOpenings: ['o1_p5_q1', 'o1_p5_q2'], roomSeeds: [] },
      // níveis: pisos e pé-direito dos pavimentos, altura das paredes de piso a piso e a escada do 1º
      { version: 5, walls: [], openings: [], removedOpenings: [], roomSeeds: [], floors: true, stairs: ['st1'] },
      // pé-direito do 2º igual ao do 1º (cobertura em 9,80): altura do 2º e paredes dele de piso a piso
      { version: 6, walls: [], openings: [], removedOpenings: [], roomSeeds: [], floors: true },
      // dez/2026: troca closet/escritório no 1º, armário de gesso (3,00 m) no closet; móveis só mudam se ainda estão
      // onde o layout padrão antigo os pôs, e o nome só muda se ainda é o antigo
      {
        version: 7, walls: [], openings: [], removedOpenings: [], roomSeeds: [],
        renames: [['r1_closetE', 'Closet', 'Escritório']],
        furniture: {
          floor: 'f1',
          remove: [['wardrobe', 2725, 3300, 0, { w: 950 }], ['wardrobe', 3675, 3300, 0, { w: 950 }], ['wardrobe', 4913, 3300, 0, { w: 1225 }], ['wardrobe', 6138, 3300, 0, { w: 1225 }]],
          add: [['armarioGesso', 5525, 3300, 0, { w: 2450 }], ['desk', 1950, 4000, 270], ['officeChair', 2480, 4000, 90], ['bookshelf', 3500, 3175, 0, { w: 900 }]],
          // cômodo de cada item novo (x0, y0, x1, y1): entra se ainda não há um do mesmo tipo ali
          zonas: [[4300, 3000, 7350, 4600], [1650, 3000, 4150, 4600], [1650, 3000, 4150, 4600], [1650, 3000, 4150, 4600]],
        },
        heights: [['armarioGesso', 2850, 3000]],
      },
      // dez/2026: closet sem porta e sem a J6, armário de gesso nas três paredes (croquis do dono)
      {
        version: 8, walls: [], openings: ['o1_p2_closet'], removedOpenings: ['o1_j6_closetD'], roomSeeds: [],
        furniture: {
          floor: 'f1',
          remove: [['armarioGesso', 5525, 3300, 0, { w: 2450 }], ['rug', 5900, 4100, 0, { w: 1400, d: 700 }]],
          add: [['armarioClosetP1', 5825, 3275, 0], ['armarioClosetP2', 7175, 3900, 90], ['armarioClosetP3', 6250, 4425, 180]],
          zonas: [[4300, 3000, 7350, 4600], [4300, 3000, 7350, 4600], [4300, 3000, 7350, 4600]],
        },
      },
    ],
  };

  /**
   * Leva as alterações do as built para uma planta salva antes delas, sem perder o que o usuário fez:
   * só os itens listados em AS_BUILT são trocados, e móveis só mudam se ainda estão onde o layout antigo os pôs.
   * Retorna { doc, changed } (doc novo; o recebido não é alterado).
   */
  function migrateAsBuilt(input) {
    const have = (input.meta && input.meta.asBuilt) || 0;
    if (have >= AS_BUILT.version) return { doc: input, changed: false };
    const fresh = initialState();
    const doc = JSON.parse(JSON.stringify(input));
    const byId = (list) => new Map(list.map((x) => [x.id, x]));
    const put = (list, freshList, ids) => {
      const src = byId(freshList);
      ids.forEach((id) => {
        const i = list.findIndex((x) => x.id === id);
        const f = src.get(id);
        if (!f) return;
        const copy = JSON.parse(JSON.stringify(f));
        if (i >= 0) list[i] = copy;
        else list.push(copy);
      });
    };
    AS_BUILT.rounds
      .filter((r) => r.version > have)
      .forEach((r) => {
        put(doc.walls, fresh.walls, r.walls);
        const wallIds = new Set(doc.walls.map((w) => w.id));
        doc.openings = doc.openings.filter((o) => r.removedOpenings.indexOf(o.id) < 0);
        put(doc.openings, fresh.openings.filter((o) => wallIds.has(o.wall)), r.openings);
        put(doc.roomSeeds, fresh.roomSeeds, r.roomSeeds);
        if (r.stairs) put(doc.stairs, fresh.stairs, r.stairs);
        (r.renames || []).forEach(([id, antigo, novo]) => {
          const sd = doc.roomSeeds.find((x) => x.id === id);
          if (sd && sd.name === antigo) sd.name = novo;
        });
        if (r.furniture) {
          const F = r.furniture, tipos = (DD.catalog && DD.catalog.types) || {};
          const igual = (it, row) => {
            const p = row[4] || {}, t = tipos[row[0]] || {};
            return it.floor === F.floor && it.type === row[0] && it.x === row[1] && it.y === row[2] && ((it.rot || 0) % 360) === row[3] && it.w === (p.w || t.w) && it.d === (p.d || t.d);
          };
          F.remove.forEach((row) => {
            const i = doc.furniture.findIndex((it) => igual(it, row));
            if (i >= 0) doc.furniture.splice(i, 1);
          });
          F.add.forEach((row, k) => {
            const t = tipos[row[0]], z = F.zonas[k];
            const ja = doc.furniture.some((it) => it.floor === F.floor && it.type === row[0] && it.x > z[0] && it.x < z[2] && it.y > z[1] && it.y < z[3]);
            if (!t || ja) return;
            const p = row[4] || {};
            doc.furniture.push({ id: 'f_' + F.floor + '_ab' + r.version + '_' + (k + 1), floor: F.floor, type: row[0], x: row[1], y: row[2], rot: row[3], w: p.w || t.w, d: p.d || t.d, h: p.h || t.h, elev: t.elev || 0, color: null });
          });
        }
        (r.heights || []).forEach(([tipo, de, para]) => doc.furniture.forEach((it) => it.type === tipo && it.h === de && (it.h = para)));
        if (r.floors) {
          const old = new Map(doc.floors.map((f) => [f.id, f.height]));
          doc.floors = doc.floors.map((f) => {
            const n = fresh.floors.find((q) => q.id === f.id);
            return n ? Object.assign({}, f, { level: n.level, height: n.height, ceiling: n.ceiling }) : f;
          });
          // paredes que iam de piso a piso continuam indo (as mais baixas, como peitoris e muretas, ficam)
          doc.walls.forEach((w) => {
            const f = doc.floors.find((q) => q.id === w.floor);
            if (f && (w.kind === 'structural' || w.kind === 'partition') && w.height === old.get(w.floor)) w.height = f.height;
          });
        }
      });
    const moves = (DD.catalog && DD.catalog.AS_BUILT_MOVES) || [];
    const same = (it, row) => {
      const p = row[4] || {}, t = DD.catalog.types[row[0]] || {};
      return it.floor === 'f0' && it.type === row[0] && it.x === row[1] && it.y === row[2] && ((it.rot || 0) % 360) === row[3] &&
        it.w === (p.w || t.w) && it.d === (p.d || t.d);
    };
    moves.forEach(([from, to]) => {
      const i = doc.furniture.findIndex((it) => same(it, from));
      if (i < 0) return;
      if (!to) {
        doc.furniture.splice(i, 1);
        return;
      }
      const p = to[4] || {}, t = DD.catalog.types[to[0]] || {};
      Object.assign(doc.furniture[i], { x: to[1], y: to[2], rot: to[3], w: p.w || t.w, d: p.d || t.d });
    });
    doc.meta = Object.assign({}, doc.meta, { asBuilt: AS_BUILT.version });
    if (doc.meta.name === 'Casa — projeto aprovado') doc.meta.name = fresh.meta.name;
    if (doc.meta.source === 'Planta aprovada 01/01 (esc. 1:100)') doc.meta.source = fresh.meta.source;
    return { doc, changed: true };
  }

  function initialState() {
    return {
      version: 1,
      meta: {
        name: 'Casa — as built',
        source: 'Planta aprovada 01/01 (esc. 1:100) + alterações de obra',
        asBuilt: AS_BUILT.version,
      },
      floors: FLOORS.map((f) => Object.assign({}, f)),
      walls: walls.map((w) => Object.assign({}, w, { a: Object.assign({}, w.a), b: Object.assign({}, w.b) })),
      openings: openings.map((o) => Object.assign({}, o)),
      roomSeeds: roomSeeds.map((r) => Object.assign({}, r)),
      separators: separators.map((s) => ({ id: s.id, floor: s.floor, a: Object.assign({}, s.a), b: Object.assign({}, s.b) })),
      stairs: stairs.map((s) => Object.assign({}, s)),
      furniture: [], // filled by DD.catalog.defaultLayout() at boot (see 10-catalog.js)
      measures: [],
      site: JSON.parse(JSON.stringify(site)),
    };
  }

  DD.data = { FLOORS, FLOOR_HEIGHT, FORRO_GESSO, SCHEDULE, KIND_HEIGHT, AS_BUILT, initialState, migrateAsBuilt };
})();
