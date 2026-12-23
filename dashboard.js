// dashboard.js: cartões e gráficos.
// ---------------------------------------------------------------- dashboard
const hojeMes = hoje().slice(0, 7);
$('#d-de').value = mesMais(hojeMes, -5);
$('#d-ate').value = mesMais(hojeMes, 2);
$('#d-de').oninput = $('#d-ate').oninput = () => desenharDash();

// ---------------------------------------------------------------- saudação
// "Bom dia, Nome" e a hora, pelo relógio do aparelho. Fica à parte: se falhar, o Dashboard continua.
const saudacao = document.createElement('section');
saudacao.className = 'saudacao';
saudacao.hidden = true;
saudacao.innerHTML = '<h2></h2><time></time>';
$('#view-dash').prepend(saudacao);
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
  </div>
  <details class="tabela"><summary>Ver como tabela</summary><table class="mini"><thead><tr><th>Mês</th><th class="num">Pago</th><th class="num">A pagar</th><th class="num">Total</th></tr></thead>
    <tbody>${meses.map(m => `<tr><td>${mesBr(m.mes)}</td><td class="num">${brl(m.pago)}</td><td class="num">${brl(m.aberto)}</td><td class="num">${brl(m.pago + m.aberto)}</td></tr>`).join('')}</tbody></table></details>`;
}

// itens: [{nome, valor, qtd, filtro}] já ordenados; vira top N + "Outros".
function barras(itens, n = 8, vazio = 'Nada no período.') {
  if (!itens.length) return `<div class="vazio" style="padding:24px">${vazio}</div>`;
  let lista = itens;
  if (itens.length > n) {
    const resto = itens.slice(n - 1);
    lista = [...itens.slice(0, n - 1), {nome: `Outros (${resto.length})`, valor: resto.reduce((a, i) => a + i.valor, 0), qtd: resto.reduce((a, i) => a + i.qtd, 0), outros: true}];
  }
  const max = Math.max(...lista.map(i => i.valor)) || 1;
  return `<div class="hbarras">${lista.map(i => `<button class="hb ${i.outros ? 'outros' : ''}" ${i.filtro ? `data-filtro='${esc(JSON.stringify(i.filtro))}'` : ''}
      data-dica="${esc(`${i.nome}\n${brl(i.valor)} · ${i.qtd} conta${i.qtd === 1 ? '' : 's'}`)}">
      <span class="nome" title="${esc(i.nome)}">${esc(i.nome)}</span>
      <span class="trilho"><span class="barra" style="width:${(i.valor / max * 100).toFixed(2)}%"></span></span>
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
  const tile = (nome, valor, sub, acao) => `<button class="card" ${acao}><div class="sub">${nome}</div><div class="value">${valor}</div><div class="sub">${sub}</div></button>`;
  const vencidas = abertas.filter(c => situacao(c) === 'vencida');
  $('#d-cards').innerHTML =
    tile('Em aberto (tudo)', brl(soma(abertas)), `${abertas.length} contas`, 'data-ir="aberto"')
    + tile('Vencidas', brl(soma(vencidas)), `${vencidas.length} contas`, 'data-ir="vencida"')
    + tile('Vencem em 30 dias', brl(soma(abertas.filter(noPrazo30))), `${abertas.filter(noPrazo30).length} contas`, 'data-ir="30"')
    + tile('Pago no período', brl(soma(pagasPeriodo)), `${pagasPeriodo.length} contas · ${mesBr(de)} a ${mesBr(ate)}`, 'data-ir="paga"');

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

  $('#d-corpo').innerHTML = `
    <section class="quadro largo"><div class="cab"><div><h2>Vencimentos por mês</h2><div class="sub">Valor das contas pelo mês de vencimento${semVenc.length ? ` · ${semVenc.length} conta(s) em aberto sem vencimento (${brl(soma(semVenc))}) não aparecem` : ''}</div></div>
      <div class="legenda"><span><i style="--c:var(--s1)"></i>Pago</span><span><i style="--c:var(--s2)"></i>A pagar</span></div></div>
      ${graficoMeses(meses)}</section>
    <section class="quadro"><div><h2>Maiores fornecedores em aberto</h2><div class="sub">Tudo que falta pagar, qualquer vencimento</div></div>${barras(forn, 8, 'Nenhuma conta em aberto.')}</section>
    <section class="quadro"><div><h2>Vencidas e próximos 15 dias</h2><div class="sub">Em aberto, por data de vencimento</div></div>${proximas.length
      ? `<table class="mini"><tbody>${proximas.slice(0, 10).map(c => `<tr data-abrir="${c.id}" style="cursor:pointer"><td style="white-space:nowrap">${
          situacao(c) === 'vencida' ? `<span class="pill" style="--c:#dc2626">${dataBr(c.vencimento)}</span>` : dataBr(c.vencimento)}</td>
          <td><div class="strong">${esc(c.fornecedor)}</div></td><td class="num">${brl(c.valor)}</td></tr>`).join('')}</tbody></table>${
          proximas.length > 10 ? `<button class="btn sm ghost" data-ir="aberto">Ver todas as ${proximas.length}</button>` : ''}`
      : '<div class="vazio" style="padding:24px">Nada vencido nem vencendo nos próximos 15 dias.</div>'}</section>
    <section class="quadro"><div><h2>Formas de pagamento</h2><div class="sub">Contas com vencimento no período</div></div>${barras(formas)}</section>
    <section class="quadro"><div><h2>Por tag</h2><div class="sub">Contas com vencimento no período; uma conta com duas tags conta nas duas</div></div>${barras(tags)}</section>`;
}

// Leva para a lista com os filtros do clique.
// Leva para a página Contas com os filtros do clique.
function irParaLista(f) {
  const p = new URLSearchParams({situacao: f.situacao ?? 'aberto'});
  for (const k of ['busca', 'tag', 'de', 'ate']) if (f[k]) p.set(k, f[k]);
  location.href = 'contas.html?' + p;
}
$('#view-dash').addEventListener('click', e => {
  const ir = e.target.closest('[data-ir]'), mes = e.target.closest('[data-mes]'), f = e.target.closest('[data-filtro]'), ab = e.target.closest('[data-abrir]');
  if (ir) irParaLista({situacao: ir.dataset.ir});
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

