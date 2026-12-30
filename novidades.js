// Aviso "Novidades da versão": aparece uma vez para cada usuário depois de uma atualização, em qualquer computador.
//
// A CADA VERSÃO, mude só o bloco NOVIDADES abaixo: o número em "versao" e os textos, em português simples.
// Se o número não mudar, quem já viu não vê de novo.
// "quem" mostra o assunto ou a linha só para quem tem a permissão; sem "quem", todos veem.

const veNotas = () => podeTela('notas');
const mexeNasNotas = () => veNotas() && podeFazer('lancar');
const enviaNotas = () => mexeNasNotas() && podeFazer('importar');

const NOVIDADES = {
  versao: '1.16.0',
  assuntos: [
    {titulo: 'Tela nova: Notas fiscais', quem: veNotas, botao: ['notas.html', 'Ver notas fiscais'], linhas: [
      {texto: 'Está no menu, em "Notas fiscais".'},
      {texto: 'Procure as notas, veja os fornecedores e o resumo dos valores.'},
      {texto: 'Abra ou salve o DANFE de cada nota.'},
      {texto: 'Coloque notas pelos arquivos XML ou ZIP, ou traga as do programa Controle NF.', quem: mexeNasNotas},
      {texto: 'Marque a situação de cada nota, coloque tags e anote observações.', quem: mexeNasNotas},
      {texto: 'Envie as parcelas da nota para o Contas a pagar, sem repetir as que já estão lá.', quem: enviaNotas},
    ]},
    {titulo: 'Aviso de novidades', linhas: [
      {texto: 'Depois de uma atualização, esta janela conta o que mudou. Ela aparece uma vez só.'},
    ]},
  ],
};

// ---------------------------------------------------------------- funcionamento (não precisa mexer a cada versão)
// Quem já viu fica guardado no cadastro do próprio usuário (no banco) e, para não perguntar de novo, neste navegador.
// Resolve quando a janela é fechada, ou na hora se não há o que mostrar.
async function novidadesNaEntrada() {
  const {versao} = NOVIDADES;
  const {data: {session}} = await sb.auth.getSession();
  if (!session) return;
  const chave = 'contas-a-pagar-novidades:' + session.user.id;
  const lembrarAqui = () => { try { localStorage.setItem(chave, versao); } catch {} };
  const viu = u => u?.user_metadata?.novidades_vistas === versao;
  try { if (localStorage.getItem(chave) === versao) return; } catch {}
  // A cópia do cadastro guardada neste computador pode estar velha: pergunta ao banco se já foi vista em outro.
  if (viu(session.user) || viu((await sb.auth.getUser()).data.user)) return lembrarAqui();
  const assuntos = NOVIDADES.assuntos.filter(a => !a.quem || a.quem());
  const botao = assuntos.map(a => a.botao).find(b => b && b[0] !== PAGINA + '.html');

  await new Promise(fechou => (function esperar() {
    // Espera a logo sair, a tela terminar de entrar e qualquer outra janela ser fechada.
    if ($('#abertura, #app.entra, dialog[open]')) return setTimeout(esperar, 100);
    const janela = document.createElement('dialog');
    janela.id = 'dialogo-novidades';
    janela.setAttribute('aria-labelledby', 'nov-titulo');
    janela.innerHTML = `<form method="dialog">
      <div><h2 id="nov-titulo">Novidades da versão ${esc(versao)}</h2><div class="sub">O que mudou no Contas a pagar</div></div>
      ${assuntos.map(a => `<section><h3>${esc(a.titulo)}</h3>
        <ul>${a.linhas.filter(l => !l.quem || l.quem()).map(l => `<li>${esc(l.texto)}</li>`).join('')}</ul></section>`).join('')}
      <div class="rodape">${botao ? `<button class="btn" value="${esc(botao[0])}">${esc(botao[1])}</button>` : ''}<button class="btn primary" value="" autofocus>Entendi</button></div></form>`;
    janela.addEventListener('close', async () => {
      janela.remove();
      lembrarAqui();
      const guardado = sb.auth.updateUser({data: {novidades_vistas: versao}})
        .then(({error}) => { if (error) console.error(error); }, console.error);
      if (!janela.returnValue) return fechou();
      await guardado; // só troca de tela depois de guardar
      location.href = janela.returnValue;
    });
    document.body.append(janela);
    janela.showModal();
  })());
}
