// Abertura do site: a logo da Fitthos aparece letra por letra.
// Toca uma vez por aba (não repete ao trocar de tela nem ao atualizar). Clique ou tecla pula.
(() => {
  const CHAVE = 'contas-a-pagar-abertura';
  // Dentro do ControleNF (iframe) ou aberto por outro programa: vai direto ao trabalho.
  if (window.opener || window.parent !== window) return;
  try {
    if (sessionStorage.getItem(CHAVE)) return;
    sessionStorage.setItem(CHAVE, '1');
  } catch { return; }

  // Recortes [início, fim] de cada letra dentro da própria logo (577 x 178 px).
  const L = 577, A = 178, CORTE = 122;
  const NOME = [[8, 103], [103, 136], [136, 216], [216, 297], [297, 392], [392, 494], [494, 577]];
  const SUB = [[268, 301], [301, 330], [330, 358], [358, 389], [389, 412], [412, 441], [441, 451], [451, 478], [478, 508], [508, 538], [538, 577]];

  const tela = document.createElement('div');
  tela.id = 'abertura';
  tela.setAttribute('aria-hidden', 'true');
  const logo = document.createElement('div');
  logo.className = 'ab-logo';
  const letra = ([x1, x2], y1, y2, classe, atraso) => {
    const s = document.createElement('span'), w = x2 - x1, h = y2 - y1;
    s.className = classe;
    s.style.cssText = `left:${x1 / L * 100}%;top:${y1 / A * 100}%;width:${w / L * 100}%;height:${h / A * 100}%;` +
      `background-size:${L / w * 100}% ${A / h * 100}%;background-position:${x1 / (L - w) * 100}% ${y1 / (A - h) * 100}%;animation-delay:${atraso}ms`;
    logo.append(s);
  };
  NOME.forEach((r, i) => letra(r, 0, CORTE, 'ab-letra', 100 + i * 130));
  SUB.forEach((r, i) => letra(r, CORTE, A, 'ab-letra ab-sub', 1150 + i * 45));
  tela.append(logo);
  document.body.prepend(tela);

  // Quem precisa trocar de tela logo na entrada (comum.js) espera a abertura acabar.
  // Com "segurar", a logo fica parada na tela até a próxima página aparecer.
  let acabou, segurar = false;
  const fim = new Promise(r => { acabou = r; });
  let sumiu;
  const fora = new Promise(r => { sumiu = r; });
  // "aoSair": quando a logo começa a sumir (entrada da tela); não segura a logo.
  // "aoSumir": para o que deve aparecer só depois que a logo sair da tela (ex.: lembretes).
  window.abertura = {depois: fn => { segurar = true; fim.then(fn); }, aoSair: fn => { fim.then(fn); }, aoSumir: fn => { fora.then(fn); }};
  addEventListener('pageshow', e => { if (e.persisted) tela.remove(); }); // voltou pelo botão Voltar

  let saindo = false;
  const sair = () => {
    if (saindo) return;
    saindo = true;
    removeEventListener('keydown', sair);
    acabou();
    if (segurar) return;
    window.abertura = null;
    tela.classList.add('ab-sai');
    setTimeout(() => { tela.remove(); sumiu(); }, 400);
  };
  tela.addEventListener('click', sair);
  addEventListener('keydown', sair);

  // Só começa com a logo carregada; se a internet estiver lenta, não segura a pessoa.
  const carregar = src => new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = src; });
  Promise.race([
    Promise.all(['logo-claro.jpeg', 'logo-escuro.jpeg'].map(carregar)),
    new Promise(r => setTimeout(r, 1500)),
  ]).then(() => { tela.classList.add('ab-toca'); setTimeout(sair, 2700); });
})();
