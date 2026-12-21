// importar.js: importação do arquivo de notas exportado do sistema.
// ---------------------------------------------------------------- importação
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
    const {danfes: mapa, ...semPdf} = dados || {};
    const r = ok(await sb.rpc('contas_pagar_importar', {arquivo: semPdf}));
    const enviados = mapa ? await enviarDanfes(mapa, t => b.textContent = t) : 0;
    avisar((r.novas ? `${r.novas} conta(s) nova(s) adicionada(s). ${r.ja_existiam} já estava(m) no site e não foi(ram) alterada(s).`
      : `Nada novo: as ${r.ja_existiam} conta(s) do arquivo já estavam no site.`) + (enviados ? ` ${enviados} DANFE(s) guardado(s).` : ''));
    await carregar();
  } catch (x) { falha(x); }
  finally { b.disabled = false; b.textContent = 'Importar notas'; }
};
