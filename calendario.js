// calendario.js: calendário de vencimentos.
// ---------------------------------------------------------------- calendário
const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
let calMes = hoje().slice(0, 7), calDia = hoje();
// Dia vindo dos lembretes (calendario.html?dia=AAAA-MM-DD).
if (/^\d{4}-\d{2}-\d{2}$/.test(params.get('dia') || '')) { calDia = params.get('dia'); calMes = calDia.slice(0, 7); }
let calFiltro = ''; // '' = todas, 'aberto' ou 'paga'
// Cartões do mês, filtros e legenda. A navegação do mês é a que já está na página.
(() => {
  const nav = $('.cal-nav'), quadro = $('#cal').parentElement;
  nav.querySelectorAll('.sub').forEach(x => x.remove());
  nav.insertAdjacentHTML('beforeend', `<div class="chips" id="cal-filtro" role="group" aria-label="Mostrar">${[['', 'Todas'], ['aberto', 'Em aberto'], ['paga', 'Pagas']]
    .map(([k, t]) => `<button type="button" class="chip" data-f="${k}" aria-pressed="${!k}">${t}</button>`).join('')}</div>`);
  nav.closest('.painel').insertAdjacentHTML('beforebegin', '<section class="cards" id="cal-cards"></section>');
  quadro.insertAdjacentHTML('beforeend', `<div class="cal-pe"><div class="legenda"><span><i style="--c:var(--danger)"></i>Vencida</span><span><i style="--c:var(--laranja)"></i>A vencer</span><span><i style="--c:var(--ok)"></i>Tudo pago</span><span><i style="--c:var(--primary)"></i>Hoje</span></div>
    <div class="sub" id="cal-resumo"></div></div>`);
})();
function desenharCal() {
  const ini = calMes + '-01', fim = fimDoMes(calMes);
  const soma = x => x.reduce((a, c) => a + c.valor, 0);
  const doMes = ativas().filter(c => c.vencimento >= ini && c.vencimento <= fim);
  const abertas = doMes.filter(c => !c.pago_em), vencidas = abertas.filter(c => situacao(c) === 'vencida'), pagas = doMes.filter(c => c.pago_em);
  const passa = c => !calFiltro || (calFiltro === 'paga') === !!c.pago_em;
  const porDia = new Map();
  for (const c of ativas()) if (c.vencimento && passa(c)) porDia.set(c.vencimento, [...(porDia.get(c.vencimento) || []), c]);
  $('#cal-titulo').textContent = `${NOMES_MES[+calMes.slice(5) - 1]} de ${calMes.slice(0, 4)}`;

  // Dia do mês com o maior valor em aberto.
  const totais = new Map();
  for (const c of abertas) totais.set(c.vencimento, (totais.get(c.vencimento) || 0) + c.valor);
  const [diaMaior, maior] = [...totais].sort((a, b) => b[1] - a[1])[0] || [];
  const diaVencido = vencidas.map(c => c.vencimento).sort()[0];
  const cartao = (tom, nome, valor, sub, dia) => { const t = dia ? 'button' : 'div';
    return `<${t} class="card total t-${tom}" ${dia ? `type="button" data-ir-dia="${dia}"` : ''}><span class="rotulo">${nome}</span><span class="value">${valor}</span><span class="sub">${sub}</span></${t}>`; };
  $('#cal-cards').innerHTML = cartao('verde', 'A pagar no mês', brl(soma(abertas)), `${abertas.length} conta(s) em aberto`)
    + cartao('vermelho', 'Vencidas no mês', brl(soma(vencidas)), vencidas.length ? `${vencidas.length} atrasada(s) · clique para abrir` : 'Nenhuma atrasada', diaVencido)
    + cartao('ok', 'Pago no mês', brl(soma(pagas)), `${pagas.length} conta(s) quitada(s)`)
    + cartao('', 'Maior concentração', brl(maior), diaMaior ? `Dia ${dataBr(diaMaior)} · clique para abrir` : 'Nada em aberto no mês', diaMaior);
  $('#cal-resumo').textContent = doMes.length ? `${doMes.length} conta(s) no mês · clique em um dia para detalhar` : 'Nenhuma conta vence neste mês.';
  for (const b of $$('#cal-filtro button')) b.setAttribute('aria-pressed', b.dataset.f === calFiltro);

  let d = maisDias(ini, -diaSemana(ini));
  const ultimo = maisDias(fim, 6 - diaSemana(fim));
  let html = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map(x => `<div class="dow">${x}</div>`).join('');
  for (; d <= ultimo; d = maisDias(d, 1)) {
    const l = porDia.get(d) || [], ab = l.filter(c => !c.pago_em), atrasada = ab.length && d < hoje();
    const cls = ['dia', d.slice(0, 7) !== calMes && 'outro', d === hoje() && 'hoje', ab.length ? (atrasada ? 'vencida' : 'vence') : l.length && 'paga', d === calDia && 'escolhido'].filter(Boolean).join(' ');
    const rot = `${dataBr(d)}: ${ab.length ? `${ab.length} conta(s) ${atrasada ? 'vencida(s)' : 'a pagar'}, ${brl(soma(ab))}` : l.length ? 'tudo pago' : 'nada vence'}`;
    const maiorConta = [...(ab.length ? ab : l)].sort((a, b) => b.valor - a.valor)[0];
    html += `<button class="${cls}" data-dia="${d}" aria-label="${rot}" ${d === calDia ? 'aria-current="date"' : ''}><span class="n">${+d.slice(8)}</span>${!l.length ? '' : `<span class="quem">${esc(maiorConta.fornecedor)}</span>${
      ab.length ? `<span class="q">${ab.length} ${atrasada ? 'venc.' : ab.length === 1 ? 'aberta' : 'abertas'}</span><span class="v"><span class="rs">R$ </span>${compacto(soma(ab)).slice(3)}</span>`
      : `<span class="ok">✓<span class="longo"> ${l.length} paga${l.length === 1 ? '' : 's'}</span></span>`}`}</button>`;
  }
  $('#cal').innerHTML = html;

  const l = (porDia.get(calDia) || []).sort((a, b) => !!a.pago_em - !!b.pago_em || b.valor - a.valor), ab = l.filter(c => !c.pago_em);
  const lemb = !l.length ? '' : `<div class="faixa-lembrete">Lembrete ${diaLembrete(calDia) <= hoje() ? 'foi' : 'será'} em ${DIAS[diaSemana(diaLembrete(calDia))]}, ${dataBr(diaLembrete(calDia))}</div>`;
  const conta = c => { const [nome, cor] = SITUACAO[situacao(c)];
    return `<article class="conta-dia item-dia" data-abrir="${c.id}"><div class="cd-topo"><button type="button" class="nome-conta nome-2l">${esc(c.fornecedor)}</button><span class="valor num">${brl(c.valor)}</span></div>
      ${c.descricao ? `<div class="cd-desc">${esc(c.descricao)}</div>` : ''}
      <div class="cd-pe"><div class="cd-info"><span class="pill" style="--c:${cor}">${nome}</span><span class="sub">${[c.forma_pagamento, docConta(c), c.pago_em && `paga em ${dataBr(c.pago_em)}`].filter(Boolean).map(esc).join(' · ')}</span>${
        temDanfe(c) ? `<button type="button" class="btn sm ghost b-danfe" data-danfe="${esc(c.nota_chave)}">DANFE</button>` : ''}</div>
      ${c.pago_em || !podeFazer('lancar') ? '' : `<button type="button" class="btn sm" data-pagar="${c.id}" title="Marca como paga com a data de hoje">Pagar hoje</button>`}</div></article>`; };
  const outros = calFiltro === 'paga' ? [] : abertas.filter(c => c.vencimento !== calDia).sort((a, b) => a.vencimento.localeCompare(b.vencimento) || b.valor - a.valor), LIMITE = 8;
  $('#cal-dia').innerHTML = `<div class="cd-cab"><div><h2>${nomeDia(calDia)}</h2>
      <div class="sub">${l.length ? `${ab.length ? `A pagar: <b style="color:var(--danger)">${brl(soma(ab))}</b>` : 'Tudo pago'} · ${l.length} conta(s)` : calFiltro ? 'Nenhuma conta neste dia com este filtro.' : 'Nenhuma conta vence neste dia.'}</div></div>
      ${podeFazer('lancar') ? '<button type="button" class="btn primary sm" id="cal-nova" title="Nova conta para este dia">+ Conta</button>' : ''}</div>${lemb}
    ${l.length ? `<div class="cd-lista">${l.map(conta).join('')}</div>` : ''}
    ${outros.length ? `<div class="cd-outros"><h3 class="rotulo">Outros vencimentos em aberto no mês</h3>${outros.slice(0, LIMITE).map(c => `<button type="button" class="outra" data-abrir="${c.id}"><span><b>${esc(c.fornecedor)}</b><span class="sub">${dataBr(c.vencimento)}${situacao(c) === 'vencida' ? ' · Vencida' : ''}</span></span><b class="num">${brl(c.valor)}</b></button>`).join('')}${
      outros.length > LIMITE ? (podeTela('contas') ? `<a class="btn sm ghost" href="contas.html?situacao=aberto&de=${ini}&ate=${fim}">Ver todas do mês (${abertas.length})</a>` : `<div class="sub">E mais ${outros.length - LIMITE} conta(s).</div>`) : ''}</div>` : ''}`;
}
$('#cal-filtro').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { calFiltro = b.dataset.f; desenharCal(); } };
$('#cal-cards').onclick = e => {
  const b = e.target.closest('[data-ir-dia]');
  if (!b) return;
  if (calFiltro === 'paga') calFiltro = '';
  calDia = b.dataset.irDia;
  desenharCal();
  animar($('#cal-dia'), 'mov-lista');
  if (matchMedia('(max-width:1100px)').matches) $('#cal-dia').scrollIntoView({behavior: 'smooth', block: 'start'});
};
// Animação do styles.css, só na troca de mês ou de dia (recarregar os dados não repete).
const animar = (el, classe) => { if (typeof mover === 'function') mover(el, classe); };
const deslizarMes = antes => { if (calMes !== antes) animar($('#cal'), calMes > antes ? 'mov-prox' : 'mov-ant'); };
$('#cal').onclick = e => {
  const b = e.target.closest('[data-dia]');
  if (!b) return;
  const mudouDia = calDia !== b.dataset.dia, antes = calMes;
  calDia = b.dataset.dia;
  if (calDia.slice(0, 7) !== calMes) calMes = calDia.slice(0, 7);
  desenharCal();
  deslizarMes(antes);
  if (mudouDia) animar($('#cal-dia'), 'mov-lista');
  // No celular as contas do dia ficam abaixo do calendário: rola até elas.
  if (matchMedia('(max-width:1100px)').matches) $('#cal-dia').scrollIntoView({behavior: 'smooth', block: 'start'});
};
$('#cal-ant').onclick = () => { const m = calMes; calMes = mesMais(calMes, -1); desenharCal(); deslizarMes(m); };
$('#cal-prox').onclick = () => { const m = calMes; calMes = mesMais(calMes, 1); desenharCal(); deslizarMes(m); };
$('#cal-hoje').onclick = () => {
  const m = calMes, d = calDia;
  calMes = hoje().slice(0, 7); calDia = hoje(); desenharCal(); deslizarMes(m);
  if (d !== calDia) animar($('#cal-dia'), 'mov-lista');
};
$('#cal-dia').onclick = async e => {
  const p = e.target.closest('[data-pagar]'), ab = e.target.closest('[data-abrir]');
  if (p && !confirmouPagar(p)) return;
  if (p) { p.disabled = true; try { await pagarHoje(p.dataset.pagar); } catch (x) { falha(x); p.disabled = false; } }
  else if (e.target.id === 'cal-nova') abrir(null, {vencimento: calDia});
  else if (ab) abrir(contas.find(c => c.id === ab.dataset.abrir));
};

