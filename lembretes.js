// lembretes.js: contas a lembrar hoje (página inteira; antes era uma janela).
function desenharLembretes() {
  const l = lembretes(), vencidas = ativas().filter(c => situacao(c) === 'vencida');
  const porDia = new Map();
  for (const c of l) porDia.set(c.vencimento, [...(porDia.get(c.vencimento) || []), c]);
  const soma = x => x.reduce((a, c) => a + c.valor, 0);
  const plural = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`;
  $('#pagina-lembretes').innerHTML = `<div class="lembretes">
    <div><h2>Lembretes de hoje</h2>
      <div class="l-total">${l.length ? `<b>${brl(soma(l))}</b><span class="sub">${plural(l.length, 'conta')} a pagar</span>` : '<span class="sub">Nada para lembrar hoje.</span>'}</div></div>
    ${vencidas.length ? `<div class="erro l-vencidas"><span><b>${plural(vencidas.length, 'conta')} vencida${vencidas.length === 1 ? '' : 's'} sem pagar</b><br>${brl(soma(vencidas))}</span>
      <button type="button" class="btn sm" id="l-vencidas">Ver vencidas</button></div>` : ''}
    ${[...porDia].map(([d, itens]) => `<section class="lembrete-grupo"><h3><span>Vence ${nomeDia(d).replace(/^./, x => x.toLowerCase())}</span><span class="num">${brl(soma(itens))}</span></h3>
      ${itens.map(c => itemConta(c, false)).join('')}</section>`).join('')}
    <div class="sub">O aviso aparece no dia anterior ao vencimento; o que vence no sábado ou domingo é avisado na quinta. Toque numa conta para abrir.</div>
    <div class="rodape"><button type="button" class="btn" id="l-cal">Ver no calendário</button></div></div>`;
  $('#pagina-lembretes').onclick = async e => {
    const ab = e.target.closest('[data-abrir]');
    if (e.target.id === 'l-vencidas') location.href = 'contas.html?situacao=vencida';
    else if (e.target.id === 'l-cal') location.href = 'calendario.html?dia=' + (l[0]?.vencimento || hoje());
    else if (ab) abrir(contas.find(c => c.id === ab.dataset.abrir));
  };
}
