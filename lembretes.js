// lembretes.js: contas a lembrar hoje, numa janela por cima da tela aberta (carregado em todas as páginas).
const VISTOS = 'lembretes-vistos'; // marca só desta sessão do navegador: a janela já apareceu sozinha
const dlgLembretes = document.createElement('dialog');
dlgLembretes.id = 'dialogo-lembretes';
dlgLembretes.setAttribute('aria-labelledby', 'l-titulo');
document.body.append(dlgLembretes);

function abrirLembretes() {
  if (!podeTela('lembretes')) return;
  sessionStorage.setItem(VISTOS, '1');
  montarLembretes(); // antes de abrir, para o foco cair no botão Fechar
  if (!dlgLembretes.open) dlgLembretes.showModal();
  dlgLembretes.scrollTop = 0;
}
// Chamada também a cada recarga dos dados: se a janela estiver aberta, mostra a lista nova (ex.: depois de pagar uma conta).
function desenharLembretes() { if (dlgLembretes.open) montarLembretes(); }
function montarLembretes() {
  const l = lembretes(), vencidas = ativas().filter(c => situacao(c) === 'vencida');
  const porDia = new Map();
  for (const c of l) porDia.set(c.vencimento, [...(porDia.get(c.vencimento) || []), c]);
  const soma = x => x.reduce((a, c) => a + c.valor, 0);
  const plural = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`;
  dlgLembretes.innerHTML = `<div class="lembretes">
    <div class="l-topo"><div><h2 id="l-titulo">Lembretes de hoje</h2>
      <div class="l-total">${l.length ? `<b>${brl(soma(l))}</b><span class="sub">${plural(l.length, 'conta')} a pagar</span>` : '<span class="sub">Nada para lembrar hoje.</span>'}</div></div>
      <button type="button" class="btn sm ghost" id="l-fechar" aria-label="Fechar lembretes">✕</button></div>
    ${vencidas.length ? `<div class="erro l-vencidas"><span><b>${plural(vencidas.length, 'conta')} vencida${vencidas.length === 1 ? '' : 's'} sem pagar</b><br>${brl(soma(vencidas))}</span>
      ${podeTela('contas') ? '<button type="button" class="btn sm" id="l-vencidas">Ver vencidas</button>' : ''}</div>` : ''}
    ${[...porDia].map(([d, itens]) => `<section class="lembrete-grupo"><h3><span>Vence ${nomeDia(d).replace(/^./, x => x.toLowerCase())}</span><span class="num">${brl(soma(itens))}</span></h3>
      ${itens.map(c => itemConta(c, false)).join('')}</section>`).join('')}
    <div class="sub">O aviso aparece no dia anterior ao vencimento; o que vence no sábado ou domingo é avisado na quinta. Toque numa conta para abrir.</div>
    ${podeTela('cal') ? '<div class="rodape"><button type="button" class="btn" id="l-cal">Ver no calendário</button></div>' : ''}</div>`;
}
dlgLembretes.addEventListener('click', e => {
  const ir = url => { dlgLembretes.close(); location.href = url; };
  const ab = e.target.closest('[data-abrir]');
  if (e.target === dlgLembretes || e.target.closest('#l-fechar')) dlgLembretes.close(); // fora da janela ou no X (Esc já fecha sozinho)
  else if (e.target.closest('#l-vencidas')) ir('contas.html?situacao=vencida');
  else if (e.target.closest('#l-cal')) ir('calendario.html?dia=' + (lembretes()[0]?.vencimento || hoje()));
  else if (ab) abrir(contas.find(c => c.id === ab.dataset.abrir)); // a conta abre por cima; ao fechar, volta para os lembretes
});
// Item do menu: abre a janela na tela atual (Ctrl+clique continua abrindo outra aba).
$('#m-lembretes').setAttribute('aria-haspopup', 'dialog');
$('#m-lembretes').addEventListener('click', e => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  $('#menu-fechar').click();
  abrirLembretes();
});
// Na entrada: uma vez por sessão, depois da abertura, só se houver lembretes. Dentro do ControleNF não abre sozinha.
// Link antigo (lembretes.html) chega aqui como ?lembretes=1 e abre sempre.
function lembretesNaEntrada() {
  if (parent !== window) return;
  const pedido = params.has('lembretes');
  if (pedido) { // tira da barra de endereço, para não reabrir ao atualizar a página
    const p = new URLSearchParams(location.search);
    p.delete('lembretes');
    history.replaceState(null, '', location.pathname + (p.size ? '?' + p : ''));
  }
  if (!pedido && (!lembretes().length || sessionStorage.getItem(VISTOS))) return;
  // Espera a logo da abertura sair da tela.
  (function esperar() { if ($('#abertura')) setTimeout(esperar, 100); else abrirLembretes(); })();
}
