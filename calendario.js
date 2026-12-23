// calendario.js: calendário de vencimentos.
// ---------------------------------------------------------------- calendário
const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
let calMes = hoje().slice(0, 7), calDia = hoje();
// Dia vindo dos lembretes (calendario.html?dia=AAAA-MM-DD).
if (/^\d{4}-\d{2}-\d{2}$/.test(params.get('dia') || '')) { calDia = params.get('dia'); calMes = calDia.slice(0, 7); }
function desenharCal() {
  const ini = calMes + '-01', fim = fimDoMes(calMes);
  const porDia = new Map();
  for (const c of ativas()) if (c.vencimento) porDia.set(c.vencimento, [...(porDia.get(c.vencimento) || []), c]);
  const soma = x => x.reduce((a, c) => a + c.valor, 0);
  $('#cal-titulo').textContent = `${NOMES_MES[+calMes.slice(5) - 1]} de ${calMes.slice(0, 4)}`;
  const doMes = ativas().filter(c => c.vencimento >= ini && c.vencimento <= fim && !c.pago_em);
  $('#cal-resumo').textContent = doMes.length ? `A pagar no mês: ${brl(soma(doMes))} (${doMes.length} conta${doMes.length === 1 ? '' : 's'})` : 'Nada a pagar neste mês.';
  let d = maisDias(ini, -diaSemana(ini));
  const ultimo = maisDias(fim, 6 - diaSemana(fim));
  let html = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map(x => `<div class="dow">${x}</div>`).join('');
  for (; d <= ultimo; d = maisDias(d, 1)) {
    const l = porDia.get(d) || [], ab = l.filter(c => !c.pago_em);
    const cls = ['dia', d.slice(0, 7) !== calMes && 'outro', d === hoje() && 'hoje', ab.length && 'vence', d === calDia && 'escolhido'].filter(Boolean).join(' ');
    const rot = `${dataBr(d)}: ${ab.length ? `${ab.length} conta(s) a pagar, ${brl(soma(ab))}` : l.length ? 'tudo pago' : 'nada vence'}`;
    html += `<button class="${cls}" data-dia="${d}" aria-label="${rot}"><span class="n">${+d.slice(8)}</span>${
      ab.length ? `<span class="q"><span class="longo">${ab.length} a pagar</span><span class="curto">● ${ab.length}</span></span><span class="v">${compacto(soma(ab))}</span>`
      : l.length ? `<span class="ok"><span class="longo">✓ ${l.length} paga${l.length === 1 ? '' : 's'}</span><span class="curto">✓</span></span>` : ''}</button>`;
  }
  $('#cal').innerHTML = html;
  const l = (porDia.get(calDia) || []).sort((a, b) => !!a.pago_em - !!b.pago_em || b.valor - a.valor), ab = l.filter(c => !c.pago_em);
  const lemb = !l.length ? '' : `<div class="sub">Lembrete ${diaLembrete(calDia) <= hoje() ? 'foi' : 'será'} em ${DIAS[diaSemana(diaLembrete(calDia))]}, ${dataBr(diaLembrete(calDia))}</div>`;
  $('#cal-dia').innerHTML = `<div><h2>${nomeDia(calDia)}</h2>
      <div class="sub">${l.length ? `${ab.length ? `A pagar: <b style="color:var(--danger)">${brl(soma(ab))}</b>` : 'Tudo pago'} · ${l.length} conta(s) vencendo` : 'Nenhuma conta vence neste dia.'}</div>${lemb}</div>
    <div>${l.map(c => itemConta(c)).join('')}</div>
    ${podeFazer('lancar') ? '<button class="btn sm" id="cal-nova">Nova conta para este dia</button>' : ''}`;
}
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
  if (matchMedia('(max-width:960px)').matches) $('#cal-dia').scrollIntoView({behavior: 'smooth', block: 'start'});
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

