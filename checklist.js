// checklist.js: lista de tarefas de cada usuário, guardada no banco (tabela contas_pagar_checklist).
// Cada pessoa vê e altera só os próprios itens (regra RLS no banco).
let itensCk = [], ckCarregada = false;
try { localStorage.removeItem('contas-a-pagar-checklist'); } catch { /* versão antiga guardava aqui */ }

async function carregarChecklist() {
  const {data, error} = await sb.from('contas_pagar_checklist')
    .select('id,texto,feito,criado_em').order('criado_em').order('id');
  if (error) { falha(error); return; }
  itensCk = data; ckCarregada = true; desenharChecklist(); animarCk($('#ck-lista'), 'mov-lista');
}

// Animação do styles.css: só no item que mudou, nunca na lista inteira a cada redesenho.
const animarCk = (el, classe) => { if (typeof mover === 'function') mover(el, classe); };
const linhaCk = id => $$('#ck-lista li').find(li => li.dataset.id === String(id));

function desenharChecklist() {
  if (!ckCarregada) { $('#ck-contador').textContent = 'Carregando…'; carregarChecklist(); return; }
  const feitos = itensCk.filter(i => i.feito).length;
  $('#ck-contador').textContent = itensCk.length ? `${feitos} de ${itensCk.length} concluídos` : 'Nenhum item ainda. Adicione o primeiro acima.';
  $('#ck-lista').innerHTML = itensCk.map(i => `<li class="${i.feito ? 'feito' : ''}" data-id="${esc(i.id)}">
    <input type="checkbox" ${i.feito ? 'checked' : ''} aria-label="Marcar como feito: ${esc(i.texto)}">
    <span class="ck-texto">${esc(i.texto)}</span>
    <button type="button" class="btn sm" data-ck="editar">Editar</button>
    <button type="button" class="btn sm danger" data-ck="excluir">Excluir</button></li>`).join('');
}

$('#ck-form').onsubmit = async e => {
  e.preventDefault();
  const f = e.target, texto = f.texto.value.trim(), botao = f.querySelector('button');
  if (!texto) { $('#ck-erro').textContent = 'Escreva o texto do item.'; $('#ck-erro').hidden = false; f.texto.focus(); return; }
  $('#ck-erro').hidden = true; botao.disabled = true;
  const {data, error} = await sb.from('contas_pagar_checklist').insert({texto}).select('id,texto,feito,criado_em').single();
  botao.disabled = false;
  if (error) { falha(error); return; }
  itensCk.push(data); f.reset(); f.texto.focus(); desenharChecklist(); animarCk(linhaCk(data.id), 'mov-novo');
};

$('#ck-lista').addEventListener('change', async e => {
  const li = e.target.closest('li'), item = li && itensCk.find(i => i.id === li.dataset.id);
  if (!item) return;
  const feito = e.target.checked; e.target.disabled = true;
  const {error} = await sb.from('contas_pagar_checklist').update({feito}).eq('id', item.id);
  if (error) { falha(error); e.target.checked = item.feito; e.target.disabled = false; return; }
  item.feito = feito; desenharChecklist(); if (feito) animarCk(linhaCk(item.id), 'mov-feito');
});

$('#ck-lista').addEventListener('click', e => {
  const b = e.target.closest('[data-ck]'), li = b && b.closest('li');
  const item = li && itensCk.find(i => i.id === li.dataset.id);
  if (!item) return;
  if (b.dataset.ck === 'editar') {
    dlg.innerHTML = `<form><h2>Editar item</h2>
      <label class="campo">Texto<input class="input" name="texto" maxlength="300" required value="${esc(item.texto)}"></label>
      <div class="rodape"><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primary">Salvar</button></div></form>`;
    aoSalvar(async f => {
      const t = f.texto.value.trim();
      if (!t) throw new Error('Escreva o texto do item.');
      const {error} = await sb.from('contas_pagar_checklist').update({texto: t}).eq('id', item.id);
      if (error) throw error;
      item.texto = t; desenharChecklist();
      return 'Item atualizado.';
    }, false);
  } else {
    dlg.innerHTML = `<form><h2>Excluir item</h2><div class="sub">Excluir "${esc(item.texto)}" da checklist? Não dá para desfazer.</div>
      <div class="rodape"><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primary danger">Excluir</button></div></form>`;
    aoSalvar(async () => {
      const {error} = await sb.from('contas_pagar_checklist').delete().eq('id', item.id);
      if (error) throw error;
      itensCk = itensCk.filter(i => i.id !== item.id);
      animarCk(linhaCk(item.id), 'mov-tira');
      setTimeout(desenharChecklist, 230); // o item sai antes de a lista se fechar
      return 'Item excluído.';
    }, false);
  }
});
