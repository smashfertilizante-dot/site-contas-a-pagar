// checklist.js: lista de tarefas guardada só neste navegador (localStorage), sem usar o banco de dados.
const CHAVE_CK = 'contas-a-pagar-checklist';
const lerItens = () => { try { const v = JSON.parse(localStorage.getItem(CHAVE_CK) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const gravarItens = itens => { try { localStorage.setItem(CHAVE_CK, JSON.stringify(itens)); } catch { avisar('Não deu para guardar a checklist neste navegador.', true); } };
let itensCk = lerItens();
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function desenharChecklist() {
  const feitos = itensCk.filter(i => i.feito).length;
  $('#ck-contador').textContent = itensCk.length ? `${feitos} de ${itensCk.length} concluídos` : 'Nenhum item ainda. Adicione o primeiro acima.';
  $('#ck-lista').innerHTML = itensCk.map(i => `<li class="${i.feito ? 'feito' : ''}" data-id="${esc(i.id)}">
    <input type="checkbox" ${i.feito ? 'checked' : ''} aria-label="Marcar como feito: ${esc(i.texto)}">
    <span class="ck-texto">${esc(i.texto)}</span>
    <button type="button" class="btn sm" data-ck="editar">Editar</button>
    <button type="button" class="btn sm danger" data-ck="excluir">Excluir</button></li>`).join('');
}
const salvarEDesenhar = () => { gravarItens(itensCk); desenharChecklist(); };

$('#ck-form').onsubmit = e => {
  e.preventDefault();
  const f = e.target, texto = f.texto.value.trim();
  if (!texto) { $('#ck-erro').textContent = 'Escreva o texto do item.'; $('#ck-erro').hidden = false; f.texto.focus(); return; }
  $('#ck-erro').hidden = true;
  itensCk.push({id: novoId(), texto, feito: false, criado_em: new Date().toISOString()});
  f.reset(); f.texto.focus();
  salvarEDesenhar();
};

$('#ck-lista').addEventListener('change', e => {
  const li = e.target.closest('li'), item = li && itensCk.find(i => i.id === li.dataset.id);
  if (!item) return;
  item.feito = e.target.checked;
  salvarEDesenhar();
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
      item.texto = t; salvarEDesenhar();
      return 'Item atualizado.';
    }, false);
  } else {
    dlg.innerHTML = `<form><h2>Excluir item</h2><div class="sub">Excluir "${esc(item.texto)}" da checklist? Não dá para desfazer.</div>
      <div class="rodape"><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primary danger">Excluir</button></div></form>`;
    aoSalvar(async () => {
      itensCk = itensCk.filter(i => i.id !== item.id); salvarEDesenhar();
      return 'Item excluído.';
    }, false);
  }
});

// Outra aba do navegador mudou a lista: atualiza esta.
addEventListener('storage', e => { if (e.key === CHAVE_CK) { itensCk = lerItens(); desenharChecklist(); } });
