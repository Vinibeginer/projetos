/* ══ MÃO DE OBRA ══════════════════════════════════════════════ */
let MO_TETO = 0;   // soma dos tetos das frentes com teto (andares)

/* frentes de serviço: cada pagamento pertence a uma; 'outros' não tem teto */
const MO_FRENTES = [
  { id:'p1',     nome:'1º andar',        teto:true  },
  { id:'p2',     nome:'2º andar',        teto:true  },
  { id:'p3',     nome:'3º andar',        teto:true  },
  { id:'outros', nome:'Outros serviços', teto:false },
];
let moTetos  = {};        // { p1: 91055.3, p2: 70000, p3: 70000 } — vem de obras.mo_tetos
let moFrente = 'geral';   // frente exibida na aba ('geral' = resumo de todas)

function frenteDe(p)   { return p.frente || 'p1'; }
function nomeFrente(f) { const x = MO_FRENTES.find(y => y.id === f); return x ? x.nome : f; }
function temTeto(f)    { return f === 'geral' || !!(MO_FRENTES.find(y => y.id === f) || {}).teto; }
function pagamentosDa(f) { return f === 'geral' ? moPagamentos : moPagamentos.filter(p => frenteDe(p) === f); }
function tetoDa(f) {
  if (f === 'geral') return MO_FRENTES.filter(x => x.teto).reduce((s, x) => s + (moTetos[x.id] || 0), 0);
  return moTetos[f] || 0;
}
/* pago que consome teto: MO e adiantamentos; em 'geral', só os andares */
function pagoDa(f) {
  const lista = f === 'geral' ? moPagamentos.filter(p => temTeto(frenteDe(p))) : pagamentosDa(f);
  return lista.filter(p => p.tipo === 'mo' || p.tipo === 'adiantamento').reduce((s, p) => s + p.valor, 0);
}
function carregarTetosMO(obra) {
  const t = (obra && obra.mo_tetos) || {};
  moTetos = Object.keys(t).length ? Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Number(v) || 0]))
                                  : { p1: Number(obra && obra.mo_teto) || MO_TETO || 0 };
  MO_TETO = tetoDa('geral');
  moFrente = 'geral';
}

const MO_ITENS_DEF = [
  { id:1,  desc:'Serviços preliminares / barracão',         orcado:1358  },
  { id:2,  desc:'Sapatas, baldrame, alicerce',              orcado:12729 },
  { id:3,  desc:'Impermeabilização do alicerce',            orcado:1608  },
  { id:4,  desc:'Alvenaria + pilares + vigas superiores',   orcado:23271 },
  { id:5,  desc:'Laje (90,94 m²)',                          orcado:17352 },
  { id:6,  desc:'Esgoto + instalação hidráulica',           orcado:3108  },
  { id:7,  desc:'Infra elétrica (chumbação + quadro)',      orcado:2487  },
  { id:8,  desc:'Engradamento + caixonetes',                orcado:870   },
  { id:9,  desc:'Janelas, básculas e portas',               orcado:3791  },
  { id:10, desc:'Chapisco e reboco (505,62 m²)',            orcado:23252 },
  { id:11, desc:'Contrapiso + concretagem + regularização', orcado:7913  },
  { id:12, desc:'Piso (80,14 m²) e rodapé',                orcado:6425  },
  { id:13, desc:'Revestimento (80,90 m²)',                  orcado:6034  },
  { id:14, desc:'Soleiras',                                 orcado:542   },
  { id:15, desc:'Bancadas (cozinha, lavabo, suíte)',        orcado:1430  },
  { id:16, desc:'Concretagem varanda / regularização',      orcado:2859  },
];

// Pagamentos já realizados com base nos comprovantes
const MO_PAGAMENTOS_DEF = [
  { id:1, data:'12/08/2025', dest:'Fábio de Barros da Silva', ref:'Pix etapa inicial — sapatas e baldrame',       valor:7000,   tipo:'mo',         itemId:2  },
  { id:2, data:'30/08/2025', dest:'Fábio de Barros da Silva', ref:'Pix complemento infraestrutura',               valor:3500,   tipo:'mo',         itemId:2  },
  { id:3, data:'13/09/2025', dest:'Fábio de Barros da Silva', ref:'Pix impermeabilização + serviços preliminares',valor:2000,   tipo:'mo',         itemId:3  },
  { id:4, data:'21/09/2025', dest:'Fábio de Barros da Silva', ref:'Pix regularização e aterro',                   valor:6325,   tipo:'mo',         itemId:11 },
  { id:6, data:'12/06/2026', dest:'Barros Rezende Construtora', ref:'Recibo 1ª etapa — esgoto + infraestrutura', valor:4700,   tipo:'mo',         itemId:6  },
  { id:7, data:'19/06/2026', dest:'Barros Rezende Construtora', ref:'Recibo saldo — esgoto + contrapiso',        valor:3965.30,tipo:'mo',         itemId:6  },
];

// projeção próximas etapas com base no avanço físico
const MO_PROJECAO_DEF = [
  { id:4,  desc:'Alvenaria + pilares + vigas',  orcado:23271, prevPct:30,  quando:'Semana 22–26/06/2026 (em andamento)' },
  { id:5,  desc:'Laje (90,94 m²)',              orcado:17352, prevPct:100, quando:'Após conclusão da alvenaria' },
  { id:7,  desc:'Infra elétrica interna',       orcado:2487,  prevPct:90,  quando:'Concomitante à alvenaria (falta 90% da elétrica interna)' },
  { id:8,  desc:'Engradamento + caixonetes',    orcado:870,   prevPct:100, quando:'Cobertura' },
  { id:9,  desc:'Janelas, básculas e portas',   orcado:3791,  prevPct:100, quando:'Após laje' },
  { id:10, desc:'Chapisco e reboco',            orcado:23252, prevPct:100, quando:'Após esquadrias' },
  { id:11, desc:'Rede de águas pluviais',       orcado:1300,  prevPct:100, quando:'Após cobertura' },
  { id:12, desc:'Piso e rodapé',               orcado:6425,  prevPct:100, quando:'Acabamento' },
  { id:13, desc:'Revestimento',                orcado:6034,  prevPct:100, quando:'Acabamento' },
  { id:14, desc:'Soleiras',                    orcado:542,   prevPct:100, quando:'Final' },
  { id:15, desc:'Bancadas',                    orcado:1430,  prevPct:100, quando:'Final' },
  { id:16, desc:'Concretagem varanda',          orcado:2859,  prevPct:100, quando:'Final' },
];

let moPagamentos = [];

function salvarMO() {
  espelharLocal(); atualizarTimestamp(); sincronizarNuvem();
}

function carregarMO() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  try { const e = JSON.parse(raw); if (e.moPagamentos) moPagamentos = e.moPagamentos; } catch(e){}
}

function totalMOPago() {
  return moPagamentos.filter(p => p.tipo === 'mo' || p.tipo === 'adiantamento')
    .reduce((s, p) => s + p.valor, 0);
}
function totalMaterial() {
  return moPagamentos.filter(p => p.tipo === 'material').reduce((s,p)=>s+p.valor,0);
}

function buildMOCards() {
  const f      = moFrente;
  const lista  = pagamentosDa(f);
  const teto   = tetoDa(f);
  const comTeto = temTeto(f) && teto > 0;
  const pago   = temTeto(f) ? pagoDa(f) : lista.filter(p => p.tipo !== 'material').reduce((s, p) => s + p.valor, 0);
  const saldo  = teto - pago;
  const pct    = comTeto ? Math.round(pago / teto * 100) : 0;
  const proxVal = obraOriginal && f === 'p1' ? (MO_ITENS_DEF.find(i=>i.id===4)?.orcado || 0) : 0;
  const set = (id, txt) => { const e = document.getElementById(id); if (e) e.textContent = txt; };

  set('mo-lbl-pago', f === 'geral' ? 'Total pago MO (andares)' : 'Total pago — ' + nomeFrente(f));
  set('mo-total-pago',    fmt(pago));
  set('mo-total-pago-pct', comTeto ? pct + '% do teto' : 'fora do orçamento de MO');
  set('mo-saldo',         comTeto ? fmt(saldo) : '—');
  set('mo-proximo',       fmt(proxVal));
  set('mo-consumo-pct',   comTeto ? pct + '%' : '—');
  set('mo-material',      fmt(lista.filter(p => p.tipo === 'material').reduce((s, p) => s + p.valor, 0)));
  set('mo-n-pagamentos',  lista.length);
  document.querySelectorAll('.js-mo-teto').forEach(e => e.textContent = comTeto ? fmt(teto) : 'sem teto');
  const bar = document.getElementById('mo-consumo-bar');
  bar.style.width      = Math.min(pct, 100) + '%';
  bar.style.background = pct > 80 ? 'var(--red-mid)' : pct > 60 ? 'var(--amber-mid)' : 'var(--green-mid)';
  document.getElementById('mo-bloco-teto').style.display = comTeto ? '' : 'none';
  const ed = document.getElementById('mo-editar-teto');
  if (ed) ed.style.visibility = (podeEditar && f !== 'geral' && temTeto(f)) ? 'visible' : 'hidden';
  const cardSaldo = document.getElementById('mo-saldo').closest('.card');
  if (cardSaldo) cardSaldo.style.borderColor = comTeto && saldo < 0 ? 'var(--red)' : '';

  const barPct  = comTeto ? Math.min(pago / teto * 100, 100) : 0;
  const projPct = comTeto ? Math.min(proxVal / teto * 100, 100 - barPct) : 0;
  document.getElementById('mo-bar-pago').style.width = barPct + '%';
  document.getElementById('mo-bar-pago').textContent  = barPct > 6 ? fmt(pago) : '';
  document.getElementById('mo-bar-prev').style.left   = barPct + '%';
  document.getElementById('mo-bar-prev').style.width  = projPct + '%';
}

/* botões das frentes + tabela de resumo (Geral) */
function buildMOFrentes() {
  const wrap = document.getElementById('mo-frentes');
  if (!wrap) return;
  const botao = (id, nome, extra) =>
    '<button class="mo-frente-btn' + (moFrente === id ? ' active' : '') + '" onclick="selecionarFrenteMO(\'' + id + '\')">' +
    esc(nome) + (extra ? '<span class="mo-frente-val">' + extra + '</span>' : '') + '</button>';
  wrap.innerHTML = botao('geral', 'Geral') + MO_FRENTES.map(x => {
    const n = pagamentosDa(x.id).length;
    return botao(x.id, x.nome, n ? n + ' pag.' : '');
  }).join('');

  document.getElementById('mo-resumo').style.display = moFrente === 'geral' ? '' : 'none';
  document.querySelectorAll('.so-p1').forEach(e => e.style.display = moFrente === 'p1' ? '' : 'none');
  const tb = document.getElementById('mo-resumo-tbody');
  tb.innerHTML = '';
  let tTeto = 0, tPago = 0;
  MO_FRENTES.forEach(x => {
    const teto = x.teto ? tetoDa(x.id) : 0;
    const pago = x.teto ? pagoDa(x.id) : pagamentosDa(x.id).filter(p => p.tipo !== 'material').reduce((s, p) => s + p.valor, 0);
    const pct  = teto > 0 ? Math.round(pago / teto * 100) : null;
    tTeto += teto; tPago += pago;
    const tr = document.createElement('tr');
    tr.className = 'mo-resumo-linha';
    tr.onclick = () => selecionarFrenteMO(x.id);
    tr.innerHTML = `
      <td style="font-weight:500">${esc(x.nome)}</td>
      <td class="right" style="color:var(--text2)">${x.teto ? fmt(teto) : 'sem teto'}</td>
      <td class="right" style="font-weight:600;color:var(--green)">${pago ? fmt(pago) : '—'}</td>
      <td class="right" style="color:${teto - pago < 0 ? 'var(--red)' : 'var(--amber)'}">${x.teto ? fmt(teto - pago) : '—'}</td>
      <td class="right">${pct === null ? '—' : pct + '%'}</td>
      <td class="center">${pagamentosDa(x.id).length}</td>`;
    tb.appendChild(tr);
  });
  document.getElementById('mo-resumo-teto').textContent  = fmt(tTeto);
  document.getElementById('mo-resumo-pago').textContent  = fmt(tPago);
  const andares = MO_FRENTES.filter(x => x.teto).reduce((s, x) => s + pagoDa(x.id), 0);
  document.getElementById('mo-resumo-saldo').textContent = fmt(tTeto - andares);
}

function selecionarFrenteMO(f) {
  moFrente = f;
  const sel = document.getElementById('mo-inp-frente');
  if (sel && f !== 'geral') sel.value = f;
  // detalhamento por item e projeção seguem o orçamento do 1º andar
  const ativa = document.querySelector('[id^="mo-tab-btn-"].active');
  if (ativa && ativa.classList.contains('so-p1') && f !== 'p1') showMoTab('pagos', document.getElementById('mo-tab-btn-pagos'));
  buildAllMO();
}

async function editarTetoMO() {
  if (!podeEditar || !temTeto(moFrente) || moFrente === 'geral') return;
  const atual = tetoDa(moFrente);
  const txt = prompt('Teto de mão de obra do ' + nomeFrente(moFrente) + ' (R$):', String(atual).replace('.', ','));
  if (txt === null) return;
  const v = numBR(txt);
  if (!(v > 0)) { alert('Valor inválido.'); return; }
  const novos = { ...moTetos, [moFrente]: v };
  const soma  = MO_FRENTES.filter(x => x.teto).reduce((s, x) => s + (novos[x.id] || 0), 0);
  marcarSync('salvando');
  const { error } = await sbClient().from('obras').update({ mo_tetos: novos, mo_teto: soma }).eq('id', obraAtual.id);
  if (error) { marcarSync('erro', error.message); alert('Não foi possível salvar o teto: ' + error.message); return; }
  moTetos = novos; MO_TETO = soma; obraAtual.mo_teto = soma;
  marcarSync('ok');
  buildAllMO();
}

function buildMOPagamentos() {
  const tb = document.getElementById('mo-pagamentos-tbody');
  tb.innerHTML = '';
  const geral = moFrente === 'geral';
  document.querySelectorAll('.mo-col-frente').forEach(e => e.style.display = geral ? '' : 'none');
  let n = 0;
  moPagamentos.forEach((p, idx) => {
    if (!geral && frenteDe(p) !== moFrente) return;
    n++;
    const [cls, lbl] = p.tipo === 'mo' ? ['b-quitado','MO'] :
                       p.tipo === 'adiantamento' ? ['b-adiant','Adiantamento'] :
                       ['b-material','Material'];
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="color:var(--text3);font-size:12px">${n}</td>
      <td style="white-space:nowrap">${esc(p.data)}</td>
      <td style="color:var(--text2)">${esc(p.dest)}</td>
      <td style="color:var(--text2);font-size:12px">${esc(p.ref)}</td>
      <td class="right" style="font-weight:600;color:var(--green)">${fmt(p.valor)}</td>
      <td class="center"><span class="badge ${cls}">${lbl}</span></td>
      <td style="font-size:12px;color:var(--text2);${geral ? '' : 'display:none'}">${esc(nomeFrente(frenteDe(p)))}</td>
      <td class="center"><button class="btn btn-ghost btn-sm" onclick="removerPagMO(${idx})" style="color:var(--red);border-color:var(--red);">✕</button></td>
    `;
    tb.appendChild(tr);
  });
  const total = pagamentosDa(moFrente).filter(p => p.tipo !== 'material').reduce((s, p) => s + p.valor, 0);
  document.getElementById('mo-tfoot-total').textContent = fmt(total);
}

function buildMOItens() {
  const tb = document.getElementById('mo-itens-tbody');
  tb.innerHTML = '';
  let totalPago = 0;

  MO_ITENS_DEF.forEach(item => {
    const pagos = pagamentosDa('p1').filter(p => p.itemId === item.id && p.tipo !== 'material');
    const pago  = pagos.reduce((s,p)=>s+p.valor,0);
    const saldo = Math.max(0, item.orcado - pago);
    const pct   = Math.min(Math.round(pago / item.orcado * 100), 100);
    totalPago  += pago;

    const [cls, lbl] = pago >= item.orcado ? ['b-quitado','Quitado'] :
                       pago > 0            ? ['b-adiant', 'Parcial']  :
                                             ['b-pendente','Pendente'];
    const barColor = pago >= item.orcado ? 'var(--green-mid)' : pago > 0 ? 'var(--amber-mid)' : 'transparent';

    const tr = document.createElement('tr');
    tr.style.opacity = pago === 0 ? '0.5' : '1';
    tr.innerHTML = `
      <td style="color:var(--text3);font-size:12px">${item.id}</td>
      <td>${esc(item.desc)}</td>
      <td class="right" style="color:var(--text2)">${fmt(item.orcado)}</td>
      <td class="right" style="font-weight:600;color:var(--green)">${pago > 0 ? fmt(pago) : '—'}</td>
      <td class="right" style="color:${saldo>0?'var(--amber)':'var(--green)'}">${saldo > 0 ? fmt(saldo) : '—'}</td>
      <td class="center"><span class="badge ${cls}">${lbl}</span></td>
      <td><div class="bar-bg"><div class="bar-fill" style="width:${pct}%;background:${barColor}"></div></div></td>
    `;
    tb.appendChild(tr);
  });

  const orcado = MO_ITENS_DEF.reduce((s, i) => s + i.orcado, 0);
  document.getElementById('mo-itens-orcado').textContent = fmt(orcado);
  document.getElementById('mo-itens-pago').textContent  = fmt(totalPago);
  document.getElementById('mo-itens-saldo').textContent = fmt(orcado - totalPago);
}

function buildMOProjecao() {
  const tb = document.getElementById('mo-projecao-tbody');
  tb.innerHTML = '';
  let totalProj = 0;
  const pago = pagoDa('p1');
  const teto = tetoDa('p1');

  MO_PROJECAO_DEF.forEach(item => {
    const jaFoi = pagamentosDa('p1').filter(p=>p.itemId===item.id && p.tipo!=='material').reduce((s,p)=>s+p.valor,0);
    const estimado = Math.max(0, (item.orcado * item.prevPct / 100) - jaFoi);
    totalProj += estimado;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="color:var(--text3);font-size:12px">${item.id}</td>
      <td>${esc(item.desc)}</td>
      <td class="right" style="color:var(--text2)">${fmt(item.orcado)}</td>
      <td class="right">${item.prevPct}%</td>
      <td class="right" style="font-weight:600;color:var(--blue)">${fmt(estimado)}</td>
      <td style="font-size:12px;color:var(--text2)">${item.quando}</td>
    `;
    tb.appendChild(tr);
  });

  document.getElementById('mo-proj-total').textContent = fmt(totalProj);
  const totalFuturo = pago + totalProj;
  const alerta = document.getElementById('mo-proj-alerta');
  if (totalFuturo > teto) {
    alerta.className = 'alert alert-warn';
    alerta.textContent = `⚠️ Projeção total (pago R$ ${Math.round(pago).toLocaleString('pt-BR')} + estimado R$ ${Math.round(totalProj).toLocaleString('pt-BR')}) = R$ ${Math.round(totalFuturo).toLocaleString('pt-BR')} — ultrapassa o teto de ${fmt(teto)} em R$ ${Math.round(totalFuturo-teto).toLocaleString('pt-BR')}.`;
  } else {
    alerta.className = 'alert alert-ok';
    alerta.textContent = `✅ Projeção total dentro do teto: R$ ${Math.round(totalFuturo).toLocaleString('pt-BR')} de ${fmt(teto)} (sobra R$ ${Math.round(teto-totalFuturo).toLocaleString('pt-BR')}).`;
  }
}

function buildMOSelectItens() {
  const sel = document.getElementById('mo-inp-item');
  sel.innerHTML = '<option value="">Selecionar item...</option>';
  (obraOriginal ? MO_ITENS_DEF : itens).forEach(i => {
    const o = document.createElement('option');
    o.value = i.id; o.textContent = `${i.id}. ${i.desc}`;
    sel.appendChild(o);
  });
}

/* ══ DESEMBOLSO CONSOLIDADO — MATERIAL + MÃO DE OBRA ═══════════ */
/* Base = saldo do financiamento destinado à obra (dinâmica) */

function buildDesembolso() {
  const mat   = totalMat() + totalMaterial();  // aba Materiais + eventuais lançamentos tipo 'material' na aba MO
  const mo    = totalMOPago();
  const total = mat + mo;

  // base de todos os %: valor da construção (teto − terreno); a CAIXA libera BASE_OBRA dele
  const VC       = valorConstrucao();
  const pctMat   = mat   / VC * 100;
  const pctMO    = mo    / VC * 100;
  const pctTotal = total / VC * 100;
  const relMat   = total > 0 ? mat / total * 100 : 0;
  const relMO    = total > 0 ? mo  / total * 100 : 0;

  const liberado = MED_VAL;                       // acumulado pago pela CAIXA
  const pctLib   = liberado / VC * 100;
  const saldo    = liberado - total;               // dinheiro em caixa ainda não gasto
  const pctSaldo = saldo / VC * 100;

  const fisico   = MED_PCT;                        // % PLS acumulada (avanço físico da construção)
  const executado = fisico / 100 * VC;             // valor da construção já executado
  const desvio   = fisico - pctTotal;              // + = obra adiantada em relação ao gasto
  const proprio  = total - liberado;               // recurso próprio já aplicado
  const proprioPrev = fisico / 100 * Math.max(0, VC - BASE_OBRA);   // parte própria prevista do que já foi executado
  const projetado = fisico > 0 ? total / (fisico / 100) : 0;        // custo final no ritmo atual

  const p1 = v => v.toFixed(1).replace('.', ',') + '%';
  const set = (id, txt) => { const e = document.getElementById(id); if (e) e.textContent = txt; };

  // rótulos da base
  const nota = document.getElementById('ds-nota-base');
  if (nota) nota.innerHTML = 'Percentuais calculados sobre o <strong>valor da construção: ' + fmt(VC) + '</strong>' +
    (ORCAMENTO > 0 && TERRENO > 0 ? ' (teto da operação ' + fmt(ORCAMENTO) + ' − terreno ' + fmt(TERRENO) + ')' : '') + '.' +
    (VC > BASE_OBRA + 1 ? ' A CAIXA libera <strong>' + fmt(BASE_OBRA) + '</strong> dele pelas medições; <strong>' + fmt(VC - BASE_OBRA) + '</strong> são recurso próprio.' : '');
  set('ds-base-sub', 'de ' + fmt(VC) + ' (construção)');
  set('ds-base-th',  '(' + fmt(VC) + ')');

  // cards
  set('ds-mat',   fmt(mat));
  set('ds-mat-pct-big', p1(pctMat));
  set('ds-mat-sub', materiais.length + ' compra(s) · ' + p1(relMat) + ' do gasto');
  set('ds-mo',    fmt(mo));
  set('ds-mo-pct-big', p1(pctMO));
  set('ds-mo-sub', MO_TETO > 0 ? Math.round(pagoDa('geral') / MO_TETO * 100) + '% do teto dos andares' : '—');
  set('ds-total', fmt(total));
  set('ds-total-pct-big', p1(pctTotal));
  set('ds-pct',    p1(pctTotal));
  set('ds-fisico', p1(fisico));
  set('ds-fisico-sub', '= ' + fmt(executado) + ' executado · CAIXA pagou ' + fmt(liberado));
  set('ds-desvio', (desvio >= 0 ? '+' : '') + p1(desvio));
  set('ds-desvio-sub', desvio >= 0
      ? 'obra executada ' + fmt(executado - total) + ' acima do gasto'
      : 'gasto ' + fmt(total - executado) + ' acima do executado');
  set('ds-proprio', fmt(proprio));
  set('ds-proprio-sub', 'previsto até aqui ' + fmt(proprioPrev) + (proprio - proprioPrev > 1 ? ' · ' + fmt(proprio - proprioPrev) + ' a mais' : ''));
  const cardPr = document.getElementById('ds-card-proprio');
  if (cardPr) cardPr.className = 'card ' + (proprio > proprioPrev + 1 ? 'warn' : 'ok');
  set('ds-projetado', projetado ? fmt(projetado) : '—');
  set('ds-projetado-sub', projetado ? (projetado > VC ? fmt(projetado - VC) + ' acima' : fmt(VC - projetado) + ' abaixo') +
      ' da construção · compras antecipadas de material elevam esta projeção' : 'sem avanço medido');
  const cardPj = document.getElementById('ds-card-projetado');
  if (cardPj) cardPj.className = 'card ' + (projetado > VC ? 'warn' : 'ok');
  set('ds-t-lib-orig', medicoesConfirmadas.length + ' medição(ões) confirmada(s)');
  set('ds-t-mo-orig', MO_TETO > 0 ? 'teto dos andares ' + fmt(MO_TETO) : 'CAIXA + recurso próprio');
  buildRecursosOperacao();
  const cardDesvio = document.getElementById('ds-card-desvio');
  if (cardDesvio) cardDesvio.className = 'card ' + (desvio >= 0 ? 'ok' : 'warn');

  // barra empilhada
  const bMat = Math.min(pctMat, 100);
  const bMO  = Math.min(pctMO, Math.max(0, 100 - bMat));
  const barMat = document.getElementById('ds-bar-mat');
  const barMO  = document.getElementById('ds-bar-mo');
  if (barMat) { barMat.style.width = bMat + '%'; barMat.textContent = bMat > 7 ? 'Materiais ' + p1(pctMat) : ''; }
  if (barMO)  { barMO.style.left = bMat + '%'; barMO.style.width = bMO + '%'; barMO.textContent = bMO > 5 ? 'MO ' + p1(pctMO) : ''; }
  set('ds-leg-mat',   p1(pctMat));
  set('ds-leg-mo',    p1(pctMO));
  set('ds-leg-falta', p1(Math.max(0, 100 - pctTotal)));

  // tabela
  set('ds-t-mat',       fmt(mat));
  set('ds-t-mat-pci',   p1(pctMat));
  set('ds-t-mat-rel',   p1(relMat));
  set('ds-t-mo',        fmt(mo));
  set('ds-t-mo-pci',    p1(pctMO));
  set('ds-t-mo-rel',    p1(relMO));
  set('ds-t-total',     fmt(total));
  set('ds-t-total-pci', p1(pctTotal));
  set('ds-t-lib',       fmt(liberado));
  set('ds-t-lib-pci',   p1(pctLib));
  set('ds-t-lib-rel',   liberado > 0 ? p1(total / liberado * 100) + ' já aplicado' : '—');
  set('ds-t-saldo',     fmt(saldo));
  set('ds-t-saldo-pci', p1(pctSaldo));
  set('ds-t-saldo-obs', saldo >= 0
      ? 'recurso CAIXA ainda disponível para as próximas compras e pagamentos'
      : 'gasto acima do liberado — diferença coberta por recursos próprios');

  // alerta
  const al = document.getElementById('ds-alerta');
  if (al) {
    if (saldo >= 0) {
      al.className = 'alert alert-ok';
      al.innerHTML = 'Desembolsado <strong>' + p1(pctTotal) + '</strong> da construção (materiais ' + p1(pctMat) +
        ' + MO ' + p1(pctMO) + '). A CAIXA já liberou <strong>' + p1(pctLib) +
        '</strong> — sobra <strong>' + p1(pctSaldo) + '</strong> em caixa' +
        (isAdmin ? ' (' + fmt(saldo) + ').' : '.');
    } else {
      al.className = 'alert alert-warn';
      al.innerHTML = 'Desembolsado <strong>' + p1(pctTotal) + '</strong> da construção, acima dos <strong>' + p1(pctLib) +
        '</strong> liberados pela CAIXA. A diferença saiu de recursos próprios.';
    }
  }
}

/* quadro "Recursos da operação": teto = terreno + construção; construção = CAIXA + recurso próprio */
function buildRecursosOperacao() {
  const tb = document.getElementById('rec-tbody');
  const topo = document.getElementById('rec-topo');
  if (!tb && !topo) return;
  const VC = valorConstrucao(), teto = ORCAMENTO > 0 ? ORCAMENTO : VC + TERRENO;
  const proprioObra = Math.max(0, VC - BASE_OBRA);
  const liberado = medicoesConfirmadas.reduce((s, m) => s + (+m.valor || 0), 0);
  const gasto = totalMat() + totalMaterial() + totalMOPago();
  const aplicado = gasto - liberado;
  const executado = MED_PCT / 100 * VC;
  const prevAteAqui = MED_PCT / 100 * proprioObra;
  const p1 = v => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',') + '%';
  const card = (lbl, val, sub, cls) => `<div class="card ${cls || ''}"><div class="card-label">${lbl}</div><div class="card-value">${val}</div><div class="card-sub">${sub}</div></div>`;

  if (topo) topo.innerHTML =
    card('Teto da operação', fmt(teto), 'terreno + construção') +
    (TERRENO > 0 ? card('Terreno', fmt(TERRENO), p1(TERRENO / teto * 100) + ' do teto · quitado na aquisição', 'dash') : '') +
    card('Construção', fmt(VC), obraOriginal ? '≈ ' + fmt(VC / 227) + '/m² (227 m²)' : 'base do avanço físico', 'info') +
    card('CAIXA p/ construção', fmt(BASE_OBRA), p1(BASE_OBRA / VC * 100) + ' da construção · liberado ' + fmt(liberado), 'ok') +
    (proprioObra > 0 ? card('Recurso próprio previsto', fmt(proprioObra), p1(proprioObra / VC * 100) + ' da construção · aplicado ' + fmt(Math.max(0, aplicado)), aplicado > proprioObra ? 'warn' : '') : '');

  if (tb) {
    const linha = (nome, val, pTeto, pCons, sit, estilo) =>
      `<tr${estilo ? ` style="${estilo}"` : ''}><td>${nome}</td><td class="right" style="font-weight:600">${fmt(val)}</td>` +
      `<td class="right">${pTeto}</td><td class="right">${pCons}</td><td style="font-size:12px;color:var(--text2)">${sit}</td></tr>`;
    tb.innerHTML =
      linha('<strong>Teto da operação</strong>', teto, '100%', '—', 'terreno + construção', 'background:var(--surface2)') +
      (TERRENO > 0 ? linha('Terreno', TERRENO, p1(TERRENO / teto * 100), '—', 'quitado na aquisição') : '') +
      linha('<strong>Construção</strong>', VC, p1(VC / teto * 100), '100%', `executado ${p1(MED_PCT)} ≈ ${fmt(executado)} · gasto ${fmt(gasto)}`) +
      linha('&nbsp;&nbsp;↳ CAIXA (medições)', BASE_OBRA, p1(BASE_OBRA / teto * 100), p1(BASE_OBRA / VC * 100),
        `liberado ${fmt(liberado)} (${medicoesConfirmadas.length} medições) · a liberar ${fmt(BASE_OBRA - liberado)}`) +
      (proprioObra > 0 ? linha('&nbsp;&nbsp;↳ Recurso próprio', proprioObra, p1(proprioObra / teto * 100), p1(proprioObra / VC * 100),
        `previsto até aqui ${fmt(prevAteAqui)} · aplicado ${fmt(Math.max(0, aplicado))}`) : '');
  }

  const al = document.getElementById('rec-alerta');
  if (al) {
    if (aplicado > proprioObra && proprioObra > 0) {
      al.className = 'alert alert-warn';
      al.innerHTML = `⚠️ O recurso próprio já aplicado (<strong>${fmt(aplicado)}</strong>) passou o previsto para a construção inteira (<strong>${fmt(proprioObra)}</strong>), com ${p1(MED_PCT)} da obra executada. Isso indica <strong>custo acima do orçamento</strong> — ou compras de material antecipadas. Acompanhe na aba Projeção de custos.`;
    } else if (aplicado > prevAteAqui + 1) {
      al.className = 'alert alert-warn';
      al.innerHTML = `Recurso próprio aplicado (<strong>${fmt(aplicado)}</strong>) acima do previsto até aqui (${fmt(prevAteAqui)}), mas ainda dentro do previsto para a obra inteira (${fmt(proprioObra)}).`;
    } else {
      al.className = 'alert alert-ok';
      al.innerHTML = `Recurso próprio aplicado (${fmt(Math.max(0, aplicado))}) dentro do previsto até aqui (${fmt(prevAteAqui)}).`;
    }
  }
}

function buildAllMO() {
  const dl = document.getElementById('mo-dest-lista');
  if (dl) dl.innerHTML = [...new Set(moPagamentos.map(p => p.dest).filter(Boolean))].map(d => '<option value="' + esc(d) + '">').join('');
  const sel = document.getElementById('mo-inp-frente');
  if (sel && !sel.options.length) {
    sel.innerHTML = MO_FRENTES.map(x => '<option value="' + x.id + '">' + esc(x.nome) + '</option>').join('');
    sel.value = moFrente === 'geral' ? 'p1' : moFrente;
  }
  buildMOFrentes();
  buildMOCards();
  buildMOPagamentos();
  buildMOItens();
  buildMOProjecao();
  buildDesembolso();
}

function showMoTab(t, el) {
  document.querySelectorAll('[id^="mo-panel-"]').forEach(p => p.style.display='none');
  document.querySelectorAll('[id^="mo-tab-btn-"]').forEach(b => b.classList.remove('active'));
  document.getElementById('mo-panel-'+t).style.display = 'block';
  el.classList.add('active');
  if (t==='itens')    buildMOItens();
  if (t==='projecao') buildMOProjecao();
}

function registrarPagamentoMO() {
  const data  = document.getElementById('mo-inp-data').value;
  const dest  = document.getElementById('mo-inp-dest').value.trim();
  const valor = parseFloat(document.getElementById('mo-inp-valor').value.replace(',','.'));
  const tipo  = document.getElementById('mo-inp-tipo').value;
  const itemId= parseInt(document.getElementById('mo-inp-item').value) || null;
  const ref   = document.getElementById('mo-inp-ref').value.trim();
  const msg   = document.getElementById('mo-msg');

  if (!data || !dest || isNaN(valor) || valor <= 0) {
    msg.textContent='Preencha data, destinatário e valor.'; msg.className='msg error'; return;
  }
  const dateStr = new Date(data+'T12:00:00').toLocaleDateString('pt-BR');
  const destNome = dest;
  moPagamentos.push({
    id: moPagamentos.length + 1,
    data: dateStr, dest: destNome,
    ref: ref || (tipo==='adiantamento' ? 'Adiantamento' : tipo==='material' ? 'Material' : 'Pagamento MO'),
    valor, tipo, itemId,
    frente: document.getElementById('mo-inp-frente').value || 'p1'
  });
  msg.textContent = `✓ Pagamento de ${fmt(valor)} registrado em ${nomeFrente(moPagamentos[moPagamentos.length-1].frente)}.`;
  msg.className = 'msg';
  setTimeout(()=>{msg.textContent='';},3000);
  document.getElementById('mo-inp-valor').value = '';
  document.getElementById('mo-inp-ref').value   = '';
  salvarMO(); buildAllMO();
}

function removerPagMO(idx) {
  if (!confirm('Remover este pagamento?')) return;
  const desc = moPagamentos[idx].dest;
  moPagamentos.splice(idx, 1);
  salvarMO(); buildAllMO();
}
