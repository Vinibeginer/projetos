// ===== 18-eletrica.js — projeto elétrico (NBR 5410): pontos, circuitos, dimensionamento e camada "Elétrica" =====
// Fonte única do anteprojeto elétrico, como o 17-hidro.js no hidrossanitário:
//   • eletrica.html (plantas, 3D, quadro de cargas, materiais e pranchas em PDF) carrega este arquivo;
//   • o estúdio desenha pontos e eletrodutos por cima da casa quando a camada "Elétrica" está ligada (ui.show.eletrica).
// Os pontos (PONTOS) são gerados por tools/gera-eletrica.js a partir dos ambientes da planta, pelas regras da
// NBR 5410:2004 (9.5.2); circuitos, fases, seções, disjuntores, DR e queda de tensão são calculados aqui.
// Coordenadas em mm no sistema do estúdio; z = altura do ponto sobre o piso acabado do pavimento.
(function () {
  const DD = (window.DD = window.DD || {});

  // ================================================================================================ dados
  // níveis e forro de cada pavimento, os mesmos da planta (00-data.js). As built out/2026: pé-direito do 1º maior
  // (laje do 2º no nível 6,34) — o forro do 1º fica a 3,36 m do piso
  const FLS = (DD.data && DD.data.FLOORS) || [{ level: 0, ceiling: 2780 }, { level: 2880, ceiling: 3360 }, { level: 6340, ceiling: 2780 }];
  const LEVEL = { T: FLS[0].level, 1: FLS[1].level, 2: FLS[2].level };
  // Forro de gesso rebaixado em toda a casa (out/2026): nada é embutido na laje — os eletrodutos correm presos sob a
  // laje, no vão acima do forro, e descem pelas paredes; os pontos de luz e de teto ficam no gesso.
  //   TT    = eixo dos eletrodutos acima do forro (ver abaixo);
  //   FORRO = face do gesso acima do piso (DD.data.FORRO_GESSO).
  const LAJE = { T: FLS[0].ceiling, 1: FLS[1].ceiling, 2: FLS[2].ceiling };
  const FG = (DD.data && DD.data.FORRO_GESSO) || { f0: 2450, f1: 2850, f2: 2750 };
  const FORRO = { T: FG.f0, 1: FG.f1, 2: FG.f2 };
  // térreo: eletrodutos presos sob a laje (atravessam as vigas pelos tubos-camisa deixados na concretagem); 1º e 2º: o
  // forro fica abaixo das vigas e os eletrodutos correm num nível só, 5 cm acima do gesso, por baixo delas (pendurados
  // na laje, nunca apoiados no forro)
  const TT = { T: LAJE.T - 100, 1: FORRO[1] + 50, 2: FORRO[2] + 50 };
  const TETO = TT.T;
  /** Altura da caixa onde o eletroduto chega: pontos no forro ligam numa caixa presa sob a laje, logo acima deles. */
  // (arandelas são de parede — as da escada ficam no vão da escada, que não tem forro)
  const noForro = (p) => p.tipo !== 'arandela' && p.z >= FORRO[p.fl] - 10;
  const zCx = (p) => (noForro(p) ? TT[p.fl] : p.z);
  const VFN = 127, VFF = 220;   // Enel RJ (Campos dos Goytacazes): 127/220 V
  const RHO = 0.0225;           // Ω·mm²/m — cobre a 70 °C (queda de tensão em operação)
  const DV_MAX = 4, DV_TOTAL = 5; // % — circuitos terminais; total do padrão ao ponto (NBR 5410 6.2.7)
  const ALIM_SECAO = 16;          // mm² — seção mínima do ramal principal definida pela obra (sobe se a demanda passar)
  const FCA = 0.7;              // agrupamento: até 3 circuitos por eletroduto (Tabela 42)
  const FCT = 1.0;              // 30 °C (Tabela 40, PVC)
  const QDC_XY = { x: 5925, y: 8750 }; // QDC à direita da porta do quarto do térreo (parede do quarto, lado da sala)
  // Um quadro trifásico por andar: os circuitos de cada pavimento saem do quadro do próprio pavimento (caminhos curtos,
  // sem uma prumada por circuito); o QDC do térreo recebe o alimentador, tem o geral, o DPS e alimenta o QD-1 e o QD-2.
  const BOARDS = {
    T: { id: 'QDC', fl: 'T', x: QDC_XY.x, y: QDC_XY.y, nome: 'QDC — térreo (geral)' },
    1: { id: 'QD-1', fl: '1', x: 5925, y: 8750, nome: 'QD-1 — 1º pavimento' },
    2: { id: 'QD-2', fl: '2', x: 7100, y: 8600, nome: 'QD-2 — 2º pavimento' },
  };
  const RISER = { T: BOARDS.T, 1: BOARDS[1], 2: BOARDS[2] };
  // alimentadores dos quadros de andar, a partir do QDC (saem pelo topo do QDC, z = 1,85 m)
  const SUB_ROUTE = {
    1: [[5925, 8750, 1850], [5925, 8750, LEVEL[1] + 1150]], // sobe na mesma parede direto para o QD-1
    2: [[5925, 8750, 1850], [5925, 8750, LEVEL[1] + TT[1]], [7100, 8750, LEVEL[1] + TT[1]], [7100, 8675, LEVEL[1] + TT[1]], [7100, 8675, LEVEL[2] + 1150]], // acima do forro do 1º até a parede da escada
  };
  const FCA_SUB = 0.8;
  // Área coberta por laje em cada pavimento (os eletrodutos correm sob a laje do teto, acima do forro). Pontos fora dela — motor do
  // portão no muro da frente, arandelas nos muros da varanda descoberta — são ligados POR BAIXO: enterrados no térreo
  // (−0,40 m, eletroduto PEAD) ou no contrapiso do 2º, saindo do quadro do andar.
  const COBERTO = { T: [[1500, 2850, 8925, 10500], [75, 10425, 8925, 15000]], 1: [[1500, 2850, 8925, 10500], [75, 10425, 8925, 16100]], 2: [[1500, 2850, 8925, 10500]] };
  const coberto = (p) => COBERTO[p.fl].some((r) => p.x >= r[0] - 1 && p.x <= r[2] + 1 && p.y >= r[1] - 1 && p.y <= r[3] + 1);
  const Z_BAIXO = { T: -400, 1: -50, 2: -50 }; // profundidade do eletroduto por baixo: vala no térreo, contrapiso acima // os dois alimentadores sobem juntos até o 1º (Tabela 42, 2 circuitos)
  // alimentador: padrão (quina do muro esquerdo com o da frente) → enterrado a −0,40 m até a parede do lavabo (lado da
  // garagem) → sobe na parede até a laje do térreo → corre na laje → desce no QDC
  const ALIM_ROUTE = [[400, 19850, 1500], [400, 19850, -400], [400, 19650, -400], [2800, 19650, -400], [2800, 10425, -400], [2800, 10425, TETO], [5925, 10425, TETO], [5925, 8750, TETO], [5925, 8750, 1850]];
  // fibra / rede: caixa de entrada no muro esquerdo → vala paralela, 20 cm ao lado → caixa de passagem na parede do
  // lavabo → sob a laje (acima do forro) → quadro de telecom (QDT) sob a escada; distribuição Cat6 em eletrodutos próprios
  const QDT_XY = { x: 6650, y: 8750 };
  // fibra: sobe na face da parede do lavabo do lado da garagem (CPT) e corre sob a laje da garagem e da sala (y 10,70 m:
  // longe do esgoto que passa no forro do lavabo e a mais de 20 cm do ramal, que anda em y 10,425 m) até o QDT
  const TEL_ROUTE = [[150, 19300, 1500], [150, 19300, -400], [150, 19450, -400], [2600, 19450, -400], [2600, 10500, -400], [2600, 10500, 300], [2600, 10500, TETO], [2600, 10700, TETO], [6650, 10700, TETO], [6650, 8750, TETO], [6650, 8750, 1700]];
  const TEL_RISER = { T: QDT_XY, 1: QDT_XY, 2: QDT_XY };

  // <PONTOS> gerado por tools/gera-eletrica.js — não editar à mão
  const PONTOS = [
    {id: "T-IL1", fl: "T", k: "il", tipo: "teto", amb: "Cozinha", x: 2900, y: 5800, z: 2450, va: 220, desc: "Ponto de luz no forro — Cozinha"},
    {id: "T-S1", fl: "T", k: "int", amb: "Cozinha", x: 3025, y: 3000, z: 1100, liga: ["T-IL1"], desc: "Interruptor simples — Cozinha"},
    {id: "T-T1", fl: "T", k: "tug", amb: "Cozinha", x: 1650, y: 5800, z: 1100, va: 600, molhada: true, desc: "TUG da bancada (600 VA) — Cozinha"},
    {id: "T-T2", fl: "T", k: "tug", amb: "Cozinha", x: 1650, y: 6500, z: 1100, va: 600, molhada: true, desc: "TUG da bancada (600 VA) — Cozinha"},
    {id: "T-T3", fl: "T", k: "tug", amb: "Cozinha", x: 1650, y: 4200, z: 1100, va: 600, molhada: true, desc: "TUG da bancada (600 VA) — Cozinha"},
    {id: "T-T4", fl: "T", k: "tug", amb: "Cozinha", x: 4150, y: 4850, z: 300, va: 100, molhada: true, desc: "TUG — Cozinha"},
    {id: "T-T5", fl: "T", k: "tug", amb: "Cozinha", x: 1650, y: 6300, z: 300, va: 100, molhada: true, desc: "TUG — Cozinha"},
    {id: "T-IL2", fl: "T", k: "il", tipo: "teto", amb: "Desp.", x: 4600, y: 3800, z: 2450, va: 100, desc: "Ponto de luz no forro — Desp."},
    {id: "T-S2", fl: "T", k: "int", amb: "Desp.", x: 4300, y: 3575, z: 1100, liga: ["T-IL2"], desc: "Interruptor simples — Desp."},
    {id: "T-T6", fl: "T", k: "tug", amb: "Desp.", x: 4900, y: 4300, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Desp."},
    {id: "T-IL3", fl: "T", k: "il", tipo: "teto", amb: "Suíte", x: 6200, y: 3800, z: 2450, va: 100, desc: "Ponto de luz no forro — Suíte"},
    {id: "T-S3", fl: "T", k: "int", amb: "Suíte", x: 6375, y: 4600, z: 1100, liga: ["T-IL3"], desc: "Interruptor simples — Suíte"},
    {id: "T-T7", fl: "T", k: "tug", amb: "Suíte", x: 5050, y: 3780, z: 1100, va: 600, molhada: true, desc: "TUG junto ao lavatório (≥ 0,60 m do box) — Suíte"},
    {id: "T-IL4", fl: "T", k: "il", tipo: "teto", amb: "Quarto", x: 5825, y: 6675, z: 2450, va: 160, desc: "Ponto de luz no forro — Quarto"},
    {id: "T-S4", fl: "T", k: "int", amb: "Quarto", x: 5600, y: 8600, z: 1100, liga: ["T-IL4"], desc: "Interruptor simples — Quarto"},
    {id: "T-T8", fl: "T", k: "tug", amb: "Quarto", x: 7350, y: 5050, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Quarto"},
    {id: "T-T9", fl: "T", k: "tug", amb: "Quarto", x: 7050, y: 8600, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Quarto"},
    {id: "T-T10", fl: "T", k: "tug", amb: "Quarto", x: 4300, y: 7050, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Quarto"},
    {id: "T-AC1", fl: "T", k: "tue", eq: "ac", amb: "Quarto", x: 7350, y: 7445, z: 2200, va: 1500, v: 220, desc: "Ar-condicionado split 12.000 BTU/h (1.500 VA, 220 V) — Quarto"},
    {id: "T-IL5", fl: "T", k: "il", tipo: "teto", amb: "Lav.", x: 2325, y: 9550, z: 2450, va: 100, desc: "Ponto de luz no forro — Lav."},
    {id: "T-S5", fl: "T", k: "int", amb: "Lav.", x: 3000, y: 9725, z: 1100, liga: ["T-IL5"], desc: "Interruptor simples — Lav."},
    {id: "T-T11", fl: "T", k: "tug", amb: "Lav.", x: 1700, y: 8750, z: 1100, va: 600, molhada: true, desc: "TUG junto ao lavatório (≥ 0,60 m do box) — Lav."},
    {id: "T-IL6", fl: "T", k: "il", tipo: "teto", amb: "Sala", x: 6000, y: 10580, z: 2450, va: 200, desc: "Ponto de luz no forro — Sala"},
    {id: "T-IL7", fl: "T", k: "il", tipo: "teto", amb: "Sala", x: 6000, y: 13020, z: 2450, va: 200, desc: "Ponto de luz no forro — Sala"},
    {id: "T-S6", fl: "T", k: "int", amb: "Sala", x: 6350, y: 14850, z: 1100, liga: ["T-IL6","T-IL7"], desc: "Interruptor simples — Sala"},
    {id: "T-T12", fl: "T", k: "tug", amb: "Sala", x: 7210, y: 8750, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Sala"},
    {id: "T-T13", fl: "T", k: "tug", amb: "Sala", x: 8850, y: 10280, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Sala"},
    {id: "T-T14", fl: "T", k: "tug", amb: "Sala", x: 6550, y: 14850, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Sala"},
    {id: "T-T15", fl: "T", k: "tug", amb: "Sala", x: 4300, y: 14530, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Sala"},
    {id: "T-T16", fl: "T", k: "tug", amb: "Sala", x: 4300, y: 10860, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Sala"},
    {id: "T-IL8", fl: "T", k: "il", tipo: "teto", amb: "Garagem", x: 2150, y: 11850, z: 2450, va: 140, desc: "Ponto de luz no forro — Garagem"},
    {id: "T-IL9", fl: "T", k: "il", tipo: "teto", amb: "Garagem", x: 2150, y: 13650, z: 2450, va: 140, desc: "Ponto de luz no forro — Garagem"},
    {id: "T-S7", fl: "T", k: "int", amb: "Garagem", x: 3050, y: 10500, z: 1100, liga: ["T-IL8","T-IL9"], desc: "Interruptor simples — Garagem"},
    {id: "T-T17", fl: "T", k: "tug", amb: "Garagem", x: 2125, y: 10500, z: 300, va: 100, molhada: true, externa: false, desc: "TUG — Garagem"},
    {id: "T-T18", fl: "T", k: "tug", amb: "Garagem", x: 4150, y: 12675, z: 300, va: 100, molhada: true, externa: false, desc: "TUG — Garagem"},
    {id: "T-T19", fl: "T", k: "tug", amb: "Garagem", x: 150, y: 14525, z: 300, va: 100, molhada: true, externa: false, desc: "TUG — Garagem"},
    {id: "T-T20", fl: "T", k: "tug", amb: "Garagem", x: 150, y: 12625, z: 300, va: 100, molhada: true, externa: false, desc: "TUG — Garagem"},
    {id: "1-IL1", fl: "1", k: "il", tipo: "teto", amb: "Escritório", x: 2900, y: 3800, z: 2850, va: 100, desc: "Ponto de luz no forro — Escritório"},
    {id: "1-S1", fl: "1", k: "int", amb: "Escritório", x: 3050, y: 4600, z: 1100, liga: ["1-IL1"], desc: "Interruptor simples — Escritório"},
    {id: "1-T1", fl: "1", k: "tug", amb: "Escritório", x: 3700, y: 3000, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Escritório"},
    {id: "1-T2", fl: "1", k: "tug", amb: "Escritório", x: 2100, y: 4600, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Escritório"},
    {id: "1-IL2", fl: "1", k: "il", tipo: "teto", amb: "Closet", x: 5825, y: 3800, z: 2850, va: 100, desc: "Ponto de luz no forro — Closet"},
    {id: "1-S2", fl: "1", k: "int", amb: "Closet", x: 4300, y: 4450, z: 1100, liga: ["1-IL2"], desc: "Interruptor simples — Closet — parede livre ao lado do vão (as outras têm o armário)"},
    {id: "1-T3", fl: "1", k: "tug", amb: "Closet", x: 7000, y: 3000, z: 2150, va: 100, molhada: false, externa: false, desc: "TUG — Closet — dentro do nicho do armário (fita de LED)"},
    {id: "1-T4", fl: "1", k: "tug", amb: "Closet", x: 4300, y: 4275, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Closet"},
    {id: "1-IL3", fl: "1", k: "il", tipo: "teto", amb: "Quarto Master", x: 4284, y: 6675, z: 2850, va: 110, desc: "Ponto de luz no forro — Quarto Master"},
    {id: "1-IL4", fl: "1", k: "il", tipo: "teto", amb: "Quarto Master", x: 6216, y: 6675, z: 2850, va: 110, desc: "Ponto de luz no forro — Quarto Master"},
    {id: "1-S3", fl: "1", k: "int", amb: "Quarto Master", x: 5450, y: 4750, z: 1100, liga: ["1-IL3","1-IL4"], desc: "Interruptor simples — Quarto Master"},
    {id: "1-T5", fl: "1", k: "tug", amb: "Quarto Master", x: 6213, y: 4750, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Quarto Master"},
    {id: "1-T6", fl: "1", k: "tug", amb: "Quarto Master", x: 7350, y: 7038, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Quarto Master"},
    {id: "1-T7", fl: "1", k: "tug", amb: "Quarto Master", x: 5338, y: 8600, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Quarto Master"},
    {id: "1-T8", fl: "1", k: "tug", amb: "Quarto Master", x: 3150, y: 6763, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Quarto Master"},
    {id: "1-AC1", fl: "1", k: "tue", eq: "ac", amb: "Quarto Master", x: 7350, y: 7750, z: 2200, va: 1500, v: 220, desc: "Ar-condicionado split 12.000 BTU/h (1.500 VA, 220 V) — Quarto Master — parede lateral, depois da janela"},
    {id: "1-IL5", fl: "1", k: "il", tipo: "teto", amb: "Suíte", x: 2325, y: 6125, z: 2850, va: 100, desc: "Ponto de luz no forro — Suíte"},
    {id: "1-S4", fl: "1", k: "int", amb: "Suíte", x: 3000, y: 5775, z: 1100, liga: ["1-IL5"], desc: "Interruptor simples — Suíte"},
    {id: "1-T9", fl: "1", k: "tug", amb: "Suíte", x: 1650, y: 4750, z: 1100, va: 600, molhada: true, desc: "TUG junto ao lavatório (≥ 0,60 m do box) — Suíte"},
    {id: "1-IL6", fl: "1", k: "il", tipo: "teto", amb: "Banhº", x: 2325, y: 9000, z: 2850, va: 100, desc: "Ponto de luz no forro — Banhº"},
    {id: "1-S5", fl: "1", k: "int", amb: "Banhº", x: 3000, y: 9325, z: 1100, liga: ["1-IL6"], desc: "Interruptor simples — Banhº"},
    {id: "1-T10", fl: "1", k: "tug", amb: "Banhº", x: 1650, y: 9820, z: 1100, va: 600, molhada: true, desc: "TUG junto ao lavatório (≥ 0,60 m do box) — Banhº"},
    {id: "1-IL7", fl: "1", k: "il", tipo: "teto", amb: "Circulação", x: 6000, y: 9550, z: 2850, va: 100, desc: "Ponto de luz no forro — Circulação"},
    {id: "1-S6", fl: "1", k: "int", amb: "Circulação", x: 3150, y: 9325, z: 1100, liga: ["1-IL7"], desc: "Interruptor simples — Circulação"},
    {id: "1-T11", fl: "1", k: "tug", amb: "Circulação", x: 4583, y: 8750, z: 300, va: 100, molhada: true, externa: false, desc: "TUG — Circulação"},
    {id: "1-T12", fl: "1", k: "tug", amb: "Circulação", x: 6000, y: 10350, z: 300, va: 100, molhada: true, externa: false, desc: "TUG — Circulação"},
    {id: "1-T13", fl: "1", k: "tug", amb: "Circulação", x: 5400, y: 10350, z: 300, va: 100, molhada: true, externa: false, desc: "TUG — Circulação"},
    {id: "1-IL8", fl: "1", k: "il", tipo: "teto", amb: "Quarto 1", x: 2150, y: 11805, z: 2850, va: 110, desc: "Ponto de luz no forro — Quarto 1"},
    {id: "1-IL9", fl: "1", k: "il", tipo: "teto", amb: "Quarto 1", x: 2150, y: 13545, z: 2850, va: 110, desc: "Ponto de luz no forro — Quarto 1"},
    {id: "1-S7", fl: "1", k: "int", amb: "Quarto 1", x: 3700, y: 14850, z: 1100, liga: ["1-IL8","1-IL9"], desc: "Interruptor simples — Quarto 1"},
    {id: "1-T14", fl: "1", k: "tug", amb: "Quarto 1", x: 2238, y: 10500, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Quarto 1"},
    {id: "1-T15", fl: "1", k: "tug", amb: "Quarto 1", x: 4150, y: 12663, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Quarto 1"},
    {id: "1-T16", fl: "1", k: "tug", amb: "Quarto 1", x: 2463, y: 14850, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Quarto 1"},
    {id: "1-T17", fl: "1", k: "tug", amb: "Quarto 1", x: 150, y: 12588, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Quarto 1"},
    {id: "1-AC2", fl: "1", k: "tue", eq: "ac", amb: "Quarto 1", x: 1700, y: 14850, z: 2450, va: 1500, v: 220, desc: "Ar-condicionado split 12.000 BTU/h (1.500 VA, 220 V) — Quarto 1 — acima da janela (fachada)"},
    {id: "1-IL10", fl: "1", k: "il", tipo: "teto", amb: "Quarto 2", x: 5529, y: 12675, z: 2850, va: 140, desc: "Ponto de luz no forro — Quarto 2"},
    {id: "1-IL11", fl: "1", k: "il", tipo: "teto", amb: "Quarto 2", x: 7622, y: 12675, z: 2850, va: 140, desc: "Ponto de luz no forro — Quarto 2"},
    {id: "1-S8", fl: "1", k: "int", amb: "Quarto 2", x: 7400, y: 14850, z: 1100, liga: ["1-IL10","1-IL11"], desc: "Interruptor simples — Quarto 2"},
    {id: "1-T18", fl: "1", k: "tug", amb: "Quarto 2", x: 6975, y: 10500, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Quarto 2"},
    {id: "1-T19", fl: "1", k: "tug", amb: "Quarto 2", x: 8850, y: 12625, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Quarto 2"},
    {id: "1-T20", fl: "1", k: "tug", amb: "Quarto 2", x: 7625, y: 14850, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Quarto 2"},
    {id: "1-T21", fl: "1", k: "tug", amb: "Quarto 2", x: 4300, y: 11675, z: 300, va: 100, molhada: false, externa: false, desc: "TUG — Quarto 2"},
    {id: "1-AC3", fl: "1", k: "tue", eq: "ac", amb: "Quarto 2", x: 8000, y: 14850, z: 2200, va: 1500, v: 220, desc: "Ar-condicionado split 12.000 BTU/h (1.500 VA, 220 V) — Quarto 2 — fachada, à direita da janela"},
    {id: "1-IL12", fl: "1", k: "il", tipo: "teto", amb: "Varanda", x: 4500, y: 15525, z: 2850, va: 100, desc: "Ponto de luz no forro — Varanda"},
    {id: "1-S9", fl: "1", k: "int", amb: "Varanda", x: 3700, y: 15000, z: 1100, liga: ["1-IL12"], desc: "Interruptor simples — Varanda"},
    {id: "1-T22", fl: "1", k: "tug", amb: "Varanda", x: 4725, y: 15000, z: 300, va: 100, molhada: true, externa: true, desc: "TUG — Varanda"},
    {id: "1-T23", fl: "1", k: "tug", amb: "Varanda", x: 150, y: 15825, z: 300, va: 100, molhada: true, externa: true, desc: "TUG — Varanda"},
    {id: "2-IL1", fl: "2", k: "il", tipo: "teto", amb: "Varanda coberta", x: 3450, y: 4838, z: 2750, va: 150, desc: "Ponto de luz no forro — Varanda coberta"},
    {id: "2-IL2", fl: "2", k: "il", tipo: "teto", amb: "Varanda coberta", x: 7050, y: 4838, z: 2750, va: 150, desc: "Ponto de luz no forro — Varanda coberta"},
    {id: "2-IL3", fl: "2", k: "il", tipo: "teto", amb: "Varanda coberta", x: 3450, y: 8513, z: 2750, va: 150, desc: "Ponto de luz no forro — Varanda coberta"},
    {id: "2-IL4", fl: "2", k: "il", tipo: "teto", amb: "Varanda coberta", x: 7050, y: 8513, z: 2750, va: 150, desc: "Ponto de luz no forro — Varanda coberta"},
    {id: "2-S1", fl: "2", k: "int", amb: "Varanda coberta", x: 5450, y: 10350, z: 1100, liga: ["2-IL1","2-IL2","2-IL3","2-IL4"], desc: "Interruptor simples — Varanda coberta"},
    {id: "2-T1", fl: "2", k: "tug", amb: "Varanda coberta", x: 1650, y: 6200, z: 1100, va: 600, molhada: true, desc: "TUG da bancada (600 VA) — Varanda coberta"},
    {id: "2-T2", fl: "2", k: "tug", amb: "Varanda coberta", x: 1650, y: 6500, z: 1100, va: 600, molhada: true, desc: "TUG da bancada (600 VA) — Varanda coberta"},
    {id: "2-T3", fl: "2", k: "tug", amb: "Varanda coberta", x: 1650, y: 3800, z: 1100, va: 600, molhada: true, desc: "TUG da bancada (600 VA) — Varanda coberta"},
    {id: "2-T4", fl: "2", k: "tug", amb: "Varanda coberta", x: 3961, y: 3000, z: 300, va: 100, molhada: true, desc: "TUG — Varanda coberta"},
    {id: "2-T5", fl: "2", k: "tug", amb: "Varanda coberta", x: 7350, y: 4434, z: 300, va: 100, molhada: true, desc: "TUG — Varanda coberta"},
    {id: "2-T6", fl: "2", k: "tug", amb: "Varanda coberta", x: 6493, y: 8600, z: 300, va: 100, molhada: true, desc: "TUG — Varanda coberta"},
    {id: "2-T7", fl: "2", k: "tug", amb: "Varanda coberta", x: 3150, y: 10007, z: 300, va: 100, molhada: true, desc: "TUG — Varanda coberta"},
    {id: "2-T8", fl: "2", k: "tug", amb: "Varanda coberta", x: 3000, y: 8166, z: 300, va: 100, molhada: true, desc: "TUG — Varanda coberta"},
    {id: "2-T9", fl: "2", k: "tug", amb: "Varanda coberta", x: 1650, y: 3361, z: 300, va: 100, molhada: true, desc: "TUG — Varanda coberta"},
    {id: "2-T10", fl: "2", k: "tug", amb: "Varanda coberta", x: 1650, y: 8150, z: 1100, va: 100, molhada: true, desc: "TUG da bancada — Varanda coberta"},
    {id: "2-IL5", fl: "2", k: "il", tipo: "teto", amb: "Lav.", x: 2325, y: 9550, z: 2750, va: 100, desc: "Ponto de luz no forro — Lav."},
    {id: "2-S2", fl: "2", k: "int", amb: "Lav.", x: 3000, y: 9700, z: 1100, liga: ["2-IL5"], desc: "Interruptor simples — Lav."},
    {id: "2-T11", fl: "2", k: "tug", amb: "Lav.", x: 1650, y: 8850, z: 1100, va: 600, molhada: true, desc: "TUG junto ao lavatório (≥ 0,60 m do box) — Lav."},
    {id: "2-IL6", fl: "2", k: "il", tipo: "arandela", amb: "Varanda descoberta", x: 5550, y: 10500, z: 2200, va: 180, desc: "Arandela — Varanda descoberta"},
    {id: "2-IL7", fl: "2", k: "il", tipo: "arandela", amb: "Varanda descoberta", x: 8850, y: 14550, z: 2200, va: 180, desc: "Arandela — Varanda descoberta"},
    {id: "2-IL8", fl: "2", k: "il", tipo: "arandela", amb: "Varanda descoberta", x: 150, y: 14550, z: 2200, va: 180, desc: "Arandela — Varanda descoberta"},
    {id: "2-S3", fl: "2", k: "int", amb: "Varanda descoberta", x: 5450, y: 10500, z: 1100, liga: ["2-IL6","2-IL7","2-IL8"], desc: "Interruptor simples — Varanda descoberta"},
    {id: "2-T12", fl: "2", k: "tug", amb: "Varanda descoberta", x: 6450, y: 10500, z: 600, va: 100, molhada: true, externa: true, desc: "TUG externa (IP44) — Varanda descoberta"},
    {id: "T-CH1", fl: "T", k: "tue", eq: "chuveiro", amb: "Suíte", x: 6950, y: 2990, z: 2200, va: 6500, v: 220, desc: "Chuveiro elétrico 6.500 W (220 V) — ponto T-CH2"},
    {id: "1-CH1", fl: "1", k: "tue", eq: "chuveiro", amb: "Suíte", x: 2125, y: 7530, z: 2200, va: 6500, v: 220, desc: "Chuveiro elétrico 6.500 W (220 V) — ponto 1-CH-S"},
    {id: "1-CH2", fl: "1", k: "tue", eq: "chuveiro", amb: "Banhº", x: 2625, y: 7620, z: 2200, va: 6500, v: 220, desc: "Chuveiro elétrico 6.500 W (220 V) — ponto 1-CH-B"},
    {id: "2-ML1", fl: "2", k: "tue", eq: "mlr", amb: "Área de serviço", x: 2100, y: 8610, z: 1100, va: 1200, v: 127, molhada: true, desc: "Máquina de lavar roupa (1.200 VA, 127 V)"},
    {id: "QDC", fl: "T", k: "qdc", amb: "Sala (pé da escada)", x: 5925, y: 8750, z: 1500, desc: "Quadro de distribuição (QDC) — à direita da porta do quarto, parede do quarto (lado da sala)"},
    {id: "QD1", fl: "1", k: "qdc", amb: "Circulação (chegada da escada)", x: 5925, y: 8750, z: 1500, desc: "Quadro de distribuição do 1º (QD-1) — acima do QDC, parede do quarto master (lado da circulação)"},
    {id: "QD2", fl: "2", k: "qdc", amb: "Varanda coberta (parede da escada)", x: 7100, y: 8600, z: 1500, desc: "Quadro de distribuição do 2º (QD-2) — parede da escada, lado da varanda coberta"},
    {id: "PE", fl: "T", k: "medidor", amb: "Muro da frente (quina esquerda)", x: 400, y: 19850, z: 1500, desc: "Padrão de entrada / medição (Enel) com haste de aterramento — quina do muro esquerdo com o da frente"},
    {id: "T-MO1", fl: "T", k: "tue", eq: "microondas", amb: "Cozinha", x: 4150, y: 6900, z: 1600, va: 1500, v: 127, molhada: true, desc: "Micro-ondas / forno (1.500 VA, 127 V)"},
    {id: "T-PT1", fl: "T", k: "tue", eq: "portao", amb: "Garagem (portão)", x: 4400, y: 19850, z: 400, va: 600, v: 127, externa: true, desc: "Motor do portão eletrônico ½ cv (600 VA)"},
    {id: "T-IL-E1", fl: "T", k: "il", tipo: "arandela", amb: "Fachada", x: 4650, y: 15000, z: 2200, va: 100, externa: true, desc: "Arandela externa — fachada, ao lado da porta"},
    {id: "T-IL-E2", fl: "T", k: "il", tipo: "arandela", amb: "Fachada", x: 6450, y: 15000, z: 2200, va: 100, externa: true, desc: "Arandela externa — fachada"},
    {id: "T-IL-E3", fl: "T", k: "il", tipo: "arandela", amb: "Quintal", x: 3950, y: 2850, z: 2200, va: 100, externa: true, desc: "Arandela externa — quintal (fundos)"},
    {id: "T-IL-E4", fl: "T", k: "il", tipo: "arandela", amb: "Corredor lateral", x: 1500, y: 6000, z: 2200, va: 100, externa: true, desc: "Arandela externa — corredor lateral"},
    {id: "T-S-E", fl: "T", k: "int", amb: "Sala", x: 4700, y: 14850, z: 1100, liga: ["T-IL-E1","T-IL-E2"], desc: "Interruptor das arandelas da fachada (junto à porta de entrada)"},
    {id: "T-S-Q", fl: "T", k: "int", amb: "Cozinha", x: 3025, y: 3000, z: 1100, liga: ["T-IL-E3","T-IL-E4"], desc: "Interruptor das arandelas do quintal e do corredor (junto à porta dos fundos) (mesma caixa do T-S1)", caixa: "T-S1"},
    {id: "T-T-E1", fl: "T", k: "tug", amb: "Quintal", x: 2600, y: 2850, z: 600, va: 100, molhada: true, externa: true, desc: "TUG externa IP44 — quintal"},
    {id: "T-IL-ESC", fl: "T", k: "il", tipo: "arandela", amb: "Escada", x: 8850, y: 9550, z: 2400, va: 100, desc: "Arandela da escada (térreo → 1º)"},
    {id: "T-S3a", fl: "T", k: "int3", amb: "Escada", x: 5560, y: 8750, z: 1100, liga: ["T-IL-ESC"], desc: "Interruptor paralelo — pé da escada (térreo)"},
    {id: "1-S3b", fl: "1", k: "int3", amb: "Circulação", x: 5560, y: 8750, z: 1100, liga: ["T-IL-ESC"], desc: "Interruptor paralelo — chegada da escada (1º)"},
    {id: "1-IL-ESC", fl: "1", k: "il", tipo: "arandela", amb: "Escada", x: 8850, y: 9550, z: 2900, va: 100, desc: "Arandela da escada (1º → 2º)"},
    {id: "1-S3a", fl: "1", k: "int3", amb: "Circulação", x: 5900, y: 10350, z: 1100, liga: ["1-IL-ESC"], desc: "Interruptor paralelo — pé da escada (1º)"},
    {id: "2-S3b", fl: "2", k: "int3", amb: "Varanda coberta", x: 6300, y: 8600, z: 1100, liga: ["1-IL-ESC"], desc: "Interruptor paralelo — chegada da escada (2º)"},
    {id: "T-TV1", fl: "T", k: "tug", amb: "Sala", x: 8850, y: 12427, z: 1800, va: 100, desc: "TUG da TV (1/3) a 1,80 m — parede da TV (divisa direita), atrás do painel"},
    {id: "T-TV2", fl: "T", k: "tug", amb: "Sala", x: 8850, y: 12627, z: 1800, va: 100, desc: "TUG da TV (2/3) a 1,80 m — parede da TV (divisa direita), atrás do painel"},
    {id: "T-TV3", fl: "T", k: "tug", amb: "Sala", x: 8850, y: 12827, z: 1800, va: 100, desc: "TUG da TV (3/3) a 1,80 m — parede da TV (divisa direita), atrás do painel"},
    {id: "T-AC2", fl: "T", k: "tue", eq: "ac", amb: "Sala", x: 8850, y: 14350, z: 2200, va: 2000, v: 220, desc: "Ar-condicionado split 18.000 BTU/h (2.000 VA, 220 V) — Sala — parede da direita, junto à fachada; condensadora na fachada da frente"},
    {id: "T-T-RT", fl: "T", k: "tug", amb: "Sala", x: 4600, y: 14550, z: 2450, va: 100, desc: "Tomada no forro para o roteador Wi-Fi (junto ao ponto de rede)"},
    {id: "T-T-QDT", fl: "T", k: "tug", amb: "Sala (pé da escada)", x: 7000, y: 8750, z: 1500, va: 100, desc: "TUG do roteador / ONT da fibra (ao lado do QDT)"},
    {id: "CXT", fl: "T", k: "tel", tel: "entrada", amb: "Muro esquerdo (frente)", x: 150, y: 19300, z: 1500, desc: "Caixa de entrada da fibra (operadora) — muro esquerdo, ao lado do padrão"},
    {id: "CPT", fl: "T", k: "tel", tel: "passagem", amb: "Garagem", x: 2600, y: 10500, z: 300, desc: "Caixa de passagem 4×4 da fibra — parede do lavabo, lado da garagem"},
    {id: "QDT", fl: "T", k: "tel", tel: "qdt", amb: "Sala (sob a escada)", x: 6650, y: 8750, z: 1500, desc: "Quadro de telecom (QDT) 40×40 — ONT da fibra, roteador e distribuição Cat6"},
    {id: "T-RJ1", fl: "T", k: "tel", tel: "rj", amb: "Sala", x: 8850, y: 13027, z: 1800, desc: "Ponto de rede RJ45 (TV) a 1,80 m — Sala, ao lado das tomadas da TV"},
    {id: "T-RJ2", fl: "T", k: "tel", tel: "rj", amb: "Quarto", x: 4300, y: 6450, z: 300, desc: "Ponto de rede RJ45 — Quarto"},
    {id: "T-RT1", fl: "T", k: "tel", tel: "roteador", amb: "Sala", x: 4600, y: 14550, z: 2450, desc: "Ponto no forro para o roteador Wi-Fi (Cat6 do QDT + tomada no teto) — Sala, depois da 2ª janela da parede da garagem"},
    {id: "1-RJ1", fl: "1", k: "tel", tel: "rj", amb: "Quarto Master", x: 3150, y: 7063, z: 300, desc: "Ponto de rede RJ45 — Quarto Master"},
    {id: "1-RJ2", fl: "1", k: "tel", tel: "rj", amb: "Quarto 1", x: 4150, y: 13163, z: 300, desc: "Ponto de rede RJ45 — Quarto 1"},
    {id: "1-RJ3", fl: "1", k: "tel", tel: "rj", amb: "Quarto 2", x: 4300, y: 11975, z: 300, desc: "Ponto de rede RJ45 — Quarto 2"},
    {id: "1-AP1", fl: "1", k: "tel", tel: "ap", amb: "Circulação", x: 4700, y: 9550, z: 2850, desc: "Ponto de Wi-Fi no forro (access point) — Circulação do 1º"},
    {id: "2-RJ1", fl: "2", k: "tel", tel: "rj", amb: "Varanda coberta", x: 7350, y: 7800, z: 300, desc: "Ponto de rede RJ45 (TV) — Varanda coberta"},
    {id: "2-AP1", fl: "2", k: "tel", tel: "ap", amb: "Varanda coberta", x: 5250, y: 6700, z: 2750, desc: "Ponto de Wi-Fi no forro (access point) — Varanda coberta"},
  ];
  // </PONTOS>
  const PBY = Object.fromEntries(PONTOS.map((p) => [p.id, p]));

  // ================================================================================================ tabelas NBR 5410
  // Capacidade de condução (A), cobre/PVC 70 °C, método B1 (eletroduto embutido em alvenaria) — Tabela 36
  const IZ2 = { 1.5: 17.5, 2.5: 24, 4: 32, 6: 41, 10: 57, 16: 76, 25: 101, 35: 125, 50: 151 }; // 2 condutores carregados
  const IZ3 = { 1.5: 15.5, 2.5: 21, 4: 28, 6: 36, 10: 50, 16: 68, 25: 89, 35: 110, 50: 134 };  // 3 condutores carregados
  // Ramal principal: cabo 0,6/1 kV com isolação EPR/XLPE 90 °C (obrigatório no trecho enterrado — NBR 5410 6.2.11.6),
  // 3 condutores carregados. Vale o trecho mais desfavorável: enterrado em eletroduto (método D, Tabela 37), com o
  // fator do solo a 25 °C (Tabela 40: 0,96). Na laje (B1) a capacidade é maior.
  const IZ_RAMAL_D = { 6: 46, 10: 61, 16: 79, 25: 101, 35: 122, 50: 144 };
  const FCT_SOLO = 0.96;
  const SECOES = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50];
  const DISJ = [10, 16, 20, 25, 32, 40, 50, 63, 70, 80, 100];
  // Fatores de demanda usuais das concessionárias (iluminação + TUG em kW; TUE pelo número de aparelhos)
  const FD_IT = [[1, 0.86], [2, 0.75], [3, 0.66], [4, 0.59], [5, 0.52], [6, 0.45], [7, 0.4], [8, 0.35], [9, 0.31], [10, 0.27], [1e9, 0.24]];
  const FD_TUE = [1, 1, 1, 0.84, 0.76, 0.7, 0.65, 0.6, 0.57, 0.54, 0.52, 0.49, 0.48, 0.46, 0.45, 0.44];
  const fmtm = (mm, d = 2) => (mm / 1000).toFixed(d).replace('.', ',');
  const fmtn = (v, d = 2) => (+v).toFixed(d).replace('.', ',');

  // ================================================================================================ circuitos
  // Separação (NBR 5410 9.5.3): iluminação e tomadas em circuitos distintos; TUE com corrente > 10 A ou fixo em
  // circuito próprio; tomadas de cozinha/serviço e de banheiros separadas das demais; cada circuito com folga.
  // VA por circuito: iluminação e tomadas até 16 A em 127 V (2.000 VA, cabo de 2,5 mm²) no térreo, ligadas direto
  // abaixo do padrão; nos andares as tomadas de uso geral ficam em 10 A (1.270 VA), que dá folga à
  // seletividade com o padrão de 70 A; ar-condicionados em 220 V agrupados até 16 A (3.520 VA) — cada aparelho tem
  // menos de 10 A, então pode dividir o circuito (NBR 5410 9.5.3.1)
  const CAP = { il: 2000, tug: 2000, tg: 1270, ac: 3520 };
  // quadro de 24 módulos (20 a 25 disjuntores) já comprado pela obra. Com cada circuito no quadro do seu andar, o térreo
  // e o 1º passam de 30 módulos (com a reserva da NBR 5410, Tabela 59); ele fica no 2º, com folga, e o térreo e o 1º
  // recebem quadros dimensionados pela quantidade de circuitos
  const COMPRADO = { board: '2', modulos: 24 };
  // disjuntor geral de cada quadro de andar: mínimo de 25 A (decisão da obra, out/2026), com folga para o uso do andar
  // (secadores, ferro e aquecedor ao mesmo tempo)
  const DISJ_ANDAR = 25;
  // Sobrecarga entre o disjuntor do andar e o padrão: regra prática dos fabricantes — as curvas térmicas não se cruzam
  // quando o de cima tem pelo menos 1,6 × o In do de baixo. A conta rígida (1,45 × In do andar + o resto da casa no pico
  // ≤ 1,13 × In do padrão) fica no memorial como o caso raro em que os dois podem desarmar juntos.
  const RAZAO_SOBRE = 1.6;
  // nos andares, iluminação e tomadas ficam atrás do disjuntor geral do quadro do andar: circuitos de até 10 A (1.270 VA)
  const capFl = (fl, cap) => (fl === 'T' ? cap : Math.min(cap, CAP.tg));
  const FL_NAME = { T: 'térreo', 1: '1º pav.', 2: '2º pav.' };
  const EQ_NAME = { chuveiro: 'Chuveiro', ac: 'Ar-condicionado', microondas: 'Micro-ondas', mlr: 'Máquina de lavar', portao: 'Portão eletrônico' };
  function buildCircuits() {
    const C = [];
    /** Divide os pontos (na ordem dos cômodos) em k circuitos de carga parecida, cada um até `cap`. */
    const group = (key, tipo, desc, list, cap, extra) => {
      if (!list.length) return;
      const tot = list.reduce((s, p) => s + (p.va || 0), 0);
      // k circuitos de carga parecida (alvo = total ÷ k); se a divisão gulosa precisar de mais, tenta com k + 1
      const dividir = (k) => {
        const alvo = tot / k, G = [];
        let g = null;
        list.forEach((p) => {
          if (!g || g.va + (p.va || 0) > cap || (g.va >= alvo * 0.95 && G.length < k)) G.push((g = { va: 0, pts: [] }));
          g.pts.push(p);
          g.va += p.va || 0;
        });
        return G;
      };
      let k = Math.ceil(tot / cap), G = dividir(k);
      while (G.length > k) G = dividir(++k);
      G.forEach((g, i) => {
        const c = Object.assign({ n: 0, key: key + i, tipo, desc, v: VFN, pts: g.pts.map((p) => p.id), va: g.va }, extra || {});
        g.pts.forEach((p) => (p.circ = c));
        C.push(c);
      });
    };
    // iluminação: um circuito a cada dois cômodos (externas juntas); tomadas: um circuito por cômodo (a cozinha e a
    // bancada da varanda gourmet, exclusivas, NBR 5410 9.5.3.2); o motor do portão vai com as tomadas da garagem
    const PARES_IL = {
      T: [['Cozinha', 'Desp.'], ['Suíte', 'Quarto'], ['Lav.', 'Garagem'], ['Sala', 'Escada'], ['Fachada', 'Quintal', 'Corredor lateral']],
      1: [['Closet', 'Escritório', 'Quarto Master'], ['Suíte', 'Banhº'], ['Circulação', 'Escada'], ['Quarto 1', 'Quarto 2'], ['Varanda']],
      2: [['Varanda coberta', 'Lav.'], ['Varanda descoberta']],
    };
    const comodo = (p) => p.amb.replace(/\s*\(.*\)\s*$/, ''); // "Garagem (portão)" → "Garagem"
    ['T', '1', '2'].forEach((fl) => {
      const P = PONTOS.filter((p) => p.fl === fl);
      const il = P.filter((p) => p.k === 'il');
      const pares = PARES_IL[fl].slice();
      // cômodo com luz que não está na lista: forma par com o seguinte
      const soltos = [...new Set(il.map(comodo))].filter((a) => !pares.some((g) => g.includes(a)));
      for (let i = 0; i < soltos.length; i += 2) pares.push(soltos.slice(i, i + 2));
      pares.forEach((g, i) => group('il' + fl + '-' + i, 'il', 'Iluminação — ' + g.join(' + ') + ' (' + FL_NAME[fl] + ')', il.filter((p) => g.includes(comodo(p))), capFl(fl, CAP.il)));
      const tug = P.filter((p) => p.k === 'tug' || p.eq === 'portao');
      [...new Set(tug.map(comodo))].forEach((a, i) => {
        // no cômodo, as de 600 VA primeiro (bancada, banheiro), depois as de uso geral
        const L = tug.filter((p) => comodo(p) === a).sort((x, y) => (y.va || 0) - (x.va || 0));
        group('tg' + fl + '-' + i, 'tug', 'Tomadas — ' + a + ' (' + FL_NAME[fl] + ')', L, capFl(fl, CAP.tug));
      });
      group('ac' + fl, 'tue', 'Ar-condicionado — ' + FL_NAME[fl], P.filter((p) => p.eq === 'ac'), CAP.ac, { v: VFF, eq: 'ac' });
    });
    // circuitos de um mesmo cômodo divididos por carga: numera (1/2, 2/2)
    const porDesc = {};
    C.forEach((c) => (porDesc[c.desc] = (porDesc[c.desc] || []).concat(c)));
    Object.values(porDesc).filter((L) => L.length > 1).forEach((L) => L.forEach((c, i) => (c.desc = c.desc.replace(' (', ' ' + (i + 1) + '/' + L.length + ' ('))));
    C.filter((c) => c.eq === 'ac').forEach((c) => {
      const ambs = [...new Set(c.pts.map((id) => PBY[id].amb))];
      c.desc = 'Ar-condicionado — ' + ambs.join(' + ') + ' (' + FL_NAME[PBY[c.pts[0]].fl] + ')';
    });
    PONTOS.filter((p) => p.k === 'tue' && !p.circ).forEach((p) => {
      const c = { n: 0, key: p.id, tipo: 'tue', desc: EQ_NAME[p.eq] + ' — ' + p.amb + ' (' + FL_NAME[p.fl] + ')', v: p.v || VFN, pts: [p.id], va: p.va, eq: p.eq };
      p.circ = c;
      C.push(c);
    });
    // interruptores seguem o circuito da primeira lâmpada que comandam
    PONTOS.filter((p) => p.k === 'int' || p.k === 'int3').forEach((p) => {
      const l = PBY[(p.liga || [])[0]];
      if (l && l.circ) (p.circ = l.circ), l.circ.pts.push(p.id);
    });
    const order = { il: 0, tug: 1, tue: 2 };
    const flr = (c) => ({ T: 0, 1: 1, 2: 2 })[PBY[c.pts[0]].fl];
    C.forEach((c) => (c.fl = PBY[c.pts[0]].fl));
    // cada circuito sai do quadro do seu andar (manutenção por andar: nenhum circuito de um pavimento no quadro de outro).
    // Ordem de desarme:
    // circuito → disjuntor geral do quadro do andar → padrão. O disjuntor geral de cada andar fica no próprio quadro do
    // andar e protege iluminação e tomadas (circuitos de até 10 A, curva B); chuveiros e ar-condicionados (grandes
    // demais para caberem abaixo de um disjuntor de andar seletivo com o padrão de 70 A) ligam no mesmo quadro, antes
    // desse disjuntor. O alimentador de cada andar é protegido pelo disjuntor do padrão (cabo com Iz ≥ In do padrão).
    C.forEach((c) => (c.board = c.fl));
    C.forEach((c) => (c.curva = c.tipo === 'tue' ? 'C' : 'B'));
    const brd = { T: 0, 1: 1, 2: 2 };
    C.sort((a, b) => brd[a.board] - brd[b.board] || flr(a) - flr(b) || order[a.tipo] - order[b.tipo] || (a.v - b.v) || a.key.localeCompare(b.key, 'pt', { numeric: true }));
    C.forEach((c, i) => (c.n = i + 1));
    return C;
  }
  const CIRC = buildCircuits();

  // ------------------------------------------------------------------ fases (127 V numa fase; 220 V entre duas)
  const FATORES = {
    il: { fu: 0.4, fs: 0.6, nome: 'Iluminação', obs: 'LED consome ~40 % da carga mínima da NBR; 60 % das luzes acesas' },
    tug: { fu: 1, fs: 0.15, nome: 'Tomadas de uso geral (100 VA)', obs: 'carregadores, TV, notebook…: poucos ao mesmo tempo' },
    tug600: { fu: 1, fs: 0.3, nome: 'Tomadas de bancada e banheiro (600 VA)', obs: 'liquidificador, cafeteira, secador: uso curto' },
    ac: { fu: 0.8, fs: 0.8, nome: 'Ar-condicionado', obs: '4 dos 5 ligados (sala e quartos); compressor não fica 100 % do tempo' },
    microondas: { fu: 1, fs: 0.3, nome: 'Micro-ondas', obs: 'uso de poucos minutos' },
    mlr: { fu: 0.6, fs: 0.5, nome: 'Máquina de lavar', obs: 'ciclo com aquecimento só parte do tempo' },
    portao: { fu: 1, fs: 0.05, nome: 'Portão', obs: 'segundos por acionamento' },
  };
  /** Corrente realista do circuito (Fu × Fs), usada no equilíbrio das fases e na seletividade. */
  /** Fatores de cada ponto (um circuito de tomadas pode juntar tomadas de 100 VA, de 600 VA e o motor do portão). */
  const kPt = (p) => (p.k === 'il' ? FATORES.il : p.eq === 'ac' ? FATORES.ac : p.k === 'tue' ? FATORES[p.eq] : p.va >= 600 ? FATORES.tug600 : FATORES.tug);
  /** Corrente realista do circuito (A): Σ VA × Fu × Fs dos pontos ÷ tensão (chuveiros à parte). */
  const ibReal = (c) => c.pts.reduce((s2, id) => { const p = PBY[id], k = p.va ? kPt(p) : null; return k ? s2 + p.va * k.fu * k.fs : s2; }, 0) / c.v;
  // Chuveiros primeiro, cada um num par de fases diferente (AB, BC, CA): dois ligados juntos nunca somam 2 × 34 A nas
  // mesmas duas fases. Os demais circuitos equilibram cada quadro partindo da carga dos chuveiros daquele quadro.
  CIRC.filter((c) => c.eq === 'chuveiro').forEach((c, i) => (c.fases = ['AB', 'BC', 'CA'][i % 3]));
  function balance(list, real0) {
    // equilibra a corrente realista (o que de fato circula); chuveiros, um de cada vez em pares diferentes, são simétricos
    const real = real0 || { A: 0, B: 0, C: 0 };
    const w = ibReal;
    list.filter((c) => c.eq !== 'chuveiro').sort((a, b) => w(b) - w(a)).forEach((c) => {
      if (c.v === VFF) {
        const pair = [['A', 'B'], ['B', 'C'], ['C', 'A']].sort((p, q) => real[p[0]] + real[p[1]] - (real[q[0]] + real[q[1]]))[0];
        c.fases = pair.join('');
        pair.forEach((f) => (real[f] += w(c)));
      } else {
        const f = ['A', 'B', 'C'].sort((p, q) => real[p] - real[q])[0];
        c.fases = f;
        real[f] += w(c);
      }
    });
    return real;
  }
  // equilíbrio da casa toda (todos os circuitos ficam logo abaixo do padrão; cada quadro é trifásico); a carga de cada
  // quadro é a soma dos seus circuitos
  // primeiro a iluminação e as tomadas de cada andar (atrás do disjuntor do andar) equilibradas entre si — o disjuntor do
  // andar fica com carga parecida nas 3 fases —, depois os circuitos ligados direto, sobre a soma
  const atrasDe = (c) => c.board !== 'T' && (c.tipo !== 'tue' || c.eq === 'mlr');
  const realTot = { A: 0, B: 0, C: 0 };
  ['1', '2'].forEach((b) => { const r = balance(CIRC.filter((c) => c.board === b && atrasDe(c))); ['A', 'B', 'C'].forEach((f) => (realTot[f] += r[f])); });
  balance(CIRC.filter((c) => !atrasDe(c)), realTot);
  const loadOf = (list) => { const l = { A: 0, B: 0, C: 0 }; list.forEach((c) => c.fases.split('').forEach((f) => (l[f] += c.v === VFF ? c.va / 2 : c.va))); return l; };
  const FASES_Q = Object.fromEntries(['T', '1', '2'].map((b) => [b, loadOf(CIRC.filter((c) => c.board === b))]));
  const FASES = ['A', 'B', 'C'].reduce((o, f) => ((o[f] = FASES_Q.T[f] + FASES_Q[1][f] + FASES_Q[2][f]), o), {});

  // ------------------------------------------------------------------ caminhos (laje + descidas) e comprimentos
  const man = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  // na laje o eletroduto corrugado vai em linha reta entre as caixas (sem a curva do "L"); nas paredes, só na vertical
  const hyp = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const polyLen = (P) => P.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - P[i][0], q[1] - P[i][1], q[2] - P[i][2]), 0);
  /** Árvore (Prim, em linha reta na laje) ligando a prumada do quadro aos pontos do circuito naquele pavimento. */
  function tree(fl, ids, riser) {
    const r = (riser || RISER)[fl];
    const root = { id: 'R' + fl, x: r.x, y: r.y, z: TT[fl], fl, root: true };
    const nodes = [root].concat(ids.map((id) => PBY[id]));
    const inT = new Set([0]), edges = [], dist = nodes.map((n) => hyp(n, root)), par = nodes.map(() => 0);
    while (inT.size < nodes.length) {
      let bi = -1;
      nodes.forEach((n, i) => { if (!inT.has(i) && (bi < 0 || dist[i] < dist[bi])) bi = i; });
      inT.add(bi);
      edges.push({ a: nodes[par[bi]], b: nodes[bi], L: hyp(nodes[par[bi]], nodes[bi]) });
      nodes.forEach((n, i) => { if (!inT.has(i)) { const d = hyp(n, nodes[bi]); if (d < dist[i]) (dist[i] = d), (par[i] = bi); } });
    }
    return { root, edges };
  }
  /** Do quadro do circuito (centro a 1,50 m) até a laje do pavimento `fl` (o mesmo, ou outro no caso da escada). */
  const rise = (fl, board) => Math.abs(LEVEL[fl] + TT[fl] - (LEVEL[board || fl] + 1500)) + man(BOARDS[board || fl], BOARDS[fl]); // sobe (ou desce, se o quadro é do andar de cima)
  /** Comprimentos de um circuito saindo do quadro `board` (eletroduto e caminho até o ponto mais distante). */
  function lengths(c, board) {
    const byFl = {};
    let conduite = 0, Lmax = 0;
    c.pts.forEach((id) => {
      const p = PBY[id];
      if (coberto(p)) return (byFl[p.fl] = byFl[p.fl] || []).push(id);
      const L = plen(baixo(p, p.fl)) + (p.fl !== board ? LEVEL[p.fl] - LEVEL[board] : 0);
      conduite += L;
      Lmax = Math.max(Lmax, L);
    });
    Object.keys(byFl).forEach((fl) => {
      const t = tree(fl, byFl[fl], fl === board ? { [fl]: BOARDS[board] } : board === 'T' && fl !== 'T' ? { [fl]: fl === '2' ? { x: 6400, y: 8750 } : QDC_XY } : RISER);
      const depth = new Map([[t.root, 0]]);
      t.edges.forEach((e) => depth.set(e.b, depth.get(e.a) + e.L));
      const up = board === 'T' && fl !== 'T' ? LEVEL[fl] + TT[fl] - 1500 + (fl === '2' ? 475 : 0) : rise(fl, board);
      conduite += t.edges.reduce((a, e) => a + e.L, 0) + byFl[fl].reduce((a, id) => a + Math.max(0, TT[PBY[id].fl] - zCx(PBY[id])), 0) + up;
      byFl[fl].forEach((id) => (Lmax = Math.max(Lmax, up + depth.get(PBY[id]) + Math.max(0, TT[PBY[id].fl] - PBY[id].z))));
    });
    return { conduite, Lmax };
  }
  /** Caminho por baixo, do quadro do andar até um ponto descoberto (z relativo ao piso do andar). */
  function baixo(p, board) {
    const B = BOARDS[board], z = Z_BAIXO[p.fl], yy = p.y > B.y ? p.y - 200 : p.y + 200;
    return [[B.x, B.y, 1150], [B.x, B.y, z], [B.x, yy, z], [p.x, yy, z], [p.x, p.y, z], [p.x, p.y, p.z]];
  }
  const plen = (P) => P.slice(1).reduce((s2, q, i) => s2 + Math.abs(q[0] - P[i][0]) + Math.abs(q[1] - P[i][1]) + Math.abs(q[2] - P[i][2]), 0);
  function routeCircuit(c) {
    // pontos descobertos saem do circuito da laje e vão por baixo
    c.baixo = c.pts.filter((id) => !coberto(PBY[id]) && PBY[id].fl === c.board).map((id) => ({ id, fl: PBY[id].fl, path: baixo(PBY[id], c.board) }));
    const fora = new Set(c.baixo.map((b) => b.id));
    const byFl = {};
    c.pts.filter((id) => !fora.has(id)).forEach((id) => (byFl[PBY[id].fl] = byFl[PBY[id].fl] || []).push(id));
    c.trees = {};
    let horiz = 0, drops = 0, risers = 0, Lmax = 0;
    Object.keys(byFl).forEach((fl) => {
      const t = tree(fl, byFl[fl]);
      c.trees[fl] = t;
      horiz += t.edges.reduce((s, e) => s + e.L, 0);
      drops += byFl[fl].reduce((s, id) => s + Math.max(0, TT[PBY[id].fl] - zCx(PBY[id])), 0);
      risers += rise(fl, c.board);
      // caminho até o ponto mais distante (para a queda de tensão)
      const depth = new Map([[t.root, 0]]);
      t.edges.forEach((e) => depth.set(e.b, depth.get(e.a) + e.L));
      byFl[fl].forEach((id) => (Lmax = Math.max(Lmax, rise(fl, c.board) + depth.get(PBY[id]) + Math.max(0, TT[PBY[id].fl] - PBY[id].z))));
    });
    c.baixo.forEach((b) => ((horiz += plen(b.path)), (Lmax = Math.max(Lmax, plen(b.path)))));
    c.conduite = horiz + drops + risers; // mm de eletroduto do circuito
    Object.assign(c, { horiz, drops, risers });
    c.Lmax = Lmax;
    c.enterrado = c.baixo.filter((b) => b.fl === 'T').reduce((s2, b) => s2 + plen(b.path.slice(1, -1)), 0);
    c.cond = c.tipo === 'il' ? 3 : 3; // F + N (ou F + F) + PE; retornos contados à parte
    c.retorno = c.tipo === 'il' ? c.pts.filter((id) => /int/.test(PBY[id].k)).reduce((s, id) => s + (TT[PBY[id].fl] - PBY[id].z), 0) * 1 : 0;
    c.unico = lengths(c, 'T'); // o mesmo circuito saindo de um quadro só, no térreo (para comparar)
  }
  CIRC.forEach(routeCircuit);

  // ------------------------------------------------------------------ rede de dados (Cat6 em estrela a partir do QDT)
  function telNet() {
    const pts = PONTOS.filter((p) => p.k === 'tel' && (p.tel === 'rj' || p.tel === 'ap' || p.tel === 'roteador'));
    const trees = {}, cabos = [];
    ['T', '1', '2'].forEach((fl) => {
      const ids = pts.filter((p) => p.fl === fl).map((p) => p.id);
      if (!ids.length) return;
      const t = tree(fl, ids, TEL_RISER);
      trees[fl] = t;
      const depth = new Map([[t.root, 0]]);
      t.edges.forEach((e) => depth.set(e.b, depth.get(e.a) + e.L));
      ids.forEach((id) => {
        const p = PBY[id];
        // cada ponto tem seu cabo do QDT: prumada + caminho na laje + descida + 3 m de folga (patch no QDT)
        cabos.push({ id, L: LEVEL[fl] + TT[fl] - 1500 + depth.get(p) + Math.max(0, TT[p.fl] - p.z) + 3000 });
      });
    });
    const conduite = Object.keys(trees).reduce((s, fl) => s + trees[fl].edges.reduce((a, e) => a + e.L, 0) + pts.filter((p) => p.fl === fl).reduce((a, p) => a + Math.max(0, TT[p.fl] - zCx(p)), 0) + (LEVEL[fl] + TT[fl] - 1500), 0);
    return { pts, trees, cabos, conduite, entrada: polyLen(TEL_ROUTE) };
  }
  const TEL = telNet();

  // ------------------------------------------------------------------ caixas de passagem (NBR 5410 6.2.11.1.6)
  // Entre duas caixas (ou entre o quadro e uma caixa), um trecho contínuo de eletroduto tem no máximo 15 m em linhas
  // internas e 30 m em externas, menos 3 m para cada curva de 90°, e no máximo 3 curvas (270°). A rede segue o limite
  // mais apertado do cabeamento estruturado: no máximo 2 curvas. Onde o trecho passa disso entra uma caixa de passagem:
  // na laje (tampa cega no teto), enterrada (tampa no piso) ou na parede.
  const LIM_INT = 15000, LIM_EXT = 30000, LIM_CURVA = 3000;
  const len3 = (P) => P.slice(1).reduce((s2, q, i) => s2 + Math.hypot(q[0] - P[i][0], q[1] - P[i][1], q[2] - P[i][2]), 0);
  const limpa = (P) => P.filter((q, i) => i === 0 || Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1], q[2] - P[i - 1][2]) > 1);
  function curvasDe(P) {
    let n = 0;
    for (let i = 1; i < P.length - 1; i++) {
      const u = [0, 1, 2].map((k) => P[i][k] - P[i - 1][k]), v = [0, 1, 2].map((k) => P[i + 1][k] - P[i][k]);
      const cr = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
      if (cr > 1e-6 * Math.hypot(...u) * Math.hypot(...v)) n++;
    }
    return n;
  }
  /** O trecho entre caixas cumpre o limite? ext: linha externa (30 m); maxC: curvas permitidas. */
  const cabe = (P, ext, maxC) => { const c = curvasDe(P); return c <= (maxC || 3) && len3(P) <= (ext ? LIM_EXT : LIM_INT) - LIM_CURVA * c; };
  /**
   * Caixas de passagem num percurso ortogonal (alimentadores, entradas, circuitos por baixo do piso). Candidatas: os
   * vértices, o meio de cada trecho e, nos trechos enterrados, o ponto logo fora da casa (30 cm além da fachada) — uma
   * caixa enterrada dentro de casa (tampa no piso da sala ou da garagem) só entra se não houver outra saída.
   */
  function caixasPercurso(P, ext, maxC, fl, prof, pesoLaje) {
    P = limpa(P);
    // ext: limite de linha externa (30 m) — fixo, ou decidido trecho a trecho (enterrado/fora da casa)
    const ex = (R) => (typeof ext === 'function' ? ext(R) : ext);
    if (cabe(P, ex(P), maxC)) return [];
    const cands = [];
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i];
      // vértice acima do piso junto a uma prumada: a caixa fica na parede, logo abaixo da laje
      if (i < P.length - 1) cands.push({ i, q: b.concat(b[2] >= 0 && (Math.abs(a[2] - b[2]) > 1 || Math.abs(P[i + 1][2] - b[2]) > 1) ? ['parede'] : []), vert: true });
      cands.push({ i, q: [0, 1, 2].map((k) => (a[k] + b[k]) / 2) });
      // prumada que sai de baixo do piso: caixa na parede a 0,30 m do piso
      if (a[0] === b[0] && a[1] === b[1] && Math.min(a[2], b[2]) < 0 && Math.max(a[2], b[2]) > 300) cands.push({ i, q: [a[0], a[1], 300, 'parede'] });
      if (fl && a[2] < 0 && b[2] < 0) (COBERTO[fl] || []).forEach((r) => [[0, r[0] - 300], [0, r[2] + 300], [1, r[1] - 300], [1, r[3] + 300]].forEach(([k, v]) => {
        const lo = Math.min(a[k], b[k]), hi = Math.max(a[k], b[k]);
        if (a[k] !== b[k] && v > lo + 1 && v < hi - 1) { const u = (v - a[k]) / (b[k] - a[k]); cands.push({ i, q: [0, 1, 2].map((kk) => a[kk] + (b[kk] - a[kk]) * u) }); }
      }));
    }
    // caixa enterrada dentro de casa (tampa no piso da sala ou da garagem) conta como 3 caixas: só entra sem outra saída
    // pesoLaje: para cabos grossos (ramal, alimentadores), caixa no meio da laje pesa mais que na parede (sobre viga)
    const peso = (q) => (fl && q[2] < 0 && coberto({ fl, x: q[0], y: q[1] }) ? 3 : pesoLaje && q[2] >= 0 && q[3] !== 'parede' ? pesoLaje : 1);
    const custo = (L) => L.reduce((s2, q) => s2 + peso(q), 0);
    const d = prof || 0;
    let best = null;
    cands.forEach((c) => {
      const q0 = c.q.slice(0, 3);
      const A = P.slice(0, c.i).concat([q0]), B = [q0].concat(P.slice(c.vert ? c.i + 1 : c.i));
      const okA = cabe(limpa(A), ex(A), maxC), okB = cabe(limpa(B), ex(B), maxC);
      if (d >= 3 && !(okA && okB)) return;
      const r = (okA ? [] : caixasPercurso(A, ext, maxC, fl, d + 1, pesoLaje)).concat([c.q], okB ? [] : caixasPercurso(B, ext, maxC, fl, d + 1, pesoLaje));
      if (r.includes(null)) return;
      const v = custo(r) * 1e6 + Math.max(len3(A) + LIM_CURVA * curvasDe(limpa(A)), len3(B) + LIM_CURVA * curvasDe(limpa(B)));
      if (!best || v < best.v) best = { v, r };
    });
    return best ? best.r : [null];
  }
  /** Percurso de um trecho da árvore: sobe da caixa de origem até a laje, segue reto na laje e desce à caixa de destino. */
  const trechoArv = (e, fl) => limpa([[e.a.x, e.a.y, e.a.root ? 1500 : zCx(e.a)], [e.a.x, e.a.y, TT[fl]], [e.b.x, e.b.y, TT[fl]], [e.b.x, e.b.y, zCx(e.b)]]);
  /** Caixas na laje ao longo do trecho reto, o mínimo que faça cada parte caber (subida e descida contam 1 curva cada). */
  function caixasLaje(e, fl, maxC) {
    const P = trechoArv(e, fl);
    if (cabe(P, false, maxC)) return [];
    const up = e.a.root ? TT[fl] - 1500 : TT[fl] - zCx(e.a), dn = TT[fl] - zCx(e.b), h = hyp(e.a, e.b);
    const c1 = LIM_INT - (up > 0 ? LIM_CURVA + up : 0), cL = LIM_INT - (dn > 0 ? LIM_CURVA + dn : 0);
    let k = 1;
    while (c1 + cL + LIM_INT * (k - 1) < h && k < 10) k++;
    const caps = [c1].concat(Array(k - 1).fill(LIM_INT), [cL]), tot = caps.reduce((a, b) => a + b, 0);
    const out = [];
    let acc = 0;
    for (let i = 0; i < k; i++) {
      acc += (caps[i] * h) / tot;
      const u = acc / h;
      out.push([e.a.x + (e.b.x - e.a.x) * u, e.a.y + (e.b.y - e.a.y) * u, TT[fl]]);
    }
    return out;
  }
  // taxa de ocupação dos eletrodutos (NBR 5410 6.2.11.1.6): ≤ 53 % com 1 condutor, 31 % com 2 e 40 % com 3 ou mais.
  // Diâmetros típicos de catálogo: externo do cabo flexível 750 V e interno do eletroduto corrugado (mm).
  const OD = { 1.5: 3.0, 2.5: 3.6, 4: 4.2, 6: 4.9, 10: 6.4, 16: 7.6, 25: 9.6 }, OD_EPR16 = 10.5;
  const DI = { 20: 15.0, 25: 19.0, 32: 24.5, 50: 40.5 };
  const OCUPACAO = [
    { caso: 'Laje e subidas: 3 circuitos de tomadas (F + N + PE de 2,5 mm² cada)', dn: 25, cabos: [[9, OD[2.5]]] },
    { caso: 'Laje: 3 circuitos de iluminação (F + N + PE de 1,5 mm²) + 2 retornos', dn: 25, cabos: [[11, OD[1.5]]] },
    { caso: 'Descida até a caixa de parede: um circuito de 2,5 mm² (F + N + PE)', dn: 20, cabos: [[3, OD[2.5]]] },
    { caso: 'Descida de interruptor paralelo: fase + 2 retornos + PE de 1,5 mm²', dn: 20, cabos: [[4, OD[1.5]]] },
    { caso: 'Chuveiro: F + F + PE de 6 mm² (exclusivo)', dn: 25, cabos: [[3, OD[6]]] },
    { caso: 'Alimentador de andar: 3 F + N de 25 mm² + PE de 16 mm²', dn: 50, cabos: [[4, OD[25]], [1, OD[16]]] },
    { caso: 'Ramal: 3 F + N + PE de 16 mm², 0,6/1 kV EPR (PEAD Ø 50)', dn: 50, cabos: [[5, OD_EPR16]] },
    { caso: '(para comparar) 3 circuitos de tomadas num DN 20', dn: 20, cabos: [[9, OD[2.5]]], comparar: true },
  ].map((o) => {
    const n = o.cabos.reduce((s2, [k]) => s2 + k, 0), area = o.cabos.reduce((s2, [k, d]) => s2 + (k * Math.PI * d * d) / 4, 0);
    const taxa = area / ((Math.PI * DI[o.dn] * DI[o.dn]) / 4), lim = n === 1 ? 0.53 : n === 2 ? 0.31 : 0.4;
    return Object.assign(o, { n, taxa, lim, ok: taxa <= lim });
  });
  const CAIXAS = [];
  /** Registra uma caixa (posições iguais no mesmo pavimento viram uma caixa só, que serve a vários eletrodutos). */
  function caixa(fl, q, uso, quem) {
    const x = Math.round(q[0] / 10) * 10, y = Math.round(q[1] / 10) * 10, z = Math.round(q[2] / 10) * 10;
    let cx = CAIXAS.find((b) => b.fl === fl && b.uso === uso && Math.hypot(b.x - x, b.y - y) < 150 && Math.abs(b.z - z) < 150);
    if (!cx) {
      const onde = z < 0 ? 'enterrada' : q[3] === 'parede' || z < TT[fl] - 10 ? 'parede' : 'forro';
      cx = { id: (uso === 'rede' ? 'CPR' : uso === 'alimentador' ? 'CPA' : 'CP') + '-' + fl + '-' + (CAIXAS.filter((b) => b.fl === fl && b.uso === uso).length + 1), fl, x, y, z, uso, onde, quem: [] };
      CAIXAS.push(cx);
    }
    if (!cx.quem.includes(quem)) cx.quem.push(quem);
    return cx;
  }
  /** Linha externa: todo o trecho enterrado (z < 0) ou fora da área coberta. */
  const externo = (P, fl) => P.every((q) => q[2] < 0 || !coberto({ fl, x: q[0], y: q[1] }));
  CIRC.forEach((c) => {
    Object.entries(c.trees).forEach(([fl, t]) => t.edges.forEach((e) => (e.caixas = caixasLaje(e, fl).map((q) => caixa(fl, q, 'energia', 'C' + c.n)))));
    c.baixo.forEach((b) => (b.caixas = caixasPercurso(b.path, (R) => externo(R, b.fl), 3, b.fl).map((q) => caixa(b.fl, q, 'energia', 'C' + c.n))));
  });
  // ramal: caixa de passagem fixa na parede acima do QDC, junto à laje (de onde ele desce para o quadro); o resto do
  // percurso recebe as caixas que faltarem (enterradas no trecho do piso)
  // caixa acima do forro com luminária a até 40 cm: o acesso é pela abertura da luminária; as demais pedem alçapão
  const marcarAcesso = () => CAIXAS.forEach((b) => (b.acessoLuz = b.onde === 'forro' && PONTOS.some((p) => p.fl === b.fl && p.k === 'il' && p.tipo === 'teto' && Math.hypot(p.x - b.x, p.y - b.y) <= 400)));
  const ALIM_CAIXAS = (() => {
    const i = ALIM_ROUTE.findIndex((q) => q[0] === QDC_XY.x && q[1] === QDC_XY.y && q[2] === TETO);
    const R1 = ALIM_ROUTE.slice(0, i + 1), R2 = ALIM_ROUTE.slice(i);
    const ext = (R) => externo(R, 'T');
    return caixasPercurso(R1, ext, 3, 'T', 0, 2).concat([R1[R1.length - 1].concat('parede')], caixasPercurso(R2, ext, 3, 'T', 0, 2)).map((q) => caixa('T', q, 'alimentador', 'ramal'));
  })();
  Object.entries(SUB_ROUTE).forEach(([b, R]) => caixasPercurso(R, false, 3, null, 0, 2).forEach((q) => { const fl = q[2] >= LEVEL[1] ? '1' : 'T'; caixa(fl, [q[0], q[1], q[2] - LEVEL[fl]].concat(q.slice(3)), 'alimentador', 'alimentador do QD-' + b); }));
  // entrada da fibra: a caixa de passagem da parede do lavabo (CPT) já divide o percurso
  {
    const iC = TEL_ROUTE.findIndex((q) => q[0] === PBY.CPT.x && q[1] === PBY.CPT.y && q[2] === PBY.CPT.z);
    const partes = iC > 0 ? [TEL_ROUTE.slice(0, iC + 1), TEL_ROUTE.slice(iC)] : [TEL_ROUTE];
    partes.forEach((R) => caixasPercurso(R, (R2) => externo(R2, 'T'), 2, 'T').forEach((q) => caixa('T', q, 'rede', 'fibra')));
  }
  Object.entries(TEL.trees).forEach(([fl, t]) => t.edges.forEach((e) => (e.caixas = caixasLaje(e, fl, 2).map((q) => caixa(fl, q, 'rede', e.b.id)))));
  marcarAcesso();

  // ------------------------------------------------------------------ dimensionamento
  function size(c) {
    c.ib = c.va / c.v;
    c.fca = c.eq === 'chuveiro' ? 1 : FCA; // chuveiros em eletroduto exclusivo
    c.disj = DISJ.find((d) => d >= c.ib);
    // mínimo: 1,5 iluminação, 2,5 força; chuveiros 6 mm² (recomendação dos fabricantes para 220 V acima de 5.500 W)
    let s = SECOES.find((x) => x >= (c.tipo === 'il' ? 1.5 : c.eq === 'chuveiro' ? 6 : 2.5) && IZ2[x] * c.fca * FCT >= c.disj);
    const dv = (sec) => (200 * RHO * (c.Lmax / 1000) * c.ib) / (sec * c.v);
    while (dv(s) > DV_MAX && s < 50) s = SECOES[SECOES.indexOf(s) + 1];
    c.secao = s;
    c.iz = IZ2[s] * c.fca * FCT;
    c.dv = dv(s);
    c.pe = s; // PE com a mesma seção da fase até 16 mm² (Tabela 58)
    c.ok = c.ib <= c.disj && c.disj <= c.iz && c.dv <= DV_MAX;
  }
  CIRC.forEach(size);
  // atrás do disjuntor geral do quadro do andar: iluminação, tomadas e máquina de lavar dos andares, até 10 A, curva B
  CIRC.forEach((c) => {
    c.atras = atrasDe(c) && c.disj <= 10;
    c.curva = c.atras || c.tipo !== 'tue' ? 'B' : 'C';
  });

  // ------------------------------------------------------------------ proteção diferencial (DR 30 mA) e DPS
  // NBR 5410 5.1.3.2.2: DR ≤ 30 mA em banheiros, cozinhas, áreas de serviço, áreas externas e tomadas que possam
  // alimentar equipamentos externos. Aqui: DR em todos os circuitos, dois por quadro — iluminação e tomadas num,
  // chuveiros, micro-ondas e ar-condicionado no outro —, para um disparo no chuveiro não apagar as luzes.
  // In do DR: maior corrente numa fase com um chuveiro de cada vez (uso da casa) e os demais circuitos na nominal.
  const DRS = [];
  ['T', '1', '2'].forEach((b) => {
    const mine = CIRC.filter((c) => c.board === b);
    // QDC: iluminação e tomadas num DR, aparelhos (chuveiro, micro-ondas, ar) no outro, todos direto abaixo do padrão;
    // andares: um DR na entrada (chuveiros e ar) e outro depois do disjuntor geral do andar (iluminação e tomadas)
    const grupos = b === 'T'
      ? [['Iluminação e tomadas', (c) => c.tipo !== 'tue', 'geral'], ['Chuveiro, micro-ondas e ar-condicionado', (c) => c.tipo === 'tue', 'geral']]
      : [['Chuveiros e ar-condicionado (entrada do quadro)', (c) => !c.atras, 'direto'], ['Iluminação e tomadas (depois do disjuntor do andar)', (c) => c.atras, 'quadro']];
    grupos.forEach(([desc, f, secao]) => {
      const L = mine.filter(f);
      if (!L.length) return;
      const ia = ['A', 'B', 'C'].map((ph) => {
        const on = L.filter((c) => c.fases.includes(ph));
        const ch = Math.max(0, ...on.filter((c) => c.eq === 'chuveiro').map((c) => c.va / VFF));
        return ch + on.filter((c) => c.eq !== 'chuveiro').reduce((s2, c) => s2 + c.va / c.v, 0);
      });
      const fases = new Set(L.map((c) => c.fases).join('').split('')).size;
      DRS.push({ id: 'DR-' + (DRS.length + 1), board: b, secao, polos: fases > 2 ? 4 : fases === 2 && L.some((c) => c.v === VFN) ? 4 : 2, desc, circ: L.map((c) => c.n), ia: Math.max(...ia), in: [25, 40, 63, 80, 100].find((x) => x >= Math.max(...ia, secao === 'quadro' ? DISJ_ANDAR : 0)) || 100 });
    });
  });
  CIRC.forEach((c) => (c.dr = (DRS.find((d) => d.circ.includes(c.n)) || {}).id));

  // ------------------------------------------------------------------ demanda e alimentador
  function demandaDe(L0) {
    const ilW = L0.filter((c) => c.tipo === 'il').reduce((s, c) => s + c.va, 0) * 1.0;
    const tugW = L0.filter((c) => c.tipo === 'tug').reduce((s, c) => s + c.va, 0) * 0.8;
    const it = (ilW + tugW) / 1000;
    // fator por faixa, aplicado de forma acumulada (cada kW na sua faixa)
    let rest = it, prev = 0, dIT = 0;
    FD_IT.forEach(([lim, f]) => { const part = Math.max(0, Math.min(rest, lim - prev)); dIT += part * f; rest -= part; prev = lim; });
    const tues = L0.filter((c) => c.tipo === 'tue');
    const pfTue = (c) => (c.eq === 'ac' ? 0.9 : c.eq === 'portao' ? 0.75 : 1);
    const tueW = tues.reduce((s, c) => s + c.va * pfTue(c), 0) / 1000;
    const fTue = FD_TUE[Math.min(tues.length, FD_TUE.length - 1)];
    const D = dIT + tueW * fTue; // kW
    const inst = (ilW + tugW) / 1000 + tueW;
    const I = (D * 1000) / (Math.sqrt(3) * VFF * 0.92);
    return { ilW, tugW, it, dIT, tueW, fTue, nTue: tues.length, D, inst, I };
  }
  // ------------------------------------------------------------------ demanda pelo uso real (cenários de pico)
  // A NBR 5410 deixa a demanda a critério do projetista; a concessionária usa as tabelas dela só para o padrão.
  // Aqui: corrente em cada fase = Σ Ib × Fu × Fs, com
  //   Fu (fator de utilização) — fração da potência nominal que o aparelho usa quando está ligado;
  //   Fs (fator de simultaneidade) — fração dos pontos/aparelhos do grupo ligados ao mesmo tempo no pico.
  // Chuveiros são contados um a um: no pico, os dois que mais carregam a mesma fase.
  const CENARIOS = [
    // uso da casa: um chuveiro de cada vez (definido pelo proprietário)
    { id: 'verao', nome: 'Noite de verão: ar ligado, 1 chuveiro na posição verão', chuveiros: 1, fuCh: 0.55, ac: true, projeto: true },
    { id: 'veraoQ', nome: 'Noite de verão: ar ligado, 1 chuveiro na posição inverno', chuveiros: 1, fuCh: 1, ac: true, projeto: true },
    { id: 'inverno', nome: 'Noite de inverno: ar desligado, 1 chuveiro na posição inverno', chuveiros: 1, fuCh: 1, ac: false, projeto: true },
    { id: 'semch', nome: 'Noite de verão sem chuveiro', chuveiros: 0, fuCh: 0, ac: true, projeto: true },
    { id: 'dois', nome: 'Fora do uso previsto: 2 chuveiros juntos na posição inverno, ar ligado', chuveiros: 2, fuCh: 1, ac: true },
  ];
  function cenario(cn) {
    const sh = CIRC.filter((c) => c.eq === 'chuveiro');
    // todas as combinações de n chuveiros ligados juntos
    const comb = (L, n) => (n === 0 ? [[]] : L.flatMap((x, i) => comb(L.slice(i + 1), n - 1).map((r) => [x].concat(r))));
    const combos = comb(sh, Math.min(cn.chuveiros, sh.length));
    let pior = null;
    combos.forEach((on) => {
      const I = { A: 0, B: 0, C: 0 };
      CIRC.forEach((c) => {
        let k;
        if (c.eq === 'chuveiro') { if (!on.includes(c)) return; k = { fu: cn.fuCh, fs: 1 }; }
        else if (c.eq === 'ac') k = cn.ac ? null : { fu: 0, fs: 0 };
        else k = null;
        const ib = k ? (c.va / c.v) * k.fu * k.fs : ibReal(c);
        c.fases.split('').forEach((f) => (I[f] += ib));
      });
      const m = Math.max(I.A, I.B, I.C);
      if (!pior || m > pior.max) pior = { I, max: m };
    });
    return Object.assign({}, cn, pior);
  }
  const CENARIO = CENARIOS.map(cenario);
  // ------------------------------------------------------------------ seletividade (circuito → quadro → padrão)
  // Ordem de desarme garantida, do mais próximo do problema para o mais distante, pelas correntes convencionais da
  // NBR NM 60898 (disjuntores DIN):
  //   • sobrecarga: com o disjuntor de baixo em 1,45 × In (desarma com certeza em menos de 1 h) e o resto da casa no
  //     uso real, o de cima continua abaixo de 1,13 × In (não desarma);
  //   • curto-circuito (disparo magnético: curva B entre 3 e 5 × In, curva C entre 5 e 10 × In): o disparo máximo do
  //     de baixo (5 × In na B, 10 × In na C) ≤ o mínimo do de cima (5 × In, curva C).
  const MAG = { B: 5, C: 10 }; // múltiplo de In em que o disparo magnético é garantido
  // O geral do QDC é uma chave seccionadora (sem disparo): os níveis são circuito → disjuntor do quadro do andar
  // (no QDC) → disjuntor do padrão. Circuitos do próprio QDC (térreo e chuveiros) têm o padrão logo acima.
  const shs = CIRC.filter((c) => c.eq === 'chuveiro');
  /** Maior corrente realista na fase f do conjunto `set`, sem `excl`, com no máximo um chuveiro ligado. */
  function restoFase(set, excl, f) {
    const ops = excl && excl.eq === 'chuveiro' ? [null] : [null].concat(shs.filter((x) => set.includes(x)));
    return Math.max(...ops.map((on) => set.reduce((acc, c) => {
      if (c === excl || !c.fases.includes(f)) return acc;
      if (c.eq === 'chuveiro') return c === on ? acc + c.va / c.v : acc;
      return acc + ibReal(c);
    }, 0)));
  }
  /** Menor In acima de um grupo de circuitos que garante a ordem de desarme na sobrecarga. */
  const acimaDe = (lista, set) => Math.max(0, ...lista.flatMap((c) => c.fases.split('').map((f) => (restoFase(set, c, f) + 1.45 * c.disj) / 1.13)));
  // disjuntor geral de cada quadro de andar (no próprio quadro): acima da iluminação e das tomadas do andar
  const SUB = {};
  ['1', '2'].forEach((b) => {
    const grp = CIRC.filter((c) => c.board === b && c.atras);
    const d = demandaDe(grp);
    const magDown = Math.max(...grp.map((c) => MAG[c.curva] * c.disj)); // disparo magnético garantido do maior de baixo
    const sobre = acimaDe(grp, grp);
    const disj = DISJ.find((x) => x >= Math.max(DISJ_ANDAR, d.I, sobre, magDown / 5));
    SUB[b] = { board: BOARDS[b], disj, curva: 'C', minSobre: sobre, Iq: d.I, grupo: grp.map((c) => c.n), direto: CIRC.filter((c) => c.board === b && !c.atras).map((c) => c.n) };
  });
  /** Disjuntor do padrão necessário para ficar acima dos circuitos ligados direto e dos disjuntores dos andares. */
  function padraoMin(Iproj) {
    const diretos = CIRC.filter((c) => !c.atras);
    const sobreQ = acimaDe(diretos, CIRC);
    // andares: regra da razão (≥ 1,6 × o In do andar); a conta rígida com a casa no pico só é informada (picoSub)
    const sobreSub = RAZAO_SOBRE * Math.max(SUB[1].disj, SUB[2].disj);
    const picoSub = Math.max(...['1', '2'].flatMap((b) => ['A', 'B', 'C'].map((f) => (restoFase(CIRC.filter((c) => !(c.board === b && c.atras)), null, f) + 1.45 * SUB[b].disj) / 1.13)));
    const mag = Math.max(...diretos.map((c) => MAG[c.curva] * c.disj), 10 * SUB[1].disj, 10 * SUB[2].disj) / 5;
    return { sobreQ, sobreSub, picoSub, mag, min: Math.max(Iproj, sobreQ, sobreSub, mag) };
  }
  function demanda() {
    // corrente de projeto do ramal: a maior fase no cenário de projeto (pico típico) — não a média trifásica
    const d = demandaDe(CIRC), proj = CENARIO.filter((c) => c.projeto).sort((a, b) => b.max - a.max)[0], I = proj.max;
    d.cenarioProjeto = proj.id;
    d.Iconc = d.I;
    const L = polyLen(ALIM_ROUTE) + 1000; // percurso real + 1 m de sobra nas ligações
    // disjuntor do padrão: o maior entre a corrente de projeto e o necessário para a seletividade; o cabo do ramal tem
    // de ser protegido por ele (Iz ≥ In), porque o geral do QDC é só uma chave
    const pm = padraoMin(I);
    const disj = DISJ.find((d2) => d2 >= pm.min);
    const s = SECOES.find((x) => x >= ALIM_SECAO && (IZ_RAMAL_D[x] || 0) * FCT_SOLO >= disj), iz = IZ_RAMAL_D[s] * FCT_SOLO;
    const dv = (100 * Math.sqrt(3) * RHO * (L / 1000) * I) / (s * VFF);
    // situações mais raras (2 ou 3 chuveiros no inverno): a corrente pode passar do In por alguns minutos; o disjuntor
    // curva C não desarma até 1,13 × In e só desarma em menos de 1 h acima de 1,45 × In (NBR NM 60898)
    const raros = CENARIO.filter((c) => !c.projeto || c === proj).map((c) => ({ id: c.id, nome: c.nome, max: c.max, xIn: c.max / disj }));
    return Object.assign(d, { Iproj: I, L, disj, secao: s, iz, okIz: disj <= iz, padraoMin: pm, minimo: ALIM_SECAO, subiu: s > ALIM_SECAO, dv, neutro: s, pe: s <= 16 ? s : 16, raros });
  }
  const ALIM = demanda();
  // alimentadores dos quadros de andar: saem do barramento do QDC, depois da chave geral, cada um por uma chave
  // seccionadora própria no QDC (desliga o andar inteiro, quadro e cabo, pelo térreo, sem desligar o padrão nem o resto
  // da casa). A chave não tem disparo: o disjuntor do padrão protege o cabo (Iz ≥ In do padrão, 2 alimentadores juntos na
  // prumada: FCA 0,8), e a ordem de desarme continua circuito → disjuntor do andar → padrão
  ['1', '2'].forEach((b) => {
    const mine = CIRC.filter((c) => c.board === b);
    const d = demandaDe(mine);
    const L = polyLen(SUB_ROUTE[b]) + 1000;
    const s2 = SECOES.find((x) => x >= 6 && IZ3[x] * FCA_SUB * FCT >= ALIM.disj);
    const dv = (100 * Math.sqrt(3) * RHO * (L / 1000) * d.I) / (s2 * VFF);
    Object.assign(SUB[b], d, { L, protecao: ALIM.disj, chave: [63, 80, 100, 125].find((x) => x >= ALIM.disj), chaveNo: 'QDC', secao: s2, iz: IZ3[s2] * FCA_SUB * FCT, dv, neutro: s2, pe: s2 <= 16 ? s2 : 16, ok: IZ3[s2] * FCA_SUB * FCT >= ALIM.disj });
  });
  // verificação par a par (para o memorial e os testes)
  const SELET = [];
  CIRC.forEach((c) => {
    const up = c.atras ? { nome: SUB[c.board].board.id, In: SUB[c.board].disj } : { nome: 'Padrão', In: ALIM.disj };
    const set = c.atras ? CIRC.filter((x) => x.board === c.board && x.atras) : CIRC;
    const sobre = Math.max(...c.fases.split('').map((f) => restoFase(set, c, f) + 1.45 * c.disj));
    SELET.push({ de: 'C' + c.n, In: c.disj, curva: c.curva, mag: MAG[c.curva] * c.disj, para: up.nome, InUp: up.In, sobre, limite: 1.13 * up.In, okSobre: sobre <= 1.13 * up.In, okCurto: MAG[c.curva] * c.disj <= 5 * up.In });
  });
  ['1', '2'].forEach((b) => {
    // resto da casa no pico, na fase mais carregada (um chuveiro, ar ligado, cozinha), sem a iluminação e as tomadas do andar
    const resto = Math.max(...['A', 'B', 'C'].map((f) => restoFase(CIRC.filter((c) => !(c.board === b && c.atras)), null, f)));
    const razao = ALIM.disj / SUB[b].disj, grp = CIRC.filter((c) => c.board === b && c.atras);
    // iluminação e tomadas do andar na fase mais carregada: uso real e todos os pontos na potência nominal
    const porFase = (w) => Math.max(...['A', 'B', 'C'].map((f) => grp.filter((c) => c.fases.includes(f)).reduce((s2, c) => s2 + w(c), 0)));
    SELET.push({ de: SUB[b].board.id, In: SUB[b].disj, curva: 'C', mag: 10 * SUB[b].disj, para: 'Padrão', InUp: ALIM.disj, razao, resto, sobre: resto + 1.45 * SUB[b].disj, limite: 1.13 * ALIM.disj,
      // acima desta corrente no andar (numa fase), com a casa no pico, o padrão sai da faixa em que nunca desarma
      picoLim: 1.13 * ALIM.disj - resto, uso: porFase(ibReal), nominal: porFase((c) => c.va / c.v), okSobre: razao >= RAZAO_SOBRE, okCurto: 10 * SUB[b].disj <= 5 * ALIM.disj });
  });
  // queda total (alimentador + alimentador do andar + circuito) ≤ 5 %: aumenta a seção do circuito se precisar
  CIRC.forEach((c) => {
    const dv = (sec) => (200 * RHO * (c.Lmax / 1000) * c.ib) / (sec * c.v);
    const up = ALIM.dv + (SUB[c.board] ? SUB[c.board].dv : 0);
    while (dv(c.secao) + up > DV_TOTAL && c.secao < 50) c.secao = SECOES[SECOES.indexOf(c.secao) + 1];
    c.dv = dv(c.secao);
    c.iz = IZ2[c.secao] * c.fca * FCT;
    c.pe = c.secao;
    c.dvTot = c.dv + up;
    c.ok = c.ib <= c.disj && c.disj <= c.iz && c.dv <= DV_MAX && c.dvTot <= DV_TOTAL;
  });

  // ------------------------------------------------------------------ materiais
  function quantities() {
    const cabos = {}; // seção → { fase, neutro, terra, retorno } em m
    const addCabo = (s, k, m) => { cabos[s] = cabos[s] || { fase: 0, neutro: 0, terra: 0, retorno: 0 }; cabos[s][k] += m; };
    CIRC.forEach((c) => {
      const L = (c.conduite / 1000) * 1.1;
      if (c.v === VFF) addCabo(c.secao, 'fase', 2 * L);
      else (addCabo(c.secao, 'fase', L), addCabo(c.secao, 'neutro', L));
      addCabo(c.pe, 'terra', L);
      if (c.retorno) addCabo(c.secao, 'retorno', (c.retorno / 1000) * 1.1 * 1.5);
    });
    Object.values(SUB).forEach((d) => {
      addCabo(d.secao, 'fase', 3 * (d.L / 1000) * 1.1);
      addCabo(d.neutro, 'neutro', (d.L / 1000) * 1.1);
      addCabo(d.pe, 'terra', (d.L / 1000) * 1.1);
    });
    // ramal principal: cabo 0,6/1 kV EPR (item próprio, abaixo)
    const items = [];
    const it = (grupo, desc, un, q, obs) => items.push({ grupo, desc, un, q, obs: obs || '' });
    const Lr = (ALIM.L / 1000) * 1.1;
    it('Cabos', `Cabo 0,6/1 kV EPR/XLPE 90 °C ${ALIM.secao} mm² — ramal principal`, 'm', Math.ceil((4 * Lr) / 5) * 5, `3 fases + neutro (azul) de ${ALIM.secao} mm², ${Math.ceil(Lr)} m cada; obrigatório no trecho enterrado`);
    it('Cabos', `Cabo 0,6/1 kV EPR/XLPE 90 °C ${ALIM.pe} mm² verde-amarelo — terra do ramal`, 'm', Math.ceil(Lr / 5) * 5, 'acompanha o ramal até o QDC');
    SECOES.filter((s) => cabos[s]).forEach((s) => {
      const c = cabos[s], tot = c.fase + c.neutro + c.terra + c.retorno;
      it('Cabos', `Cabo flexível 750 V ${String(s).replace('.', ',')} mm²`, 'm', Math.ceil(tot / 5) * 5, `fase ${Math.ceil(c.fase)} · neutro (azul) ${Math.ceil(c.neutro)} · terra (verde) ${Math.ceil(c.terra)}${c.retorno ? ' · retorno ' + Math.ceil(c.retorno) : ''} m; rolos de 100 m`);
    });
    // eletrodutos (taxa de ocupação ≤ 40 %, no máximo 3 circuitos por eletroduto — ver OCUPACAO): na laje e nas
    // subidas, iluminação e tomadas dividem eletrodutos DN 25 (estimado: 75 % do somatório); nas descidas, um circuito
    // por eletroduto DN 20; chuveiros em DN 25 exclusivo
    const soma = (f, k) => CIRC.filter(f).reduce((s2, c) => s2 + (k ? c[k] : c.conduite), 0) / 1000;
    const leve = (c) => c.secao <= 2.5;
    const e25 = (soma(leve, 'horiz') + soma(leve, 'risers')) * 0.75 + soma((c) => !leve(c)) * 0.9, e20 = soma(leve, 'drops');
    it('Eletrodutos', 'Eletroduto corrugado reforçado DN 25 (¾"), não propagante de chama', 'm', Math.ceil(e25 / 5) * 5, 'sob a laje, acima do forro, e subidas dos quadros (até 3 circuitos por eletroduto); chuveiros (um por circuito)');
    it('Eletrodutos', 'Fixação do eletroduto acima do forro: abraçadeira tipo D na laje (térreo) ou tirante roscado ¼" com abraçadeira (1º e 2º, por baixo das vigas)', 'un', Math.ceil((soma(leve, 'horiz') * 0.75 + soma((c) => !leve(c), 'horiz')) / 0.8 / 10) * 10, 'uma a cada 0,80 m e junto às curvas e caixas — o eletroduto não pode ficar apoiado no forro');
    it('Eletrodutos', 'Eletroduto corrugado (conduíte) DN 20 (½")', 'm', Math.ceil(e20 / 5) * 5, 'descidas da laje até as caixas de parede (um circuito por eletroduto)');
    it('Eletrodutos', 'Eletroduto corrugado reforçado Ø 50 mm — alimentadores dos quadros de andar', 'm', Math.ceil(Object.values(SUB).reduce((s, d) => s + d.L, 0) / 1000 + 1), 'QDC → QD-1 (na parede) e QDC → QD-2 (parede + laje do 2º)');
    const ent = CIRC.reduce((s2, c) => s2 + (c.enterrado || 0), 0);
    if (ent) it('Eletrodutos', 'Eletroduto PEAD corrugado Ø 32 mm (enterrado) — circuitos externos', 'm', Math.ceil(ent / 1000 + 2), 'motor do portão: do QDC por baixo do piso até o muro da frente, a −0,40 m, com fita de aviso');
    it('Eletrodutos', 'Eletroduto PEAD corrugado Ø 50 mm (enterrado) — alimentador', 'm', Math.ceil(ALIM.L / 1000 + 2), 'do padrão de entrada ao QDC, a −0,40 m, com fita de aviso');
    const n = (k, f) => PONTOS.filter((p) => p.k === k && (!f || f(p))).length;
    it('Caixas', 'Caixa octogonal 4×4" presa sob a laje, acima de cada ponto de luz', 'un', n('il', (p) => p.tipo === 'teto'), 'ligação da luminária no forro de gesso: da caixa desce um rabicho (cabo PP) até a luminária');
    const caixas2 = new Set(PONTOS.filter((p) => /int|tug|tue/.test(p.k) && p.eq !== 'chuveiro').map((p) => p.caixa || p.id)).size + n('il', (p) => p.tipo === 'arandela');
    it('Caixas', 'Caixa 4×2" para parede', 'un', caixas2, 'tomadas, interruptores, arandelas e ar-condicionado');
    it('Caixas', 'Caixa 4×4" para parede', 'un', n('tue', (p) => p.eq === 'chuveiro'), 'chuveiros (conector)');
    // caixas de passagem (NBR 5410 6.2.11.1.6), identificadas nas plantas (CP-…, CPA-…, CPR-…)
    const nCx = (f) => CAIXAS.filter(f).length, ids = (f) => CAIXAS.filter(f).map((b) => b.id).join(', ');
    const cxs = [
      ['Caixa de passagem 4×4" com tampa, presa sob a laje (acima do forro)', (b) => b.uso === 'energia' && b.onde === 'forro', 'onde o trecho de eletroduto passaria de 15 m − 3 m por curva; acesso pela abertura da luminária ou por alçapão'],
      ['Caixa de passagem 4×4" de parede com tampa cega', (b) => b.uso === 'energia' && b.onde === 'parede', ''],
      ['Caixa de passagem de embutir 20×20 cm com tampa — ramal e alimentador', (b) => b.uso === 'alimentador' && b.onde !== 'enterrada', 'cabos de 16 e 25 mm²: caixa maior que a 4×4 para o raio de curvatura'],
      ['Caixa de passagem enterrada 30×30 cm com tampa de concreto e fundo de brita', (b) => b.uso !== 'rede' && b.onde === 'enterrada' && b.fl === 'T', 'fora da casa, no trecho enterrado'],
      ['Caixa de passagem de piso 4×4" com tampa (contrapiso da varanda descoberta)', (b) => b.uso !== 'rede' && b.onde === 'enterrada' && b.fl !== 'T', 'arandelas da varanda descoberta, no contrapiso'],
    ];
    cxs.forEach(([d, f, o]) => nCx(f) && it('Caixas', d, 'un', nCx(f), (o ? o + ' · ' : '') + ids(f)));
    const semAcesso = CAIXAS.filter((b) => b.onde === 'forro' && !b.acessoLuz);
    if (semAcesso.length) it('Caixas', 'Alçapão de inspeção 30×30 cm no forro de gesso (com tampa removível)', 'un', semAcesso.length, 'caixas de passagem acima do forro sem luminária a menos de 40 cm: ' + semAcesso.map((b) => b.id).join(', '));
    // tomadas: 20 A nos circuitos de disjuntor acima de 10 A e nas de 600 VA fora dos banheiros; 10 A nas demais
    const t20 = (p) => (p.circ && p.circ.disj > 10) || (p.va >= 600 && !/Lav|Banh|Suíte/.test(p.amb));
    it('Dispositivos', 'Tomada 2P+T 10 A (NBR 14136) com placa', 'un', n('tug', (p) => !p.externa && !t20(p)), 'uso geral e banheiros (circuitos de 10 A)');
    it('Dispositivos', 'Tomada 2P+T 20 A (NBR 14136) com placa', 'un', n('tug', (p) => !p.externa && t20(p)) + n('tue', (p) => p.eq !== 'chuveiro' && p.eq !== 'portao'), 'circuitos de 16 A (cozinha), bancadas, ar-condicionado, micro-ondas e máquina: a tomada nunca pode ser menor que o disjuntor');
    it('Dispositivos', 'Tomada externa 2P+T 10 A com tampa (IP44)', 'un', n('tug', (p) => !!p.externa), 'quintal, varandas');
    const ints = PONTOS.filter((p) => p.k === 'int' || p.k === 'int3');
    const boxes = {};
    ints.forEach((p) => ((boxes[p.caixa || p.id] = boxes[p.caixa || p.id] || []).push(p)));
    const nb = (f) => Object.values(boxes).filter(f).length;
    it('Dispositivos', 'Interruptor simples 1 tecla 10 A com placa', 'un', nb((b) => b.length === 1 && b[0].k === 'int'));
    it('Dispositivos', 'Interruptor 2 teclas simples 10 A com placa', 'un', nb((b) => b.length === 2 && b.every((p) => p.k === 'int')), 'onde dois comandos ficam na mesma caixa');
    it('Dispositivos', 'Interruptor paralelo (three-way) 10 A com placa', 'un', ints.filter((p) => p.k === 'int3').length, 'escada: um em baixo e um em cima de cada lance');
    it('Dispositivos', 'Conector/terminal para chuveiro 6 mm²', 'un', n('tue', (p) => p.eq === 'chuveiro'), 'ligação direta, sem tomada');
    // quadros
    const disj = {};
    CIRC.forEach((c) => { const k = 'curva ' + c.curva + ' ' + (c.v === VFF ? '2P ' : '1P ') + c.disj + ' A'; disj[k] = (disj[k] || 0) + 1; });
    Object.keys(disj).sort().forEach((k) => it('Quadros', 'Disjuntor termomagnético DIN ' + k, 'un', disj[k], /curva B/.test(k) ? 'iluminação, tomadas e máquina de lavar' : 'chuveiros, ar-condicionado e micro-ondas'));
    it('Quadros', 'Chave seccionadora 3P ' + ALIM.disj + ' A (geral do QDC, sem disparo)', 'un', 1, 'a proteção do ramal é o disjuntor do padrão (seletividade circuito → quadro → padrão)');
    it('Quadros', 'Disjuntor do padrão 3P ' + ALIM.disj + ' A curva C (kit do padrão Enel)', 'un', 1, 'categoria a pedir à Enel; mínimo ' + ALIM.padraoMin.min.toFixed(1).replace('.', ',') + ' A para a seletividade');
    Object.values(SUB).forEach((d) => it('Quadros', 'Disjuntor DIN curva C 3P ' + d.disj + ' A — geral do ' + d.board.id + ' (no próprio quadro)', 'un', 1, 'protege a iluminação e as tomadas do andar; desarma depois do circuito e antes do padrão'));
    Object.values(SUB).forEach((d) => it('Quadros', 'Chave seccionadora 3P ' + d.chave + ' A (sem disparo, não é disjuntor) — no QDC, saída para o ' + d.board.id, 'un', 1, 'desliga pelo térreo o andar inteiro (quadro e cabo), sem desligar o padrão nem o resto da casa; ' + d.chave + ' A é só o que ela aguenta (acima dos ' + ALIM.disj + ' A do padrão, que protege o cabo)'));
    DRS.forEach((d) => it('Quadros', `Interruptor diferencial (DR) ${d.polos}P ${d.in} A 30 mA`, 'un', 1, BOARDS[d.board].id + ' · ' + d.id + ': ' + d.desc));
    it('Quadros', 'DPS classe II 275 V 20 kA', 'un', 4, '3 fases + neutro, no QDC (NBR 5410 6.3.5); os quadros de andar ficam a menos de 10 m');
    it('Quadros', 'Cabo flexível 750 V 4 mm² verde-amarelo e preto — ligação dos DPS', 'm', 5, 'condutores de ligação dos DPS com no mínimo 4 mm², o mais curtos possível (de preferência até 0,5 m no total)');
    it('Quadros', 'Etiqueta de advertência da NBR 5410 para quadros (troca de disjuntor e DR)', 'un', 3, 'uma na porta de cada quadro (QDC, QD-1, QD-2): exigida pela norma em quadros residenciais');
    it('Quadros', 'Identificação dos circuitos (etiqueta em cada disjuntor e DR + quadro de cargas na porta)', 'cj', 3, 'numeração igual à do projeto (C1…C' + CIRC.length + ', DR-1…)');
    const MOD = {};
    ['T', '1', '2'].forEach((b) => {
      const mine = CIRC.filter((c) => c.board === b);
      // ocupado: disjuntores dos circuitos + DRs + (QDC) chave geral 3P, chaves 3P dos andares e 4 DPS / (andar) disjuntor geral 3P
      const mod = mine.reduce((s, c) => s + (c.v === VFF ? 2 : 1), 0) + DRS.filter((d) => d.board === b).reduce((s, d) => s + d.polos, 0) + (b === 'T' ? 3 + 3 * Object.keys(SUB).length + 4 : 3);
      const N = mine.length, res = N <= 6 ? 2 : N <= 12 ? 3 : N <= 30 ? 4 : Math.ceil(0.15 * N); // reserva, NBR 5410 Tabela 59
      const comprado = b === COMPRADO.board && mod + res <= COMPRADO.modulos;
      const tam = comprado ? COMPRADO.modulos : [12, 18, 24, 36, 48, 56, 72].find((m) => m >= mod + res) || 72;
      MOD[b] = { mod, res, tam, circ: N, comprado, dim: dimQuadro(tam), fileiras: fileiras(b, res, tam) };
      it('Quadros', `Quadro de distribuição de embutir ${tam} módulos DIN (${tam / 12} fileiras de 12), com porta, barramentos trifásico (≥ 100 A), neutro e terra — ${BOARDS[b].id}${comprado ? ' (já comprado pela obra)' : ''}`, 'un', 1, `${comprado ? 'não comprar: ' : ''}${b === 'T' ? 'barramento com bornes para os 2 alimentadores de 25 mm² (QD-1 e QD-2) ou repartidor tetrapolar 125 A · ' : ''}${N} circuitos · ${mod} módulos ocupados + ${res} de reserva (NBR 5410 6.5.4.7) · ~${fmtm(MOD[b].dim[0], 2)} × ${fmtm(MOD[b].dim[1], 2)} m`);
    });
    // rede (fibra + Cat6)
    const nRJ = PONTOS.filter((p) => p.tel === 'rj').length, nAP = PONTOS.filter((p) => p.tel === 'ap' || p.tel === 'roteador').length;
    it('Rede e fibra', 'Eletroduto PEAD corrugado Ø 32 mm (enterrado) — entrada da fibra', 'm', Math.ceil(TEL.entrada / 1000 + 2), 'da caixa de entrada no muro até a parede do lavabo, 20 cm ao lado do alimentador');
    it('Rede e fibra', 'Eletroduto corrugado DN 25 (¾") — rede, exclusivo', 'm', Math.ceil(((TEL.conduite + 8000) / 1000) * 1.1 / 5) * 5, 'laje, prumadas e descidas — nunca junto com cabos de energia');
    it('Rede e fibra', 'Arame-guia galvanizado (ou fita-guia) em todos os eletrodutos de rede', 'm', Math.ceil((TEL.entrada + TEL.conduite) / 1000 * 1.2), 'deixar dentro de cada eletroduto, amarrado nas caixas');
    it('Rede e fibra', 'Quadro de telecom (QDT) de embutir 40×40×12 cm com tampa', 'un', 1, 'sob a escada, ao lado do QDC — ONT, roteador e patch panel');
    const cpr = CAIXAS.filter((b) => b.uso === 'rede');
    if (cpr.length) it('Rede e fibra', 'Caixa de passagem de rede (acima do forro: 4×4" com tampa; enterrada: 20×20 com tampa)', 'un', cpr.length, 'no máximo 2 curvas entre caixas · ' + cpr.map((b) => b.id + ' (' + b.onde + ')').join(', '));
    it('Rede e fibra', 'Caixa de entrada de telecom 20×20 (muro) e caixa de passagem 4×4', 'un', 2, 'entrada no muro esquerdo e passagem na parede do lavabo (lado da garagem)');
    it('Rede e fibra', 'Cabo U/UTP Cat6 (por metro ou caixa de 305 m)', 'm', Math.ceil((TEL.cabos.reduce((s, c) => s + c.L, 0) / 1000) / 5) * 5, nRJ + ' pontos RJ45 + ' + nAP + ' pontos de Wi-Fi, um cabo por ponto, do QDT');
    it('Rede e fibra', 'Tomada RJ45 Cat6 com placa 4×2', 'un', nRJ, 'ao lado de uma tomada de energia');
    it('Rede e fibra', 'Caixa 4×4" presa sob a laje para Wi-Fi (roteador / access point no forro)', 'un', nAP, 'roteador no teto da sala (térreo) e access points PoE no 1º e no 2º');
    it('Rede e fibra', 'Patch panel 12 portas Cat6 + patch cords', 'un', 1, 'no QDT');
    it('Aterramento', 'Haste de aterramento cobreada 5/8" × 2,40 m com conector', 'un', 3, 'no padrão de entrada, interligadas (medir ≤ 10 Ω)');
    it('Aterramento', 'Caixa de inspeção do aterramento 30×30', 'un', 1, '');
    it('Acessórios', 'Fita isolante, terminais, abraçadeiras, buchas e arruelas', 'vb', 1, '');
    return { cabos, items, MOD, modulos: MOD.T.mod, qdc: MOD.T.tam };
  }
  /**
   * Montagem sugerida do quadro em fileiras de 12 módulos DIN: entrada (chave geral, chaves dos andares, DPS), depois cada DR com os seus
   * circuitos e as reservas (a maior parte junto da iluminação e das tomadas). Cada DR começa numa fileira nova; se
   * assim não couber no quadro, segue na fileira em que está, desde que caibam o DR e o primeiro circuito.
   */
  function fileiras(b, res, tam) {
    const ent = b === 'T'
      ? [{ t: 'chave', mod: 3, txt: 'Secc. geral', sub: ALIM.disj + ' A s/ disparo' }]
        .concat(Object.values(SUB).map((d) => ({ t: 'chave', mod: 3, txt: 'Secc. ' + d.board.id, sub: d.chave + ' A s/ disparo' })))
        .concat([{ t: 'dps', mod: 4, txt: 'DPS × 4', sub: '275 V 20 kA' }])
      : [];
    const drs = DRS.filter((d) => d.board === b);
    const blocos = drs.map((d) => {
      const L = d.secao === 'quadro' ? [{ t: 'geral', mod: 3, txt: 'Geral', sub: '3P C' + SUB[b].disj }] : [];
      L.push({ t: 'dr', mod: d.polos, txt: d.id, sub: d.polos + 'P ' + d.in + ' A' });
      d.circ.forEach((n) => { const c = CIRC.find((x) => x.n === n); L.push({ t: c.tipo, mod: c.v === VFF ? 2 : 1, txt: 'C' + n, sub: c.curva + c.disj }); });
      const luz = d.circ.some((n) => CIRC.find((x) => x.n === n).tipo !== 'tue');
      const r = drs.length === 1 ? res : luz ? res - (drs.length - 1) : 1;
      for (let i = 0; i < r; i++) L.push({ t: 'res', mod: 1, txt: 'res.' });
      return L;
    });
    const montar = (novaFileira) => {
      const F = [[]];
      const livre = () => 12 - F[F.length - 1].reduce((s2, x) => s2 + x.mod, 0);
      const put = (x) => { if (livre() < x.mod) F.push([]); F[F.length - 1].push(x); };
      ent.forEach(put);
      blocos.forEach((L) => {
        const cab = L.slice(0, L[0].t === 'geral' ? 3 : 2).reduce((s2, x) => s2 + x.mod, 0);
        if (F[F.length - 1].length && (novaFileira || livre() < cab)) F.push([]);
        L.forEach(put);
      });
      return F.filter((f) => f.length);
    };
    const F = montar(true);
    return F.length <= tam / 12 ? F : montar(false);
  }
  /** Dimensões aproximadas (mm, largura × altura) de um quadro de embutir: fileiras de 12 módulos DIN. */
  function dimQuadro(tam) {
    return [360, 140 + 130 * Math.ceil(tam / 12)];
  }
  const QT = quantities();
  // comparação com um quadro só no térreo (mesmas seções): metros de cabo e de eletroduto dos circuitos
  const COMPARA = (() => {
    const cond = (c) => (c.v === VFF ? 2 : 2) + 1; // F+N ou F+F, mais o PE
    const sum = (f) => CIRC.reduce((s, c) => s + f(c), 0) / 1000;
    const subCabo = Object.values(SUB).reduce((s, d) => s + (d.L / 1000) * 5, 0);
    return {
      cabosQuadros: sum((c) => c.conduite * cond(c)) + subCabo,
      cabosUnico: sum((c) => c.unico.conduite * cond(c)),
      dutoQuadros: sum((c) => c.conduite),
      dutoUnico: sum((c) => c.unico.conduite),
      subCabo,
    };
  })();

  // ================================================================================================ camada do estúdio
  const COLOR = { il: '#d39b00', tug: '#e0572f', tue: '#b4235a', qdc: '#2b2b2b', medidor: '#2b2b2b', int: '#d39b00', int3: '#d39b00', tel: '#0e7490', alim: '#2b2b2b' };
  const TIPO_NAME = { il: 'Iluminação', tug: 'Tomadas (TUG)', tue: 'Uso específico (TUE)', tel: 'Rede / internet' };
  const planKey = (floor) => { const lv = floor && floor.level ? floor.level : 0; return lv >= 5000 ? '2' : lv >= 2000 ? '1' : 'T'; };
  const ptsOf = (fl) => PONTOS.filter((p) => p.fl === fl);
  /** Trechos de eletroduto da prancha: [{a, b, c}] em L (primeiro x, depois y). */
  function conduits(fl) {
    const out = [];
    CIRC.forEach((c) => {
      const t = c.trees[fl];
      if (!t) return;
      t.edges.forEach((e) => out.push({ c, a: e.a, b: e.b }));
    });
    return out;
  }
  const cache = {};
  const conduitsOf = (fl) => cache[fl] || (cache[fl] = conduits(fl));
  const telConduits = (fl) => (TEL.trees[fl] ? TEL.trees[fl].edges.map((e) => ({ a: e.a, b: e.b })) : []);
  /** Trechos (x, y) de um percurso 3D que ficam no pavimento: térreo leva o enterrado e a laje do térreo. */
  const routeXY = (R, fl) => (fl === 'T' ? R.slice(1).map((q, i) => [R[i], q]).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 1) : []);
  const caixasDe = (fl) => CAIXAS.filter((b) => b.fl === fl);
  /** Forro de gesso no 3D: placas (x0, y0, x1, y1, z absoluto em mm) sobre a área coberta de cada pavimento. */
  const forro3d = (fl) => (COBERTO[fl] || []).map((r) => ({ x0: r[0], y0: r[1], x1: r[2], y1: r[3], z: LEVEL[fl] + FORRO[fl] }));
  /**
   * Caixa de passagem no 3D (estúdio e página do projeto): centro (mm, z absoluto) e tamanho (m). Forro: 4×4" presa sob
   * a laje, acima do gesso; parede: 4×4" (alimentador: 20×20 cm); enterrada: 30×30 cm com tampa no piso.
   */
  function caixa3d(b) {
    const lv = LEVEL[b.fl];
    if (b.onde === 'enterrada') return { pos: [b.x, lv + Math.max(b.z, -300) + 50, b.y], size: b.fl === 'T' ? [0.3, 0.3, 0.3] : [0.12, 0.08, 0.12] };
    if (b.onde === 'forro') return { pos: [b.x, lv + b.z, b.y], size: b.uso === 'alimentador' ? [0.2, 0.08, 0.2] : [0.12, 0.06, 0.12] };
    const s2 = b.uso === 'alimentador' ? 0.2 : 0.12, z = b.z >= TT[b.fl] - 10 ? b.z - 150 : b.z;
    return { pos: [b.x, lv + z, b.y], size: [s2, s2, 0.09] };
  }
  const COR_CAIXA = { energia: '#555555', alimentador: '#2b2b2b', rede: '#0e7490' };
  /** Caixa de passagem na planta: quadrado com um X (tracejado se enterrada / no piso). */
  function simboloCaixa(ctx, b, s, lw) {
    ctx.save();
    ctx.strokeStyle = COR_CAIXA[b.uso];
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = lw;
    ctx.setLineDash(b.onde === 'enterrada' ? [s * 0.25, s * 0.18] : []);
    ctx.beginPath();
    ctx.rect(b.x - s, b.y - s, 2 * s, 2 * s);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(b.x - s, b.y - s); ctx.lineTo(b.x + s, b.y + s);
    ctx.moveTo(b.x + s, b.y - s); ctx.lineTo(b.x - s, b.y + s);
    ctx.stroke();
    ctx.restore();
  }
  /** Símbolo de um ponto na planta, em mm (contexto do mundo); s = tamanho base em mm. */
  function symbol(ctx, p, s, lw) {
    const col = p.k === 'tel' ? COLOR.tel : p.k === 'tue' ? COLOR.tue : p.k === 'tug' ? COLOR.tug : p.k === 'qdc' || p.k === 'medidor' ? COLOR.qdc : COLOR.il;
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    if (p.k === 'tel') {
      if (p.tel === 'rj') {
        ctx.moveTo(p.x, p.y - s); ctx.lineTo(p.x + s, p.y); ctx.lineTo(p.x, p.y + s); ctx.lineTo(p.x - s, p.y); ctx.closePath();
        ctx.fill();
      } else if (p.tel === 'ap' || p.tel === 'roteador') {
        ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
        ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(p.x, p.y, s * 0.45, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
      } else {
        const w = p.tel === 'qdt' ? 2.6 : 1.4;
        ctx.rect(p.x - s * w / 2, p.y - s * 0.6, s * w, s * 1.2);
        ctx.fillStyle = col; ctx.fill();
      }
      return;
    }
    if (p.k === 'il' && p.tipo === 'teto') {
      ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      const k = s * 0.7;
      ctx.moveTo(p.x - k, p.y - k); ctx.lineTo(p.x + k, p.y + k); ctx.moveTo(p.x + k, p.y - k); ctx.lineTo(p.x - k, p.y + k);
      ctx.stroke();
    } else if (p.k === 'il') {
      ctx.arc(p.x, p.y, s * 0.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.k === 'int' || p.k === 'int3') {
      ctx.rect(p.x - s * 0.55, p.y - s * 0.55, s * 1.1, s * 1.1);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.stroke();
      if (p.k === 'int3') { ctx.beginPath(); ctx.moveTo(p.x - s * 0.55, p.y + s * 0.55); ctx.lineTo(p.x + s * 0.55, p.y - s * 0.55); ctx.stroke(); }
    } else if (p.k === 'tug' || p.k === 'tue') {
      const h = s * (p.k === 'tue' ? 1.1 : 0.95);
      ctx.moveTo(p.x, p.y - h); ctx.lineTo(p.x + h, p.y + h * 0.75); ctx.lineTo(p.x - h, p.y + h * 0.75); ctx.closePath();
      if (p.k === 'tue' || (p.va || 0) >= 600) ctx.fill();
      else { ctx.fillStyle = '#fff'; ctx.fill(); }
      ctx.stroke();
    } else {
      ctx.rect(p.x - s * 1.6, p.y - s * 0.6, s * 3.2, s * 1.2);
      ctx.fillStyle = '#2b2b2b';
      ctx.fill();
    }
  }
  function draw2dWorld(rc) {
    if (!rc.floor) return;
    const { ctx, px } = rc, fl = planKey(rc.floor);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([5 * px, 3 * px]);
    conduitsOf(fl).forEach(({ c, a, b }) => {
      ctx.strokeStyle = COLOR[c.tipo];
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 1.4 * px;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    });
    // circuitos que vão por baixo (enterrados / no contrapiso): traço longo
    ctx.setLineDash([12 * px, 4 * px]);
    ctx.globalAlpha = 0.9;
    CIRC.forEach((c) => c.baixo.filter((b) => b.fl === fl).forEach((b) => {
      ctx.strokeStyle = COLOR[c.tipo];
      ctx.lineWidth = 2 * px;
      ctx.beginPath();
      ctx.moveTo(b.path[1][0], b.path[1][1]);
      b.path.slice(2).forEach((q) => ctx.lineTo(q[0], q[1]));
      ctx.stroke();
    }));
    // rede de dados e entradas (alimentador e fibra) — traço-ponto
    ctx.setLineDash([8 * px, 3 * px, 2 * px, 3 * px]);
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 1.4 * px;
    ctx.strokeStyle = COLOR.tel;
    telConduits(fl).forEach(({ a, b }) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); });
    [[ALIM_ROUTE, COLOR.alim, 2.4], [TEL_ROUTE, COLOR.tel, 1.8]].forEach(([R, col, w]) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = w * px;
      routeXY(R, fl).forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); });
    });
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    caixasDe(fl).forEach((cx) => simboloCaixa(ctx, cx, 90, 1.2 * px));
    const s = Math.max(70, 4.2 * px);
    ptsOf(fl).forEach((p) => symbol(ctx, p, s, 1.3 * px));
  }
  function draw2dScreen(rc) {
    if (!rc.floor) return;
    const { ctx, v } = rc, fl = planKey(rc.floor);
    const w2s = (x, y) => ({ x: v.width / 2 + (x - v.cx) * v.scale, y: v.height / 2 + (y - v.cy) * v.scale });
    const mono = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
    if (v.scale > 0.045) {
      ctx.font = '600 9px ' + mono;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ptsOf(fl).forEach((p) => {
        if (!p.circ && p.k !== 'qdc') return;
        const q = w2s(p.x, p.y), txt = p.k === 'qdc' ? 'QDC' : String(p.circ.n);
        const w = ctx.measureText(txt).width + 6;
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fillRect(q.x + 7, q.y - 13, w, 12);
        ctx.fillStyle = p.k === 'qdc' ? COLOR.qdc : COLOR[p.circ.tipo];
        ctx.fillText(txt, q.x + 10, q.y - 7);
      });
    }
    // legenda
    const items = [['il', 'Iluminação'], ['tug', 'Tomadas'], ['tue', 'Uso específico'], ['tel', 'Rede']];
    ctx.font = '500 10px ' + mono;
    const widths = items.map(([, t]) => ctx.measureText(t).width + 30), total = widths.reduce((a, b) => a + b, 0) + 10;
    const x0 = 210, y0 = v.height - (rc.footer || 0) - 32 - (rc.show && rc.show.hidro ? 26 : 0);
    ctx.fillStyle = rc.exporting ? 'rgba(255,255,255,0.9)' : 'rgba(243,239,230,0.88)';
    ctx.fillRect(x0, y0, total, 22);
    let x = x0 + 8;
    items.forEach(([k, t], i) => {
      ctx.strokeStyle = COLOR[k];
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(x, y0 + 11); ctx.lineTo(x + 16, y0 + 11); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#3a3631';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(t, x + 21, y0 + 11.5);
      x += widths[i];
    });
  }
  /** Eletrodutos e pontos de um pavimento no 3D (metros, y = altura), em "raio X" por cima das paredes. */
  function build3d(THREE, doc, floor) {
    const g = new THREE.Group();
    g.name = 'eletrica:' + floor.id;
    const fl = planKey(floor), lv = LEVEL[fl], MM = 0.001;
    const mats = {};
    const mat = (color, op) => mats[color + op] || (mats[color + op] = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthTest: false, depthWrite: false }));
    const up = new THREE.Vector3(0, 1, 0);
    const put = (m) => { m.renderOrder = 21; m.userData.noPick = true; m.userData.eletrica = true; g.add(m); };
    const tube = (a, b, r, m) => {
      const A = new THREE.Vector3(a[0] * MM, a[2] * MM, a[1] * MM), B = new THREE.Vector3(b[0] * MM, b[2] * MM, b[1] * MM), L = A.distanceTo(B);
      if (L < 0.005) return;
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), m);
      cyl.position.copy(A).add(B).multiplyScalar(0.5);
      cyl.quaternion.setFromUnitVectors(up, B.clone().sub(A).normalize());
      put(cyl);
    };
    const zc = lv + TT[fl];
    conduitsOf(fl).forEach(({ c, a, b }) => {
      const m = mat(COLOR[c.tipo], 0.85), r = 0.012;
      tube([a.x, a.y, zc], [b.x, b.y, zc], r, m);
      if (!b.root && b.z < TT[fl]) tube([b.x, b.y, zc], [b.x, b.y, lv + b.z], r, m);
    });
    CIRC.forEach((c) => c.baixo.filter((b) => b.fl === fl).forEach((b) => b.path.slice(1).forEach((q, i) => tube([b.path[i][0], b.path[i][1], lv + b.path[i][2]], [q[0], q[1], lv + q[2]], 0.014, mat(COLOR[c.tipo], 0.9)))));
    // subida do quadro do andar até a laje, alimentadores dos quadros de andar e prumada do QDT (rede)
    const R = BOARDS[fl];
    tube([R.x, R.y, lv + 1500], [R.x, R.y, zc], 0.02, mat('#555555', 0.9));
    if (fl === 'T') Object.values(SUB_ROUTE).forEach((Rt) => Rt.slice(1).forEach((q, i) => tube(Rt[i], q, 0.02, mat(COLOR.alim, 0.9))));
    tube([QDT_XY.x, QDT_XY.y, fl === 'T' ? 1700 : lv - 160], [QDT_XY.x, QDT_XY.y, zc], 0.016, mat(COLOR.tel, 0.9));
    telConduits(fl).forEach(({ a, b }) => {
      const m = mat(COLOR.tel, 0.85), r = 0.011;
      tube([a.x, a.y, zc], [b.x, b.y, zc], r, m);
      if (!b.root && b.z < TT[fl]) tube([b.x, b.y, zc], [b.x, b.y, lv + b.z], r, m);
    });
    if (fl === 'T')
      [[ALIM_ROUTE, COLOR.alim, 0.022], [TEL_ROUTE, COLOR.tel, 0.016]].forEach(([Rt, col, r]) => Rt.slice(1).forEach((q, i) => tube(Rt[i], q, r, mat(col, 0.9))));
    forro3d(fl).forEach((f) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry((f.x1 - f.x0) * MM, 0.012, (f.y1 - f.y0) * MM), mat('#e9e4da', 0.16));
      m.position.set(((f.x0 + f.x1) / 2) * MM, f.z * MM, ((f.y0 + f.y1) / 2) * MM);
      put(m);
    });
    caixasDe(fl).forEach((b) => {
      const d = caixa3d(b), m = new THREE.Mesh(new THREE.BoxGeometry(d.size[0], d.size[1], d.size[2]), mat(COR_CAIXA[b.uso], 0.95));
      m.position.set(d.pos[0] * MM, d.pos[1] * MM, d.pos[2] * MM);
      put(m);
    });
    ptsOf(fl).forEach((p) => {
      const col = p.k === 'tel' ? COLOR.tel : p.k === 'tue' ? COLOR.tue : p.k === 'tug' ? COLOR.tug : p.k === 'qdc' || p.k === 'medidor' ? COLOR.qdc : COLOR.il;
      const dq = p.k === 'qdc' && QT.MOD[p.fl].dim;
      const sz = p.k === 'qdc' ? [dq[0] * MM, dq[1] * MM, 0.12] : p.tel === 'qdt' ? [0.4, 0.4, 0.12] : p.k === 'il' || p.tel === 'ap' || p.tel === 'roteador' ? [0.12, 0.05, 0.12] : [0.07, 0.1, 0.07];
      const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat(col, 1));
      m.position.set(p.x * MM, (lv + p.z) * MM, p.y * MM);
      put(m);
    });
    return g;
  }

  DD.eletrica = {
    LEVEL, TETO, TT, MAG, VFN, VFF, RHO, DV_MAX, DV_TOTAL, ALIM_SECAO, FCA, FCT, QDC_XY, QDT_XY, RISER, BOARDS, IZ_RAMAL_D, FCT_SOLO, FATORES, CENARIO, SELET, COBERTO, coberto, SUB, SUB_ROUTE, FASES_Q, COMPARA, ALIM_ROUTE, TEL_ROUTE, TEL, PONTOS, PBY, IZ2, IZ3, CIRC, FASES, DRS, ALIM, QT, CAP, COMPRADO, FORRO, LAJE, zCx, DISJ_ANDAR, RAZAO_SOBRE, CAIXAS, ALIM_CAIXAS, OCUPACAO, LIM_INT, LIM_EXT, LIM_CURVA, trechoArv, curvasDe, len3, cabe, externo,
    COLOR, TIPO_NAME, fmtm, fmtn, planKey, conduits: conduitsOf, telConduits, routeXY, symbol, caixasDe, caixa3d, forro3d, simboloCaixa, COR_CAIXA, draw2dWorld, draw2dScreen, build3d,
  };
})();
