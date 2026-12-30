// configuracoes.js: usuário conectado, trocar senha, sair e tema (guardado no banco, por usuário).
function desenharConfig() {
  $('#cfg-usuario').textContent = usuario || '—';
  $('#cfg-sair').textContent = usuario ? `Sair (${usuario})` : 'Sair';
  prepararUsuarios();
}
$('#cfg-senha').onclick = trocarSenha;
$('#cfg-sair').onclick = sair;
// Tema: "" = automático (segue o sistema), "claro" ou "escuro".
for (const r of $$('input[name=tema]')) {
  r.checked = r.value === (document.documentElement.dataset.tema || '');
  r.onchange = () => salvarTema(r.value);
}

// ---------------------------------------------------------------- Usuários (só administradores)
// As operações passam pela função segura "contas-pagar-usuarios" no Supabase; o site não tem chave de administrador.
const NOMES_TELAS = {contas: 'Contas', dash: 'Dashboard', cal: 'Calendário', lixeira: 'Lixeira', lembretes: 'Lembretes', relatorio: 'Relatórios', importar: 'Importar notas', notas: 'Notas fiscais'};
let usuariosLista = [];
async function usuariosApi(corpo) {
  const {data, error} = await sb.functions.invoke('contas-pagar-usuarios', {body: corpo});
  if (error) {
    let msg = error.message;
    try { msg = (await error.context.json()).erro || msg; } catch { /* resposta sem JSON */ }
    throw new Error(msg);
  }
  return data;
}
const telasTexto = t => !Array.isArray(t) ? 'Todas' : t.length ? t.map(x => NOMES_TELAS[x] || x).join(', ') : 'Nenhuma (só Checklist e Configurações)';
async function listarUsuarios() {
  const {usuarios, externos = []} = await usuariosApi({acao: 'listar'});
  usuariosLista = usuarios;
  const quando = d => d ? new Date(d).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'}) : 'nunca';
  $('#u-lista').innerHTML = usuariosLista.map((u, i) => `<tr>
    <td><b>${esc(u.nome || '—')}</b>${u.eu ? ' <span class="sub">(você)</span>' : ''}</td>
    <td>${esc(u.email.replace(/@fitthos\.local$/, ''))}</td>
    <td>${u.papel === 'admin' ? 'Administrador' : 'Usuário'}</td>
    <td>${esc(telasTexto(u.telas))}</td>
    <td class="sub">${quando(u.ultimo_acesso)}</td>
    <td><button type="button" class="btn" data-u-editar="${i}">Editar</button>${u.eu ? '' : ` <button type="button" class="btn danger" data-u-excluir="${i}">Excluir</button>`}</td></tr>`).join('')
    + externos.map(u => `<tr>
    <td><b>${esc(u.nome || '—')}</b></td>
    <td>${esc(u.email)}</td>
    <td><span class="tag">Acesso pelo outro sistema</span></td>
    <td>Todas</td>
    <td class="sub">${quando(u.ultimo_acesso)}</td>
    <td class="sub">Gerenciado no outro sistema</td></tr>`).join('')
    || '<tr><td colspan="6" class="sub">Nenhum usuário.</td></tr>';
}
function formUsuario(u) {
  const todas = !u || !Array.isArray(u.telas);
  dlg.innerHTML = `<form><h2>${u ? 'Editar usuário' : 'Novo usuário'}</h2>
    <label class="campo">Nome<input class="input" name="nome" maxlength="80" required value="${esc(u?.nome || '')}"></label>
    ${u ? `<div class="sub">Login: ${esc(u.email.replace(/@fitthos\.local$/, ''))}</div>`
        : '<label class="campo">Login (sem @ vira um login interno)<input class="input" name="login" maxlength="120" required pattern="[A-Za-z0-9._@\\-]{3,120}" autocomplete="off"></label>'}
    <label class="campo">${u ? 'Nova senha (deixe vazio para manter)' : 'Senha'}<input class="input" type="password" name="senha" minlength="8" autocomplete="new-password" ${u ? '' : 'required'}></label>
    <label class="campo">Papel<select class="input" name="papel"><option value="usuario">Usuário</option><option value="admin" ${u?.papel === 'admin' ? 'selected' : ''}>Administrador (gerencia usuários)</option></select></label>
    <div class="campo">Telas liberadas
      <label><input type="checkbox" name="todas" ${todas ? 'checked' : ''}> Todas as telas</label>
      <div class="telas-opcoes">${Object.entries(NOMES_TELAS).map(([k, n]) => `<label><input type="checkbox" name="tela" value="${k}" ${todas || u.telas.includes(k) ? 'checked' : ''}> ${n}</label>`).join('')}</div>
      <div class="sub">Quem não tem <b>Contas</b> só consulta: não lança, paga nem altera. <b>Lixeira</b> libera restaurar e apagar de vez; <b>Importar notas</b> libera a importação. <b>Notas fiscais</b> mostra as notas; para alterar ou trazer XML precisa também de <b>Contas</b>, e para enviar às contas, de <b>Importar notas</b>. Checklist e Configurações ficam sempre liberados, e administradores podem tudo.</div></div>
    <div class="rodape"><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primary">Salvar</button></div></form>`;
  const f = dlg.querySelector('form');
  const sinc = () => f.querySelectorAll('[name=tela]').forEach(c => { c.disabled = f.todas.checked; if (f.todas.checked) c.checked = true; });
  f.todas.onchange = sinc; sinc();
  aoSalvar(async f => {
    const telas = f.todas.checked ? null : [...f.querySelectorAll('[name=tela]:checked')].map(c => c.value);
    const corpo = {nome: f.nome.value.trim(), papel: f.papel.value, telas, senha: f.senha.value || undefined};
    if (u) await usuariosApi({acao: 'editar', user_id: u.user_id, ...corpo});
    else await usuariosApi({acao: 'criar', login: f.login.value.trim(), ...corpo});
    await listarUsuarios();
    return u ? 'Usuário atualizado.' : 'Usuário criado.';
  }, false);
}
async function excluirUsuario(u) {
  const motivo = await pedirJustificativa('Excluir usuário', `Tirar o acesso de ${u.nome} (${u.email.replace(/@fitthos\.local$/, '')}) ao contas a pagar. O login só é apagado se foi criado aqui e não é usado em outro sistema.`);
  if (!motivo) return;
  try { await usuariosApi({acao: 'excluir', user_id: u.user_id, motivo}); avisar('Usuário excluído.'); await listarUsuarios(); }
  catch (x) { falha(x); }
}
let usuariosPreparado = false;
function prepararUsuarios() {
  if (usuariosPreparado || acesso?.papel !== 'admin') return;
  usuariosPreparado = true;
  $('#cfg-usuarios').hidden = false;
  $('#u-novo').onclick = () => formUsuario(null);
  $('#u-lista').onclick = e => {
    const ed = e.target.closest('[data-u-editar]'), ex = e.target.closest('[data-u-excluir]');
    if (ed) formUsuario(usuariosLista[+ed.dataset.uEditar]);
    if (ex) excluirUsuario(usuariosLista[+ex.dataset.uExcluir]);
  };
  listarUsuarios().then(() => { if (typeof mover === 'function') mover($('#u-lista'), 'mov-lista'); }).catch(x => { $('#u-lista').innerHTML = `<tr><td colspan="6" class="sub">${esc(x.message)}</td></tr>`; });
}
