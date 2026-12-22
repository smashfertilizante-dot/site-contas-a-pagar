// importar.js: importação das notas exportadas do sistema (arquivo, ou envio direto do ControleNF).
// ---------------------------------------------------------------- importação
async function importarPacote(dados, progresso) {
  const {danfes: mapa, ...semPdf} = dados || {};
  const r = ok(await sb.rpc('contas_pagar_importar', {arquivo: semPdf}));
  const enviados = mapa ? await enviarDanfes(mapa, progresso) : 0;
  await carregar();
  return (r.novas ? `${r.novas} conta(s) nova(s) adicionada(s). ${r.ja_existiam} já estava(m) no site e não foi(ram) alterada(s).`
    : `Nada novo: as ${r.ja_existiam} conta(s) já estavam no site.`) + (enviados ? ` ${enviados} DANFE(s) guardado(s).` : '');
}

$('#btn-importar').onclick = () => $('#arquivo').click();
$('#arquivo').onchange = async e => {
  const arq = e.target.files[0];
  e.target.value = '';
  if (!arq) return;
  const b = $('#btn-importar');
  b.disabled = true; b.textContent = 'Importando…';
  try {
    let dados;
    try { dados = JSON.parse(await arq.text()); } catch { throw new Error('Este não é um arquivo de notas exportado do sistema.'); }
    avisar(await importarPacote(dados, t => b.textContent = t));
  } catch (x) { falha(x); }
  finally { b.disabled = false; b.textContent = 'Importar notas'; }
};

// ---------------------------------------------------------------- envio direto do ControleNF
// O ControleNF (programa local, em 127.0.0.1) mostra o site dentro dele e manda as notas por mensagem.
// Só aceita mensagens da janela que contém o site e que roda neste computador; a importação usa o login de quem está no site.
const ORIGEM_CONTROLENF = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;
async function esperarEntrada() {
  for (let i = 0; i < 600 && $('#carregando'); i++) await new Promise(r => setTimeout(r, 100));
  return !$('#app').hidden;
}
addEventListener('message', async e => {
  if (e.source !== parent || parent === window || !ORIGEM_CONTROLENF.test(e.origin) || e.data?.tipo !== 'controlenf-importar') return;
  const responder = m => parent.postMessage({tipo: 'controlenf-resultado', id: e.data.id, ...m}, e.origin);
  if (!await esperarEntrada()) return responder({erro: 'login', msg: 'Entre no site para enviar as notas.'});
  const b = $('#btn-importar');
  b.disabled = true; b.textContent = 'Recebendo do ControleNF…';
  try {
    const msg = await importarPacote(e.data.pacote, t => { b.textContent = t; responder({progresso: t}); });
    avisar(msg);
    responder({ok: true, msg});
  } catch (x) { falha(x); responder({erro: 'falha', msg: x.message || String(x)}); }
  finally { b.disabled = false; b.textContent = 'Importar notas'; }
});
