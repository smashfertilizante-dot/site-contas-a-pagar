// dashboard.js: cartões e gráficos.
// ---------------------------------------------------------------- dashboard
const hojeMes = hoje().slice(0, 7);
$('#d-de').value = mesMais(hojeMes, -5);
$('#d-ate').value = mesMais(hojeMes, 2);
$('#d-de').oninput = $('#d-ate').oninput = () => desenharDash();
const PERIODOS = {'8 meses': [-5, 2], 'Este mês': [0, 0], Trimestre: [0, 2]}; // meses contados a partir do atual

// ---------------------------------------------------------------- saudação
// "Bom dia, Nome" e a hora, pelo relógio do aparelho. Fica à parte: se falhar, o Dashboard continua.
const saudacao = document.createElement('section');
saudacao.className = 'saudacao';
saudacao.hidden = true;
saudacao.innerHTML = '<h2></h2><time></time>';
$('#view-dash').prepend(saudacao);
// Um cartão só: saudação em cima e o período dos gráficos embaixo.
(() => {
  const cartao = $('#d-de').closest('.painel'), campos = cartao.querySelector('.filtros');
  cartao.classList.add('painel-periodo');
  cartao.prepend(saudacao, Object.assign(document.createElement('div'), {className: 'sub', textContent: 'Visão geral dos vencimentos, pagamentos e fornecedores.'}));
  campos.removeAttribute('style');
  campos.className = 'periodo';
  campos.querySelector('.sub')?.remove();
  const [de, ate] = campos.querySelectorAll('label');
  de.firstChild.textContent = 'De'; ate.firstChild.textContent = 'Até';
  $('#d-de').setAttribute('aria-label', 'Período de'); $('#d-ate').setAttribute('aria-label', 'Período até');
  campos.insertAdjacentHTML('afterbegin', `<div class="segmentos forte" id="d-periodos" role="group" aria-label="Período">${Object.keys(PERIODOS).map(p => `<button type="button" data-periodo="${p}">${p}</button>`).join('')}</div>`);
  $('#d-periodos').onclick = e => {
    const p = PERIODOS[e.target.dataset.periodo];
    if (!p) return;
    $('#d-de').value = mesMais(hojeMes, p[0]); $('#d-ate').value = mesMais(hojeMes, p[1]);
    desenharDash();
  };
})();
let verTabela = false; // quadro de meses: gráfico ou tabela
let nomeSaudacao = null, relogio = 0;
// Nome do cadastro; sem ele, o login. Nunca o e-mail inteiro: só a parte antes do @.
async function buscarNome() {
  let meta;
  try { meta = (await sb.auth.getSession()).data.session?.user.user_metadata?.nome; } catch (e) { console.error(e); }
  const nome = [acesso?.nome, meta, usuario].map(n => String(n || '').split('@')[0].trim()).find(Boolean) || '';
  return nome.replace(/^./, c => c.toUpperCase());
}
function mostrarHora() {
  const d = new Date(), h = d.getHours();
  const texto = (h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite') + (nomeSaudacao ? `, ${nomeSaudacao}` : '');
  const hora = `${String(h).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const [t, r] = saudacao.children;
  if (t.textContent !== texto) t.textContent = texto;
  if (r.textContent !== hora) r.textContent = r.dateTime = hora;
  saudacao.hidden = false;
  clearTimeout(relogio);
  relogio = setTimeout(mostrarHora, 60000 - Date.now() % 60000 + 20); // na virada do minuto
}
async function saudar() {
  if (nomeSaudacao !== null) return;
  nomeSaudacao = '';
  nomeSaudacao = await buscarNome();
  mostrarHora();
}
// Ao voltar para a aba ou acordar o aparelho, acerta a hora na mesma hora.
document.addEventListener('visibilitychange', () => { if (!document.hidden && !saudacao.hidden) mostrarHora(); });

// Escala "redonda" para o eixo: 4 a 5 linhas.
function escala(max) {
  const bruto = max / 4, pot = 10 ** Math.floor(Math.log10(bruto || 1));
  const passo = [1, 2, 2.5, 5, 10].map(m => m * pot).find(p => p >= bruto);
  return {passo, topo: Math.ceil(max / passo) * passo || passo};
}

function graficoMeses(meses) {
  const max = Math.max(0, ...meses.map(m => m.pago + m.aberto));
  if (!max) return '<div class="vazio" style="padding:24px">Nenhuma conta com vencimento neste período.</div>';
  const {passo, topo} = escala(max), linhas = [];
  for (let v = 0; v <= topo + passo / 2; v += passo) linhas.push(v);
  const pct = v => (v / topo * 100).toFixed(3) + '%';
  return `<div class="colunas">
    <div class="eixo-y">${linhas.map(v => `<span style="bottom:${pct(v)}">${compacto(v)}</span>`).join('')}</div>
    <div class="plot">${linhas.slice(1).map(v => `<div class="gl" style="bottom:${pct(v)}"></div>`).join('')}
      ${meses.map((m, i) => {
        const topoS1 = !m.aberto;
        return `<button class="col" style="--i:${i}" data-mes="${m.mes}" aria-label="${mesBr(m.mes)}: pago ${brl(m.pago)}, a pagar ${brl(m.aberto)}"
          data-dica="${esc(`${mesBr(m.mes)}\nPago: ${brl(m.pago)}\nA pagar: ${brl(m.aberto)}\nTotal: ${brl(m.pago + m.aberto)} (${m.qtd} conta${m.qtd === 1 ? '' : 's'})`)}">
          ${m.aberto ? `<span class="seg s2 topo" style="height:${pct(m.aberto)}"></span>` : ''}
          ${m.pago ? `<span class="seg s1 ${topoS1 ? 'topo' : ''}" style="height:${pct(m.pago)}"></span>` : ''}</button>`;
      }).join('')}</div>
    <div class="eixo-x">${meses.map(m => `<span>${MESES[+m.mes.slice(5, 7) - 1]}<span class="ano">/${m.mes.slice(2, 4)}</span></span>`).join('')}</div>
  </div>`;
}
function tabelaMeses(meses) {
  return `<div class="tabela"><table class="mini"><thead><tr><th>Mês</th><th class="num">Pago</th><th class="num">A pagar</th><th class="num">Total</th></tr></thead>
    <tbody>${meses.map(m => `<tr><td>${mesBr(m.mes)}</td><td class="num">${brl(m.pago)}</td><td class="num">${brl(m.aberto)}</td><td class="num">${brl(m.pago + m.aberto)}</td></tr>`).join('')}</tbody></table></div>`;
}

// itens: [{nome, valor, qtd, filtro}] já ordenados; vira top N + "Outros".
const CORES_FAIXA = ['var(--s1)', 'var(--folha)', 'var(--laranja)', '#3b82f6', '#a855f7', 'var(--neutra)'];
function barras(itens, n = 6, vazio = 'Nada no período.', comFaixa = false) {
  if (!itens.length) return `<div class="vazio" style="padding:24px">${vazio}</div>`;
  let lista = itens;
  if (itens.length > n) {
    const resto = itens.slice(n - 1);
    lista = [...itens.slice(0, n - 1), {nome: `Outros (${resto.length})`, valor: resto.reduce((a, i) => a + i.valor, 0), qtd: resto.reduce((a, i) => a + i.qtd, 0), outros: true}];
  }
  const max = Math.max(...lista.map(i => i.valor)) || 1;
  const total = lista.reduce((a, i) => a + i.valor, 0) || 1, cor = k => comFaixa ? `background:${CORES_FAIXA[k]};` : '';
  const faixa = comFaixa ? `<div class="faixa" aria-hidden="true">${lista.map((i, k) => `<span style="${cor(k)}flex-grow:${(i.valor / total * 100).toFixed(3)}" data-dica="${esc(`${i.nome}\n${brl(i.valor)} · ${Math.round(i.valor / total * 100)}% do período`)}"></span>`).join('')}</div>` : '';
  return `${faixa}<div class="hbarras">${lista.map((i, k) => `<button class="hb ${i.outros ? 'outros' : ''}" ${i.filtro ? `data-filtro='${esc(JSON.stringify(i.filtro))}'` : ''}
      data-dica="${esc(`${i.nome}\n${brl(i.valor)} · ${i.qtd} conta${i.qtd === 1 ? '' : 's'}`)}">
      <span class="nome" title="${esc(i.nome)}">${esc(i.nome)}</span>
      <span class="trilho"><span class="barra" style="${cor(k)}width:${(i.valor / max * 100).toFixed(2)}%"></span></span>
      <span class="val">${compacto(i.valor)}</span></button>`).join('')}</div>`;
}

function agrupar(lista, chave) {
  const m = new Map();
  for (const c of lista) for (const k of [].concat(chave(c))) {
    const g = m.get(k) || {nome: k, valor: 0, qtd: 0};
    g.valor += c.valor; g.qtd++;
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => b.valor - a.valor);
}

// Na entrada da tela os valores contam até o total. O texto final é o mesmo que já estava escrito, com os centavos.
function contarValores() {
  const DURA = 800, itens = $$('#d-cards .value').map(el => ({el, fim: el.textContent, n: lerValor(el.textContent)})).filter(i => i.n > 0);
  if (!itens.length) return;
  const acabar = () => { for (const i of itens) i.el.textContent = i.fim; itens.length = 0; };
  const ini = performance.now();
  requestAnimationFrame(function passo(t) {
    const p = (t - ini) / DURA;
    if (p >= 1) return acabar();
    const parte = 1 - (1 - Math.max(0, p)) ** 4;
    for (const i of itens) i.el.textContent = brl(Math.floor(i.n * parte * 100) / 100);
    if (itens.length) requestAnimationFrame(passo);
  });
  setTimeout(acabar, DURA + 80); // garante o valor certo mesmo com a aba em segundo plano
  addEventListener('click', acabar, {once: true, capture: true});
}

function desenharDash() {
  saudar().catch(console.error);
  let de = $('#d-de').value || mesMais(hojeMes, -5), ate = $('#d-ate').value || mesMais(hojeMes, 2);
  if (de > ate) [de, ate] = [ate, de];
  const ini = de + '-01', fim = fimDoMes(ate);
  const at = ativas(), abertas = at.filter(c => !c.pago_em);
  const periodo = at.filter(c => c.vencimento && c.vencimento >= ini && c.vencimento <= fim);
  const soma = l => l.reduce((a, c) => a + c.valor, 0);
  const pagasPeriodo = at.filter(c => c.pago_em && c.pago_em >= ini && c.pago_em <= fim);
  const n = (l, s = 'conta') => `${l.length} ${s}${l.length === 1 ? '' : 's'}`;
  const tile = (ir, nome, selo, lista, sub, acao) => `<button class="card kpi${ir === 'vencida' && lista.length ? ' urgente' : ''}" data-ir="${ir}">
    <span class="kpi-topo"><span class="sub">${nome}</span><span class="selo">${selo}</span></span>
    <span class="value">${brl(soma(lista))}</span><span class="kpi-pe"><span>${sub}</span><span class="ir">${acao} →</span></span></button>`;
  const vencidas = abertas.filter(c => situacao(c) === 'vencida');
  const em30dias = abertas.filter(noPrazo30), proxima = em30dias.map(c => c.vencimento).sort()[0];
  $('#d-cards').innerHTML =
    tile('aberto', 'Em aberto (tudo)', n(abertas), abertas, abertas.length ? `Ticket médio ${compacto(soma(abertas) / abertas.length)}` : 'Nada a pagar', 'Ver todas')
    + tile('vencida', 'Vencidas', vencidas.length ? 'Ação imediata' : 'Em dia', vencidas, n(vencidas), vencidas.length ? 'Resolver' : 'Ver')
    + tile('30', 'Vencem em 30 dias', n(em30dias), em30dias, proxima ? `Próxima: ${dataBr(proxima)}` : 'Nada no prazo', 'Filtrar')
    + tile('paga', 'Pago no período', n(pagasPeriodo, 'paga'), pagasPeriodo, de === ate ? mesBr(de) : `${mesBr(de)} a ${mesBr(ate)}`, 'Histórico');
  for (const b of $$('#d-periodos button')) { const p = PERIODOS[b.dataset.periodo]; b.setAttribute('aria-pressed', de === mesMais(hojeMes, p[0]) && ate === mesMais(hojeMes, p[1])); }

  const meses = [];
  for (let m = de; m <= ate; m = mesMais(m, 1)) {
    const l = periodo.filter(c => c.vencimento.startsWith(m));
    meses.push({mes: m, pago: soma(l.filter(c => c.pago_em)), aberto: soma(l.filter(c => !c.pago_em)), qtd: l.length});
  }
  const semVenc = abertas.filter(c => !c.vencimento);
  const forn = agrupar(abertas, c => c.fornecedor).map(g => ({...g, filtro: {busca: g.nome, situacao: 'aberto'}}));
  const formas = agrupar(periodo, c => c.forma_pagamento || 'Não informada')
    .map(g => ({...g, filtro: {busca: g.nome === 'Não informada' ? '' : g.nome, situacao: '', de: ini, ate: fim}}));
  const tags = agrupar(periodo, c => c.tags.length ? c.tags : ['Sem tag'])
    .map(g => ({...g, filtro: {tag: g.nome === 'Sem tag' ? '-' : g.nome, situacao: '', de: ini, ate: fim}}));
  const proximas = abertas.filter(c => c.vencimento && c.vencimento <= somaDias(15)).sort((a, b) => a.vencimento.localeCompare(b.vencimento));

  const total = soma(periodo), pago = soma(periodo.filter(c => c.pago_em)), taxa = total ? Math.floor(pago / total * 100) : 0;
  const linha = c => {
    const [nome, cor] = SITUACAO[situacao(c)];
    return `<article class="linha-conta s-${situacao(c)}" data-abrir="${c.id}">
      <span class="pill" style="--c:${cor}">${nome}</span>
      <div class="info"><button type="button" class="nome-conta nome-2l">${esc(c.fornecedor)}</button>
        <div class="sub">Venc. ${dataBr(c.vencimento)} · ${esc(docConta(c))}${c.forma_pagamento ? ' · ' + esc(c.forma_pagamento) : ''}${
          temDanfe(c) ? ` <button type="button" class="btn sm ghost b-danfe" data-danfe="${esc(c.nota_chave)}">DANFE</button>` : ''}</div></div>
      <span class="valor num">${brl(c.valor)}</span>
      ${podeFazer('lancar') ? `<button type="button" class="btn sm b-pagar" data-pagar="${c.id}" title="Marca como paga com a data de hoje">Pagar</button>` : ''}</article>`;
  };
  $('#d-corpo').innerHTML = `
    <section class="quadro largo"><div class="cab"><div><h2>Vencimentos por mês</h2><div class="sub">Fluxo mensal por data de vencimento${semVenc.length ? ` · ${semVenc.length} sem vencimento (${brl(soma(semVenc))})` : ''}</div></div>
      <div class="cab-dir"><div class="legenda"><span><i style="--c:var(--s1)"></i>Pago</span><span><i style="--c:var(--s2)"></i>A pagar</span></div>
        <div class="segmentos" role="group" aria-label="Mostrar como"><button type="button" data-ver="grafico" aria-pressed="${!verTabela}">Gráfico</button><button type="button" data-ver="tabela" aria-pressed="${verTabela}">Tabela</button></div></div></div>
      <div class="resumo-periodo"><div><span class="rotulo">Total do período</span><b>${brl(total)}</b></div><div class="r-pago"><span class="rotulo">Pago</span><b>${brl(pago)}</b></div><div><span class="rotulo">A pagar</span><b>${brl(total - pago)}</b></div>
        <div class="taxa"><span><span>Taxa de quitação do período</span><span>${total ? taxa + '%' : '—'}</span></span><div class="trilho" role="progressbar" aria-label="Taxa de quitação do período" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${taxa}"><span class="barra" style="width:${taxa}%"></span></div></div></div>
      ${verTabela ? tabelaMeses(meses) : graficoMeses(meses)}</section>
    <section class="quadro largo"><div class="cab"><div><h2>Vencidas e próximos 15 dias</h2><div class="sub">Contas prioritárias em aberto por ordem de vencimento</div></div>${
      proximas.length ? `<button type="button" class="btn sm ghost cab-dir" id="d-ver-15">Ver todas (${proximas.length})</button>` : ''}</div>${proximas.length
      ? `<div class="linhas">${proximas.slice(0, 10).map(linha).join('')}</div>`
      : '<div class="vazio" style="padding:24px">Nada vencido nem vencendo nos próximos 15 dias.</div>'}</section>
    <section class="quadro"><div><h2>Maiores fornecedores</h2><div class="sub">Em aberto (todos os vencimentos)</div></div>${barras(forn, 6, 'Nenhuma conta em aberto.')}</section>
    <section class="quadro"><div><h2>Formas de pagamento</h2><div class="sub">Distribuição no período</div></div>${barras(formas, 6, undefined, true)}</section>
    <section class="quadro"><div><h2>Por tag</h2><div class="sub">No período; conta com duas tags entra nas duas</div></div>${barras(tags)}</section>`;
}

// Leva para a página Contas com os filtros do clique.
function irParaLista(f) {
  const p = new URLSearchParams({situacao: f.situacao ?? 'aberto'});
  for (const k of ['busca', 'tag', 'de', 'ate']) if (f[k]) p.set(k, f[k]);
  location.href = 'contas.html?' + p;
}
$('#view-dash').addEventListener('click', async e => {
  const ir = e.target.closest('[data-ir]'), mes = e.target.closest('[data-mes]'), f = e.target.closest('[data-filtro]'), ab = e.target.closest('[data-abrir]');
  const pg = e.target.closest('[data-pagar]'), ver = e.target.closest('[data-ver]');
  if (pg) {
    if (!confirmouPagar(pg)) return;
    pg.disabled = true;
    try { await pagarHoje(pg.dataset.pagar); } catch (x) { falha(x); pg.disabled = false; }
  } else if (ver) {
    verTabela = ver.dataset.ver === 'tabela';
    desenharDash();
    $(`[data-ver="${ver.dataset.ver}"]`).focus();
  } else if (e.target.closest('#d-ver-15')) irParaLista({situacao: 'aberto', ate: somaDias(15)});
  else if (ir) irParaLista({situacao: ir.dataset.ir});
  else if (mes) irParaLista({situacao: '', de: mes.dataset.mes + '-01', ate: fimDoMes(mes.dataset.mes)});
  else if (f) irParaLista(JSON.parse(f.dataset.filtro));
  else if (ab) abrir(contas.find(c => c.id === ab.dataset.abrir));
});
// Dica (tooltip) dos gráficos
const dica = $('#dica');
function mostrarDica(el, x, y) {
  dica.textContent = el.dataset.dica;
  dica.hidden = false;
  const r = dica.getBoundingClientRect();
  dica.style.left = Math.min(x + 14, innerWidth - r.width - 8) + 'px';
  dica.style.top = (y + 16 + r.height > innerHeight ? y - r.height - 10 : y + 16) + 'px';
}
// Só com mouse: no toque a dica ficaria presa na tela depois do toque.
$('#view-dash').addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const el = e.target.closest('[data-dica]'); el ? mostrarDica(el, e.clientX, e.clientY) : (dica.hidden = true); });
$('#view-dash').addEventListener('pointerleave', () => dica.hidden = true);
$('#view-dash').addEventListener('focusin', e => { const el = e.target.closest('[data-dica]'); if (el) { const r = el.getBoundingClientRect(); mostrarDica(el, r.left, r.bottom); } });
$('#view-dash').addEventListener('focusout', () => dica.hidden = true);

