/* ══ PLS / RAE EM PDF: ler automaticamente (o arquivo não é guardado) ═══
   Aceita a PLS do engenheiro da obra e o RAE (Relatório de Acompanhamento
   de Evolução de Obra) do engenheiro da CAIXA — o RAE traz o % aferido,
   que é o que a CAIXA paga.
   O PDF gerado pela planilha da CAIXA tem texto: cada serviço vem numa
   linha com incidência, % do item e execução na obra. A leitura usa a
   posição dos textos na página (pdf.js) e acontece só no navegador: o
   arquivo nunca é enviado ao servidor. Depois de lido, conferido e com
   a medição confirmada, só os percentuais ficam gravados e o arquivo é
   descartado. PDF digitalizado (só imagem) não tem texto: a grade é
   preenchida à mão. */

const PDFJS_URL    = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

/* serviços na ordem da PLS — a posição é o nº do item no tracker */
const PLS_SERVICOS = ['Serviços Preliminares e Gerais', 'Infraestrutura', 'Supra estrutura', 'Paredes e Painéis', 'Esquadrias',
  'Vidros e Plásticos', 'Coberturas', 'Impermeabilizações', 'Revestimentos Internos', 'Forros', 'Revestimentos Externos', 'Pintura',
  'Pisos', 'Acabamentos', 'Inst. Elétricas e Telefônicas', 'Instalações Hidráulicas', 'Inst. Esgoto e Águas Pluviais',
  'Louças e Metais', 'Complementos', 'Outros Serviços'];

let _pdfjs = null;
async function carregarPdfJs() {
  if (_pdfjs) return _pdfjs;
  _pdfjs = await import(PDFJS_URL);
  _pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  return _pdfjs;
}

const numPLS  = s => parseFloat(String(s).replace(/\./g, '').replace(',', '.'));
const ehNum   = s => /^\d{1,3}(\.\d{3})*,\d{2}$/.test(s);
const ehData  = s => /^\d{2}\/\d{2}\/\d{4}$/.test(s);
const semAcento = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/* lê a 1ª página da PLS: % de cada item e os campos de controle */
async function lerPLS(arquivo) {
  const pdfjs = await carregarPdfJs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()) }).promise;
  const pg = await doc.getPage(1), vp = pg.getViewport({ scale: 1 });
  const tc = await pg.getTextContent();
  const t = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str.trim(), x: i.transform[4], y: vp.height - i.transform[5] }));
  const r = { temTexto: t.length > 20, itens: {}, achados: 0 };
  if (!r.temTexto) return r;

  // tabela de serviços fica à esquerda; à direita vem a curva/cronograma (no RAE os valores
  // executados ficam colados no meio da página, por isso o limite passa um pouco do meio)
  const meio  = vp.width * 0.56;
  const linha = it => t.filter(o => Math.abs(o.y - it.y) <= 3).sort((a, b) => a.x - b.x);
  const acha  = (...rots) => { for (const rot of rots) { const o = t.find(o => semAcento(o.s).startsWith(semAcento(rot))); if (o) return o; } return null; };
  r.tipo = /relatorio de acompanhamento de evolucao de obra/.test(semAcento(t.map(o => o.s).join(' '))) ? 'RAE' : 'PLS';

  PLS_SERVICOS.forEach((nome, k) => {
    const rot = acha(nome);
    if (!rot) return;
    const l = linha(rot).filter(o => o.x > rot.x && o.x < meio);
    const nums = l.filter(o => ehNum(o.s)).map(o => numPLS(o.s));
    const pct  = l.find(o => /^\d+(,\d+)?\s*%$/.test(o.s));
    let v;
    if (pct) v = numPLS(pct.s.replace('%', ''));                  // PLS: "55%"
    else if (nums.length >= 3) v = nums[1];                       // RAE: incidência | % do item | execução na obra
    else if (nums.length >= 2 && nums[0] > 0) v = Math.round(nums[nums.length - 1] / nums[0] * 100);   // execução na obra ÷ incidência
    else v = 0;
    r.itens[k + 1] = Math.min(100, Math.max(0, v));
    r.achados++;
  });

  const numeroDaLinha = (rots, ultimo) => {
    const o = acha(...rots); if (!o) return null;
    const ns = linha(o).filter(x => x.x > o.x && x.x < meio && ehNum(x.s));
    return ns.length ? numPLS((ultimo ? ns[ns.length - 1] : ns[0]).s) : null;
  };
  r.acumAtual    = numeroDaLinha(['Mensurado Acumulado Atual'], true);
  r.acumAnterior = numeroDaLinha(['Mensurado acumulado no mês anterior', 'Mensurado acumulado na etapa anterior'], true);
  r.etapaPct     = numeroDaLinha(['% Executado nessa etapa', 'Variação do período'], true);
  if (r.tipo === 'RAE') r.plsDeclarado = numeroDaLinha(['Qual o percentual acumulado informado na PLS'], true);
  const er = acha('Etapa de referência');
  if (er) { const n = linha(er).find(x => x.x > er.x && x.x < meio && /^\d+$/.test(x.s)); r.etapaRef = n ? +n.s : null; }
  const dl = acha('Data do Levantamento', 'Data Vistoria');
  if (dl) { const d = linha(dl).find(x => x.x > dl.x && ehData(x.s)); r.dataLevantamento = d ? d.s : null; }
  const al = acha('Data Emissão Alvará');
  if (al) { const ds = linha(al).filter(x => x.x > al.x && ehData(x.s)); r.alvaraEmissao = ds[0] ? ds[0].s : null; r.alvaraVigencia = ds[1] ? ds[1].s : null; }
  return r;
}

const dataBR = s => { const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(s || ''); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; };

/* ── no formulário de nova medição ─────────────────────────────── */
let plsArquivoPendente = null;   // PDF escolhido — só fica na memória do navegador até confirmar a medição
let plsLida = null;

async function escolherPLS(input) {
  const arq = input.files && input.files[0];
  const box = document.getElementById('pls-leitura');
  plsArquivoPendente = null; plsLida = null;
  buildGradePLS();                                  // volta a grade ao estado inicial antes de ler outro arquivo
  if (!arq) { box.style.display = 'none'; return; }
  if (!/\.pdf$/i.test(arq.name) && arq.type !== 'application/pdf') {
    box.className = 'alert alert-warn'; box.innerHTML = 'Envie o PDF da PLS ou do RAE.'; box.style.display = ''; input.value = ''; return;
  }
  plsArquivoPendente = arq;
  box.className = 'alert alert-info'; box.innerHTML = 'Lendo o PDF…'; box.style.display = '';
  let r;
  try { r = await lerPLS(arq); }
  catch (e) {
    console.error('PLS:', e);
    box.className = 'alert alert-warn';
    box.innerHTML = `Não foi possível ler o PDF (${esc(e.message || String(e))}). Preencha a grade abaixo.`;
    return;
  }
  plsLida = r;
  if (!r.temTexto || r.achados < 15) {
    box.className = 'alert alert-warn';
    box.innerHTML = `📄 <strong>${esc(arq.name)}</strong>: ` + (r.temTexto
      ? `Só ${r.achados} de 20 serviços foram reconhecidos — confira e complete a grade abaixo.`
      : 'Este PDF é digitalizado (imagem), sem texto para ler: preencha a grade abaixo com a coluna "Execução do Item".');
  }
  // preenche a grade com os % do documento
  document.querySelectorAll('#pls-tbody .pls-inp').forEach(inp => {
    const v = r.itens[+inp.dataset.ordem];
    if (v !== undefined) inp.value = v;
  });
  conferirPLS();
  if (r.temTexto && r.achados >= 15) mostrarLeituraPLS(arq, r);
}

/* resumo da leitura + conferências do documento */
function mostrarLeituraPLS(arq, r) {
  const box = document.getElementById('pls-leitura');
  const pago = Math.round(pagoAcumulado() * 100) / 100;
  const calc = Math.round(plsAcumulado(r.itens) * 100) / 100;
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const ok = [], alerta = [];
  const doc = r.tipo === 'RAE' ? 'o RAE' : 'a PLS';
  ok.push(`${r.achados} serviços lidos · acumulado ${r.tipo === 'RAE' ? 'aferido ' : ''}${r.acumAtual != null ? pct2(r.acumAtual) : pct2(calc)}`);
  if (r.plsDeclarado != null) {
    const dif = (r.acumAtual ?? calc) - r.plsDeclarado;
    if (dif <= -20) alerta.push(`<strong>Aferição muito abaixo da PLS:</strong> a CAIXA aferiu ${pct2(r.acumAtual ?? calc)} e a PLS declarou ${pct2(r.plsDeclarado)}.`);
    else ok.push(`PLS declarou ${pct2(r.plsDeclarado)} → CAIXA aferiu ${pct2(r.acumAtual ?? calc)} (${dif >= 0 ? '+' : ''}${pct2(dif)})`);
  }
  if (r.acumAtual != null && Math.abs(r.acumAtual - calc) > 0.05)
    alerta.push(`O "Mensurado Acumulado Atual" ${r.tipo === 'RAE' ? 'do RAE' : 'da PLS'} (${pct2(r.acumAtual)}) não bate com a soma dos itens (${pct2(calc)}).`);
  if (r.acumAnterior != null) {
    const d = r.acumAnterior - pago;
    if (Math.abs(d) > 0.05)
      alerta.push(`<strong>Acumulado anterior errado:</strong> ${doc} informa ${pct2(r.acumAnterior)}, mas o total já pago é ${pct2(pago)}. ` +
        `Assim a etapa sai ${pct2((r.acumAtual ?? calc) - r.acumAnterior)} em vez de ${pct2((r.acumAtual ?? calc) - pago)} ` +
        `(${d > 0 ? 'a menos' : 'a mais'} ≈ ${fmt(Math.abs(d) / 100 * BASE_OBRA)}). ${r.tipo === 'RAE' ? 'Confira com a CAIXA.' : 'Peça a correção da linha "Acumul. Aferido" ao RT.'}`);
    else ok.push(`acumulado anterior ${pct2(r.acumAnterior)} = total pago`);
  }
  if (r.etapaPct != null) ok.push(`% desta etapa ${r.tipo === 'RAE' ? 'no RAE' : 'na PLS'}: ${pct2(r.etapaPct)}`);
  if (r.alvaraVigencia) {
    const v = dataBR(r.alvaraVigencia);
    if (v && v < hoje) alerta.push(`<strong>Alvará vencido</strong> em ${r.alvaraVigencia} (${doc} declara válido).`);
    else if (v && (v - hoje) / 864e5 <= 60) alerta.push(`<strong>Alvará vence em ${r.alvaraVigencia}</strong> — providencie a renovação antes da próxima medição.`);
    else ok.push(`alvará válido até ${r.alvaraVigencia}`);
  }
  if (r.dataLevantamento) {
    const d = dataBR(r.dataLevantamento);
    const ult = medicoesConfirmadas.length ? dataBR(medicoesConfirmadas[medicoesConfirmadas.length - 1].data) : null;
    if (d && ((ult && d <= ult) || (hoje - d) / 864e5 > 60))
      alerta.push(`<strong>Data ${r.tipo === 'RAE' ? 'da vistoria' : 'do levantamento'} desatualizada:</strong> ${r.dataLevantamento}` + (ult ? ` (última medição em ${medicoesConfirmadas[medicoesConfirmadas.length - 1].data})` : '') + '.');
    else ok.push(`${r.tipo === 'RAE' ? 'vistoria' : 'levantamento'} em ${r.dataLevantamento}`);
  }
  if (r.etapaRef != null) ok.push(`etapa de referência ${r.etapaRef}`);
  box.className = alerta.length ? 'alert alert-warn' : 'alert alert-ok';
  box.innerHTML = `📄 <strong>${esc(arq.name)}</strong> — ${r.tipo === 'RAE' ? 'RAE da CAIXA lido: grade preenchida com o % aferido (é o que a CAIXA paga)' : 'PLS lida: grade preenchida com a PLS'}. O arquivo não é guardado.<br>✓ ${ok.join(' · ')}` +
    (alerta.length ? '<br>' + alerta.map(a => '⚠️ ' + a).join('<br>') : '');
  box.style.display = '';
}

function limparPLSpendente() {
  plsArquivoPendente = null; plsLida = null;
  const inp = document.getElementById('pls-arquivo'); if (inp) inp.value = '';
  const box = document.getElementById('pls-leitura'); if (box) box.style.display = 'none';
}

/* medição já confirmada sem PLS registrada: lê o PDF só para gravar os % dos itens */
function lerPLSexistente(idx) {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'application/pdf,.pdf';
  inp.onchange = async () => {
    const arq = inp.files[0], m = medicoesConfirmadas[idx]; if (!arq || !m) return;
    let r;
    try { r = await lerPLS(arq); } catch (e) { alert('Não foi possível ler o PDF: ' + (e.message || e)); return; }
    if (!r.temTexto || r.achados < 15) { alert('Não deu para ler os itens deste PDF (digitalizado ou fora do padrão da PLS).'); return; }
    if (!confirm(`Registrar na ${m.num}ª medição ${r.tipo === 'RAE' ? 'o RAE lido (acumulado aferido' : 'a PLS lida (acumulado'} ${pct2(r.acumAtual ?? plsAcumulado(r.itens))})?\n\nSó os percentuais são gravados; o arquivo não é guardado.`)) return;
    m.pls = r.itens;
    salvarMedicoes(); buildMedicoesConfirmadas();
  };
  inp.click();
}
