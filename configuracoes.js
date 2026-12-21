// configuracoes.js: usuário conectado, trocar senha, sair e tema (guardado no localStorage deste navegador).
function desenharConfig() {
  $('#cfg-usuario').textContent = usuario || '—';
}
$('#cfg-senha').onclick = () => $('#btn-senha').click();
$('#cfg-sair').onclick = () => $('#btn-sair').click();
// Tema: "" = automático (segue o sistema), "claro" ou "escuro".
const TEMA = 'contas-a-pagar-tema';
const temaAtual = () => { try { return localStorage.getItem(TEMA) || ''; } catch { return ''; } };
for (const r of $$('input[name=tema]')) {
  r.checked = r.value === temaAtual();
  r.onchange = () => {
    try { r.value ? localStorage.setItem(TEMA, r.value) : localStorage.removeItem(TEMA); } catch { /* navegador sem armazenamento */ }
    if (r.value) document.documentElement.dataset.tema = r.value; else delete document.documentElement.dataset.tema;
  };
}
