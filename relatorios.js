// relatorios.js: relatório em PDF ou planilha (página inteira; antes era uma janela).
// ---------------------------------------------------------------- relatórios
const AGRUPAR = {
  '': ['Sem agrupamento', () => ''],
  fornecedor: ['Fornecedor', c => c.fornecedor],
  mes: ['Mês de vencimento', c => c.vencimento ? c.vencimento.slice(0, 7) : 'Sem vencimento'],
  forma: ['Forma de pagamento', c => c.forma_pagamento || 'Não informada'],
  tag: ['Tag', c => c.tags.length ? c.tags : ['Sem tag']],
  situacao: ['Situação', c => SITUACAO[situacao(c)][0]],
};
const TIPOS = {aberto: 'Contas em aberto', vencida: 'Contas vencidas', paga: 'Contas pagas', todas: 'Todas as contas'};

// Desenha o formulário uma vez; recargas de dados só atualizam a prévia.
function desenharRelatorio() {
  const area = $('#pagina-relatorio');
  if (area.querySelector('form')) return area.querySelector('form').oninput();
  const m = hoje().slice(0, 7);
  area.innerHTML = `<form><div><h2>Relatórios</h2><div class="sub">Gere em PDF (na janela de impressão, escolha “Salvar como PDF”) ou baixe como planilha.</div></div>
    <div class="grade">
      <label class="campo">Contas<select class="input" name="tipo">${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
      <label class="campo">Período pela data de<select class="input" name="campo"><option value="vencimento">Vencimento</option><option value="pago_em">Pagamento</option></select></label>
      <label class="campo">De<input class="input" type="date" name="de" value="${m}-01"></label>
      <label class="campo">Até<input class="input" type="date" name="ate" value="${fimDoMes(m)}"></label>
      <label class="campo">Agrupar por<select class="input" name="grupo">${Object.entries(AGRUPAR).map(([k, [t]]) => `<option value="${k}" ${k === 'fornecedor' ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="campo">Origem<select class="input" name="origem"><option value="">Com e sem nota</option><option value="nota">Com nota</option><option value="manual">Sem nota</option></select></label>
      <label class="campo">Tag (opcional)<select class="input" name="tag"><option value="">Todas</option>${todasTags().map(t => `<option>${esc(t)}</option>`).join('')}</select></label>
      <label class="campo">Fornecedor contém (opcional)<input class="input" name="fornecedor" list="lista-forn"></label>
      <datalist id="lista-forn">${[...new Set(ativas().map(c => c.fornecedor))].sort().map(f => `<option value="${esc(f)}">`).join('')}</datalist>
      <label class="campo largo" style="display:flex;gap:8px;align-items:center;font-weight:400;color:var(--text)"><input type="checkbox" name="sem_data"> Incluir contas sem data (no período escolhido)</label>
    </div>
    <div class="sub" id="r-previa"></div>
    <div class="rodape">
      <button type="button" class="btn" id="r-csv">Baixar planilha</button><button class="btn primary">Gerar PDF</button></div></form>`;
  const f = area.querySelector('form');
  const previa = () => { const l = dadosRelatorio(f); $('#r-previa').textContent = `${l.length} conta(s) · ${brl(l.reduce((a, c) => a + c.valor, 0))}`; };
  f.oninput = previa; previa();
  f.tipo.onchange = () => { if (f.tipo.value === 'paga') f.campo.value = 'pago_em'; else if (f.campo.value === 'pago_em') f.campo.value = 'vencimento'; previa(); };
  $('#r-csv').onclick = () => baixarCsv(f);
  f.onsubmit = e => { e.preventDefault(); gerarPdf(f); avisar('Relatório pronto: na janela de impressão, escolha “Salvar como PDF”.'); };
}

function dadosRelatorio(f) {
  const tipo = f.tipo.value, campo = f.campo.value, de = f.de.value, ate = f.ate.value, tag = f.tag.value, origem = f.origem.value;
  const q = semAcento(f.fornecedor.value.trim()), semData = f.sem_data.checked;
  return ativas().filter(c => {
    const st = situacao(c);
    if (tipo === 'aberto' && c.pago_em) return false;
    if (tipo === 'vencida' && st !== 'vencida') return false;
    if (tipo === 'paga' && !c.pago_em) return false;
    const d = c[campo];
    if (d ? (de && d < de) || (ate && d > ate) : !semData) return false;
    if (origem && c.origem !== origem) return false;
    if (tag && !c.tags.includes(tag)) return false;
    return !q || semAcento(c.fornecedor).includes(q);
  }).sort((a, b) => (a[campo] || '9999').localeCompare(b[campo] || '9999') || a.fornecedor.localeCompare(b.fornecedor, 'pt-BR'));
}
function grupos(lista, chave) {
  const m = new Map();
  for (const c of lista) for (const k of [].concat(AGRUPAR[chave][1](c))) m.set(k, [...(m.get(k) || []), c]);
  const nome = k => chave === 'mes' && /^\d{4}-\d{2}$/.test(k) ? `${MESES[+k.slice(5) - 1]}/${k.slice(0, 4)}` : k;
  return [...m.entries()].sort((a, b) => chave === 'mes' ? a[0].localeCompare(b[0]) : chave === 'fornecedor' || chave === 'tag'
    ? b[1].reduce((s, c) => s + c.valor, 0) - a[1].reduce((s, c) => s + c.valor, 0) : a[0].localeCompare(b[0], 'pt-BR'))
    .map(([k, l]) => [nome(k), l]);
}
function descreverFiltros(f) {
  const p = [`${f.campo.value === 'pago_em' ? 'Pagamento' : 'Vencimento'} de ${dataBr(f.de.value)} a ${dataBr(f.ate.value)}`];
  if (f.sem_data.checked) p.push('incluindo contas sem data');
  if (f.origem.value) p.push(f.origem.value === 'nota' ? 'só com nota' : 'só sem nota');
  if (f.tag.value) p.push(`tag “${f.tag.value}”`);
  if (f.fornecedor.value.trim()) p.push(`fornecedor contém “${f.fornecedor.value.trim()}”`);
  if (f.grupo.value) p.push(`agrupado por ${AGRUPAR[f.grupo.value][0].toLowerCase()}`);
  return p.join(' · ');
}
function gerarPdf(f) {
  const l = dadosRelatorio(f), soma = x => x.reduce((a, c) => a + c.valor, 0), g = f.grupo.value;
  if (!l.length) throw new Error('Nenhuma conta com esses filtros.');
  const linha = c => `<tr><td>${dataBr(c.vencimento)}</td><td>${esc(c.fornecedor)}${c.tags.length ? ` <span style="color:#667085">[${c.tags.map(esc).join(', ')}]</span>` : ''}</td>
    <td>${esc(docConta(c))}${c.total_parcelas > 1 ? ` (${c.parcela}/${c.total_parcelas})` : ''}</td><td>${esc(c.descricao)}</td><td>${esc(c.forma_pagamento)}</td>
    <td>${c.pago_em ? 'Paga em ' + dataBr(c.pago_em) : SITUACAO[situacao(c)][0]}</td><td class="num">${brl(c.valor)}</td></tr>`;
  const corpo = g ? grupos(l, g).map(([nome, itens]) => `<tr class="grupo"><td colspan="6">${esc(nome)} — ${itens.length} conta(s)</td><td class="num">${brl(soma(itens))}</td></tr>${itens.map(linha).join('')}`).join('')
    : l.map(linha).join('');
  const pagas = l.filter(c => c.pago_em);
  $('#relatorio').innerHTML = `<h1>${TIPOS[f.tipo.value]}</h1>
    <div class="meta">${esc(descreverFiltros(f))}<br>Gerado em ${new Date().toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'})} por ${esc(usuario)}</div>
    <div class="resumo"><div>Contas<b>${l.length}</b></div><div>Total<b>${brl(soma(l))}</b></div><div>Pago<b>${brl(soma(pagas))}</b></div><div>A pagar<b>${brl(soma(l) - soma(pagas))}</b></div></div>
    <table><thead><tr><th>Vencimento</th><th>Fornecedor</th><th>Documento</th><th>Descrição</th><th>Forma</th><th>Situação</th><th class="num">Valor</th></tr></thead>
    <tbody>${corpo}<tr class="total"><td colspan="6">Total${g === 'tag' ? ' (cada conta contada uma vez)' : ''}</td><td class="num">${brl(soma(l))}</td></tr></tbody></table>`;
  const titulo = document.title;
  document.title = `${TIPOS[f.tipo.value]} ${f.de.value} a ${f.ate.value}`;
  setTimeout(() => { window.print(); document.title = titulo; }, 50);
}
function baixarCsv(f) {
  const l = dadosRelatorio(f);
  if (!l.length) return avisar('Nenhuma conta com esses filtros.', true);
  const cel = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const linhas = [['Vencimento', 'Emissão', 'Fornecedor', 'CNPJ/CPF', 'Documento', 'Parcela', 'Descrição', 'Forma de pagamento', 'Situação', 'Pago em', 'Valor', 'Tags', 'Observações'],
    ...l.map(c => [dataBr(c.vencimento), c.emissao ? dataBr(c.emissao) : '', c.fornecedor, fmtDoc(c.fornecedor_doc), docConta(c), c.total_parcelas > 1 ? `${c.parcela}/${c.total_parcelas}` : '',
      c.descricao, c.forma_pagamento, SITUACAO[situacao(c)][0], c.pago_em ? dataBr(c.pago_em) : '', c.valor.toFixed(2).replace('.', ','), c.tags.join(', '), c.observacoes])];
  const blob = new Blob(['﻿' + linhas.map(r => r.map(cel).join(';')).join('\r\n')], {type: 'text/csv;charset=utf-8'});
  const a = Object.assign(document.createElement('a'), {href: URL.createObjectURL(blob), download: `${TIPOS[f.tipo.value]} ${f.de.value} a ${f.ate.value}.csv`});
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

