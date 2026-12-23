// lembretes.js: contas a lembrar hoje, numa janela por cima da tela aberta (carregado em todas as páginas).
const VISTOS = 'lembretes-vistos'; // marca só desta sessão do navegador: a janela já apareceu sozinha
const dlgLembretes = document.createElement('dialog');
dlgLembretes.id = 'dialogo-lembretes';
dlgLembretes.className = 'lb';
dlgLembretes.setAttribute('aria-labelledby', 'l-titulo');
document.body.append(dlgLembretes);
const SINO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a2 2 0 0 0-2 2v.5A6.5 6.5 0 0 0 5.5 11v4L4 17v1h16v-1l-1.5-2v-4A6.5 6.5 0 0 0 14 4.5V4a2 2 0 0 0-2-2z"/><path d="M9.5 19.5a2.5 2.5 0 0 0 5 0z"/></svg>';
const FOLHA = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M58 6C30 6 8 18 8 40c0 6 2 11 5 15C18 38 30 26 46 20 32 29 21 42 17 58c4 2 8 2 11 2C50 60 60 34 58 6z"/></svg>';

// Entrada e saída são animadas no styles.css. Ao fechar, a página já aceita cliques enquanto a janela some.
let fimEntrada = 0;
function abrirLembretes() {
  if (!podeTela('lembretes')) return;
  sessionStorage.setItem(VISTOS, '1');
  // Navegador com o styles.css antigo guardado: busca o atual.
  if (!getComputedStyle(dlgLembretes).getPropertyValue('--lb-pronto') && !$('#lb-estilo'))
    document.head.append(Object.assign(document.createElement('link'), {id: 'lb-estilo', rel: 'stylesheet', href: 'styles.css?v=20261223g'}));
  if (!dlgLembretes.open) {
    montarLembretes(); // antes de abrir, para o foco cair no botão Fechar
    dlgLembretes.classList.add('lb-entra');
    clearTimeout(fimEntrada);
    fimEntrada = setTimeout(() => dlgLembretes.classList.remove('lb-entra'), 1600);
    dlgLembretes.showModal();
  }
  $('#l-corpo').scrollTop = 0;
}
// Chamada também a cada recarga dos dados: se a janela estiver aberta, mostra a lista nova (ex.: depois de pagar uma conta).
function desenharLembretes() {
  if (!dlgLembretes.open) return;
  const rolagem = $('#l-corpo').scrollTop, foco = dlgLembretes.contains(document.activeElement);
  dlgLembretes.classList.remove('lb-entra'); // atualizar a lista não repete a animação
  montarLembretes();
  $('#l-corpo').scrollTop = rolagem;
  if (foco) $('#l-fechar').focus();
}
function montarLembretes() {
  const l = lembretes(), vencidas = ativas().filter(c => situacao(c) === 'vencida').sort((a, b) => b.vencimento.localeCompare(a.vencimento) || b.valor - a.valor);
  const verContas = podeTela('contas');
  const soma = x => x.reduce((a, c) => a + c.valor, 0);
  const plural = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`;
  const amanha = maisDias(hoje(), 1);
  const prazo = c => {
    const dias = Math.round((new Date(c.vencimento + 'T12:00') - new Date(hoje() + 'T12:00')) / 864e5);
    return dias < 0 ? `Venceu há ${plural(-dias, 'dia')}` : dias === 0 ? 'Vence hoje' : dias === 1 ? 'Vence amanhã' : `Vence ${DIAS[diaSemana(c.vencimento)]}`;
  };
  let i = 0; // ordem de entrada dos blocos na animação
  const cartao = c => `<article class="lb-cartao" data-abrir="${c.id}" style="--i:${++i}">
      <div class="lb-quem"><button type="button" class="lb-nome nome-2l">${esc(c.fornecedor)}</button>
        <div class="sub">${esc(docConta(c))}</div></div>
      <div class="lb-valor">${brl(c.valor)}</div>
      <div class="lb-dados"><span class="lb-prazo">${prazo(c)} · ${dataBr(c.vencimento).slice(0, 5)}</span>
        <span class="lb-forma">${esc(c.forma_pagamento || 'Forma não informada')}</span>
        ${temDanfe(c) ? `<button type="button" class="btn sm" data-danfe="${esc(c.nota_chave)}">DANFE</button>` : ''}</div></article>`;
  const grupo = (tom, titulo, itens, mostrar = itens, extra = '') => `<section class="lb-grupo lb-${tom}">
      <h3 style="--i:${++i}"><span>${titulo}</span><span class="num">${brl(soma(itens))}</span></h3>
      ${mostrar.map(cartao).join('')}${extra}</section>`;

  const porDia = new Map();
  for (const c of l) porDia.set(c.vencimento, [...(porDia.get(c.vencimento) || []), c]);
  const topo = 3; // vencidas mais recentes; o resto fica em Contas
  const blocoVencidas = vencidas.length ? grupo('vencida', `${plural(vencidas.length, 'conta')} vencida${vencidas.length === 1 ? '' : 's'} sem pagar`, vencidas,
    verContas ? vencidas.slice(0, topo) : [],
    verContas ? `<button type="button" class="btn lb-ver" id="l-vencidas" style="--i:${++i}">${vencidas.length > topo ? `Ver todas as ${vencidas.length} vencidas` : 'Ver vencidas em Contas'}</button>` : '') : '';

  dlgLembretes.innerHTML = `<header class="lb-topo">
      <span class="lb-folha">${FOLHA}</span>
      <div class="lb-titulo"><span class="lb-sino">${SINO}</span>
        <div><h2 id="l-titulo">Lembretes de hoje</h2><div>${DIAS[diaSemana(hoje())].replace(/^./, x => x.toUpperCase())}, ${dataBr(hoje())}</div></div>
        <button type="button" id="l-fechar" aria-label="Fechar lembretes">✕</button></div>
      <div class="lb-total">${l.length ? `<b>${brl(soma(l))}</b><span>${plural(l.length, 'conta')} vencendo</span>` : '<span>Nada para lembrar hoje.</span>'}</div>
    </header>
    <div class="lb-corpo" id="l-corpo">
      ${blocoVencidas}
      ${[...porDia].map(([d, itens]) => grupo(d === hoje() ? 'hoje' : d === amanha ? 'amanha' : 'depois', 'Vence ' + nomeDia(d).replace(/^./, x => x.toLowerCase()), itens)).join('')}
      ${l.length || vencidas.length ? '' : `<div class="lb-vazio">${FOLHA}<b>Tudo em dia</b><span class="sub">Nenhuma conta vencida nem vencendo agora.</span></div>`}
      <div class="sub">O aviso aparece no dia anterior ao vencimento; o que vence no sábado ou domingo é avisado na quinta. Toque numa conta para abrir.</div>
    </div>
    <footer class="lb-pe"><button type="button" class="btn" id="l-ok">Fechar</button>
      ${podeTela('cal') ? '<button type="button" class="btn lb-verde" id="l-cal">Ver no calendário</button>' : ''}</footer>`;
}
dlgLembretes.addEventListener('click', e => {
  const ir = url => { dlgLembretes.close(); setTimeout(() => { location.href = url; }, 380); }; // deixa a janela sumir antes de trocar de tela
  const ab = e.target.closest('[data-abrir]');
  if (e.target === dlgLembretes || e.target.closest('#l-fechar, #l-ok')) dlgLembretes.close(); // fora da janela ou nos botões (Esc já fecha sozinho)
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
  // Espera a logo sair e a tela terminar de entrar. Se a pessoa já abriu outra janela, não aparece por cima dela (quem pediu os lembretes não espera).
  (function esperar() {
    if (!pedido && sessionStorage.getItem(VISTOS)) return; // já abriu pelo menu enquanto esperava
    if ($(pedido ? '#abertura' : '#abertura, #app.entra, dialog[open]')) setTimeout(esperar, 100); else abrirLembretes();
  })();
}
