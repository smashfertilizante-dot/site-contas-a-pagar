// contas.js: lista de contas, filtros e ações em lote. Também serve a Lixeira (lixeira.html).
// ---------------------------------------------------------------- lista
function filtradas() {
  const s = $('#situacao').value, o = $('#origem').value, tag = $('#f-tag').value, de = $('#de').value, ate = $('#ate').value;
  const q = semAcento($('#busca').value.trim()), dig = /^[\d\s.\/-]+$/.test(q) ? q.replace(/\D/g, '') : '';
  return contas.filter(c => {
    const st = situacao(c);
    if (s === 'lixeira' ? c.ativo : !c.ativo) return false;
    if (s !== 'lixeira' && (s === 'aberto' ? st === 'paga' : s === '30' ? !noPrazo30(c) : s && st !== s)) return false;
    if (o && c.origem !== o) return false;
    if (tag && (tag === '-' ? c.tags.length : !c.tags.includes(tag))) return false;
    if ((de && !(c.vencimento >= de)) || (ate && !(c.vencimento && c.vencimento <= ate))) return false;
    return !q || semAcento([c.fornecedor, c.descricao, c.documento, c.observacoes, c.forma_pagamento, ...c.tags].join(' ')).includes(q)
      || (dig && String(c.fornecedor_doc || '').replace(/\D/g, '').includes(dig));
  });
}

function desenhar() {
  const soma = l => l.reduce((a, c) => a + c.valor, 0), qtd = l => `${l.length} conta${l.length === 1 ? '' : 's'}`;
  const abertas = ativas().filter(c => !c.pago_em);
  const card = (nome, l, s) => `<button class="card" data-s="${s}"><div class="sub">${nome}</div><div class="value">${brl(soma(l))}</div><div class="sub">${qtd(l)}</div></button>`;
  $('#cards').innerHTML = card('Em aberto', abertas, 'aberto') + card('Vencidas', abertas.filter(c => situacao(c) === 'vencida'), 'vencida')
    + card('Vencem em 30 dias', abertas.filter(noPrazo30), '30') + card('Sem vencimento', abertas.filter(c => !c.vencimento), 'sem-data');
  const s = $('#situacao').value, lixeira = s === 'lixeira';
  const l = filtradas();
  if (s === 'paga') l.sort((a, b) => b.pago_em.localeCompare(a.pago_em));
  for (const id of [...sel]) if (!l.some(c => c.id === id)) sel.delete(id);
  $('#total').textContent = `${qtd(l)} · ${brl(soma(l))}`;
  $('#aviso-lixeira').hidden = !lixeira;
  rotuloFiltros();
  $('#limpar-filtros').hidden = !($('#busca').value || $('#origem').value || $('#f-tag').value || $('#de').value || $('#ate').value || s !== 'aberto');
  $('#lista').innerHTML = !l.length
    ? `<div class="vazio"><h2>${lixeira ? 'A lixeira está vazia' : contas.length ? 'Nenhuma conta com estes filtros' : 'Nenhuma conta ainda'}</h2>${
        lixeira ? '' : contas.length ? 'Mude a situação, as datas ou a busca.' : 'Importe as notas exportadas do sistema ou lance uma conta manualmente.'}</div>`
    : `<table><thead><tr><th class="c-sel"><input type="checkbox" id="sel-todas" aria-label="Selecionar todas" ${l.every(c => sel.has(c.id)) ? 'checked' : ''}></th>
        <th>Situação</th><th>Vencimento</th><th>Emissão</th><th>Fornecedor</th><th>Documento</th><th>Pagamento</th><th class="num">Valor</th><th></th></tr></thead><tbody>${l.map(c => {
      const [nome, cor] = SITUACAO[situacao(c)];
      return `<tr data-id="${c.id}" class="${sel.has(c.id) ? 'sel' : ''}">
        <td class="c-sel"><input type="checkbox" data-sel="${c.id}" aria-label="Selecionar" ${sel.has(c.id) ? 'checked' : ''}></td>
        <td class="c-sit"><span class="pill" style="--c:${cor}">${nome}</span>${c.pago_em ? `<div class="sub">em ${dataBr(c.pago_em)}</div>` : ''}</td>
        <td class="c-venc">${dataBr(c.vencimento)}</td>
        <td class="c-emis">${dataBr(c.emissao)}</td>
        <td class="c-forn"><div class="strong">${esc(c.fornecedor)}</div><div class="sub">${esc(c.descricao)}</div>${
          c.tags.length ? `<div class="tags">${c.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}</td>
        <td class="c-doc">${c.origem === 'nota' && c.nota_chave ? `NF ${esc(c.documento)}` : esc(c.documento) || '<span class="sub">Sem nota</span>'}${
          temDanfe(c) ? ` <button class="btn sm ghost" data-danfe="${esc(c.nota_chave)}" title="Abrir o DANFE desta nota" style="padding:2px 6px">DANFE</button>` : ''}${
          c.anexos.length ? ` <span class="sub" title="${esc(c.anexos.map(a => `${TIPOS_ANEXO[a.tipo] || 'Outro'}: ${a.nome}`).join('\n'))}">📎 ${c.anexos.length}</span>` : ''}${
          c.total_parcelas > 1 ? `<div class="sub">Parcela ${c.parcela} de ${c.total_parcelas}</div>` : ''}</td>
        <td class="c-forma">${esc(c.forma_pagamento) || '—'}</td>
        <td class="c-valor num strong">${brl(c.valor)}</td>
        <td class="c-acao num"><button class="btn sm" data-abrir="${c.id}">${lixeira || c.pago_em || !podeFazer('lancar') ? 'Ver' : 'Pagar'}</button></td></tr>`;
    }).join('')}</tbody></table>`;
  const sl = l.filter(c => sel.has(c.id));
  $('#bulk').hidden = !sl.length;
  $('#bulk-info').textContent = `${sl.length} selecionada${sl.length === 1 ? '' : 's'} · ${brl(soma(sl))}`;
  $$('#bulk [data-ativas]').forEach(e => e.hidden = lixeira || !podeFazer('lancar'));
  $$('#bulk [data-lixeira]').forEach(e => e.hidden = !lixeira || !podeFazer('lixeira'));
}
for (const id of ['#busca', '#situacao', '#origem', '#f-tag', '#de', '#ate']) $(id).oninput = desenhar;
$('#limpar-filtros').onclick = () => {
  for (const id of ['#busca', '#origem', '#f-tag', '#de', '#ate']) $(id).value = '';
  $('#situacao').value = 'aberto';
  desenhar();
};
$('#cards').onclick = e => { const b = e.target.closest('[data-s]'); if (b) { $('#situacao').value = b.dataset.s; desenhar(); } };
$('#lista').onclick = e => {
  if (e.target.closest('.c-sel')) {
    const cb = e.target.closest('.c-sel').querySelector('input');
    if (e.target !== cb) cb.checked = !cb.checked;
    if (cb.id === 'sel-todas') filtradas().forEach(c => cb.checked ? sel.add(c.id) : sel.delete(c.id));
    else cb.checked ? sel.add(cb.dataset.sel) : sel.delete(cb.dataset.sel);
    return desenhar();
  }
  const tr = e.target.closest('[data-id]');
  if (tr) abrir(contas.find(c => c.id === tr.dataset.id));
};

// Celular: origem, tag e datas ficam atrás do botão "Filtros" (no computador aparecem sempre).
const CAMPOS_EXTRAS = ['#origem', '#f-tag', '#de', '#ate'];
const btnFiltros = Object.assign(document.createElement('button'), {type: 'button', id: 'btn-filtros', className: 'btn'});
$('#situacao').after(btnFiltros);
const caixaFiltros = btnFiltros.closest('.filtros');
caixaFiltros.classList.add('recolhe');
function rotuloFiltros() {
  const n = CAMPOS_EXTRAS.filter(id => $(id).value).length, aberto = caixaFiltros.classList.contains('aberto');
  btnFiltros.textContent = n ? `Filtros (${n})` : 'Filtros';
  btnFiltros.classList.toggle('ligado', !!n);
  btnFiltros.setAttribute('aria-expanded', aberto);
}
btnFiltros.onclick = () => { caixaFiltros.classList.toggle('aberto'); rotuloFiltros(); };
if (matchMedia('(max-width:760px)').matches) $('#busca').placeholder = 'Buscar fornecedor, nota, tag…';

// ---------------------------------------------------------------- ações em lote
$('#b-data').value = hoje();
$('#b-forma').innerHTML = '<option value="">Forma de pagamento…</option>' + FORMAS.map(f => `<option>${f}</option>`).join('');
const selecionadas = () => contas.filter(c => sel.has(c.id));
async function emLote(botao, fn) {
  botao.disabled = true;
  try { const msg = await fn(); sel.clear(); avisar(msg); await carregar(); }
  catch (x) { falha(x); }
  finally { botao.disabled = false; }
}
$('#b-pagar').onclick = e => {
  const d = $('#b-data').value;
  if (!d) return avisar('Informe a data do pagamento.', true);
  emLote(e.target, async () => `${await atualizar(selecionadas().filter(c => !c.pago_em).map(c => c.id), {pago_em: d})} conta(s) marcada(s) como paga(s) em ${dataBr(d)}.`);
};
$('#b-desfazer').onclick = e => emLote(e.target, async () =>
  `Pagamento desfeito em ${await atualizar(selecionadas().filter(c => c.pago_em).map(c => c.id), {pago_em: null})} conta(s).`);
$('#b-forma-ok').onclick = e => {
  const f = $('#b-forma').value;
  if (!f) return avisar('Escolha a forma de pagamento.', true);
  emLote(e.target, async () => `Forma “${f}” aplicada em ${await atualizar([...sel], {forma_pagamento: f})} conta(s).`);
};
async function mudarTags(botao, adicionar) {
  const t = limparTag($('#b-tag').value);
  if (!t) return avisar('Digite o nome da tag.', true);
  emLote(botao, async () => {
    const grupos = new Map(); // mesmo conjunto de tags -> um só pedido
    for (const c of selecionadas()) {
      const novas = adicionar ? [...new Set([...c.tags, t])] : c.tags.filter(x => x !== t);
      if (novas.length === c.tags.length) continue;
      const k = JSON.stringify(novas);
      grupos.set(k, [...(grupos.get(k) || []), c.id]);
    }
    let n = 0;
    for (const [k, ids] of grupos) n += await atualizar(ids, {tags: JSON.parse(k)});
    $('#b-tag').value = '';
    return adicionar ? `Tag “${t}” colocada em ${n} conta(s).` : `Tag “${t}” tirada de ${n} conta(s).`;
  });
}
$('#b-tag-add').onclick = e => mudarTags(e.target, true);
$('#b-tag-rem').onclick = e => mudarTags(e.target, false);
$('#b-excluir').onclick = async e => {
  const n = sel.size, b = e.target;
  const m = await pedirJustificativa('Excluir contas', `Mover ${n} conta(s) para a lixeira. A mesma justificativa vale para todas. Dá para restaurar depois.`);
  if (!m) return;
  emLote(b, async () => `${await excluirComMotivo(selecionadas(), m)} conta(s) movida(s) para a lixeira.`);
};
$('#b-restaurar').onclick = e => emLote(e.target, async () => `${await atualizar([...sel], {ativo: true})} conta(s) restaurada(s).`);
$('#b-apagar').onclick = async e => {
  const b = e.target;
  const manuais = selecionadas().filter(c => c.origem === 'manual'), notas = sel.size - manuais.length;
  if (!manuais.length) return avisar('Contas que vieram de nota não podem ser apagadas de vez: elas ficam na lixeira para não voltarem na importação.', true);
  const m = await pedirJustificativa('Apagar de vez', `Apagar de vez ${manuais.length} conta(s) sem nota. A mesma justificativa vale para todas. Não dá para desfazer.${notas ? ` ${notas} conta(s) de nota continuam na lixeira.` : ''}`);
  if (!m) return;
  emLote(b, async () => `${await apagarDeVez(manuais, m)} conta(s) apagada(s).`);
};
$('#b-limpar').onclick = () => { sel.clear(); desenhar(); };

// ---------------------------------------------------------------- página
if (PAGINA === 'lixeira') {
  $('#situacao').value = 'lixeira';
  $('#situacao').hidden = true;
  $('#limpar-filtros').onclick = () => {
    for (const id of ['#busca', '#origem', '#f-tag', '#de', '#ate']) $(id).value = '';
    $('#situacao').value = 'lixeira';
    desenhar();
  };
  $('#cards').onclick = e => { const b = e.target.closest('[data-s]'); if (b) location.href = 'contas.html?situacao=' + encodeURIComponent(b.dataset.s); };
} else $('#situacao option[value="lixeira"]').remove();
// Filtros vindos de outra página (ex.: clique no dashboard ou nos lembretes). Aplicados depois da carga, quando as tags já existem.
function prepararPagina() {
  if (PAGINA === 'lixeira') return;
  if (params.has('situacao')) $('#situacao').value = params.get('situacao');
  for (const k of ['busca', 'de', 'ate']) if (params.get(k)) $('#' + k).value = params.get(k);
  if (params.get('tag')) $('#f-tag').value = params.get('tag');
}
