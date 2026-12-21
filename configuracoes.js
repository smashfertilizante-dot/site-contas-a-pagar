// configuracoes.js: usuário conectado, trocar senha e sair. Não guarda preferências.
function desenharConfig() {
  $('#cfg-usuario').textContent = usuario || '—';
}
$('#cfg-senha').onclick = () => $('#btn-senha').click();
$('#cfg-sair').onclick = () => $('#btn-sair').click();
