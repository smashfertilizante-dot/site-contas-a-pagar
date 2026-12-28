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

// Atalhos do formulário. Datas: [de, até]; vazio = sem limite.
const DATAS = {
  'Este mês': () => [hoje().slice(0, 7) + '-01', fimDoMes(hoje().slice(0, 7))],
  'Mês passado': () => { const m = mesMais(hoje().slice(0, 7), -1); return [m + '-01', fimDoMes(m)]; },
  'Próx. 30 dias': () => [hoje(), em30()],
  'Sem limite': () => ['', ''],
};
const PRONTOS = {
  'Em aberto do mês': ['aberto', 'vencimento', 'Este mês'],
  'Vencidas em aberto': ['vencida', 'vencimento', 'Sem limite'],
  'Fechamento do mês': ['todas', 'vencimento', 'Este mês'],
  'Pagas no mês': ['paga', 'pago_em', 'Este mês'],
};
const MAX_PREVIA = 200;

// Desenha o formulário uma vez; recargas de dados só atualizam a prévia.
function desenharRelatorio() {
  const area = $('#pagina-relatorio');
  if (area.querySelector('form')) return area.querySelector('form').oninput();
  const chips = (nomes, dado) => Object.keys(nomes).map(k => `<button type="button" class="chip" data-${dado}="${k}">${k}</button>`).join('');
  area.innerHTML = `<form><div><h2>Montar relatório</h2><div class="sub so-largo">Filtre, visualize os totais agrupados na hora e exporte em planilha ou PDF.</div></div>
    <div class="chips" role="group" aria-label="Relatórios prontos">${chips(PRONTOS, 'pronto')}</div>
    <div class="grade r-campos">
      <label class="campo">Contas<select class="input" name="tipo">${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
      <label class="campo extra">Período pela data de<select class="input" name="campo"><option value="vencimento">Vencimento</option><option value="pago_em">Pagamento</option></select></label>
      <label class="campo r-de">De<input class="input" type="date" name="de"></label>
      <label class="campo r-ate">Até<input class="input" type="date" name="ate"></label>
      <label class="campo r-grupo">Agrupar por<select class="input" name="grupo">${Object.entries(AGRUPAR).map(([k, [t]]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
      <label class="campo extra">Origem<select class="input" name="origem"><option value="">Com e sem nota</option><option value="nota">Com nota</option><option value="manual">Sem nota</option></select></label>
      <label class="campo extra">Tag (opcional)<select class="input" name="tag"><option value="">Todas</option>${todasTags().map(t => `<option>${esc(t)}</option>`).join('')}</select></label>
      <label class="campo extra">Fornecedor contém (opcional)<input class="input" name="fornecedor" list="lista-forn" placeholder="Digite para filtrar…"></label>
      <datalist id="lista-forn">${[...new Set(ativas().map(c => c.fornecedor))].sort().map(f => `<option value="${esc(f)}">`).join('')}</datalist>
    </div>
    <div class="r-datas"><span class="sub so-largo">Atalhos de data:</span><div class="chips" role="group" aria-label="Atalhos de data">${chips(DATAS, 'datas')}</div>
      <label class="r-sem-data extra"><input type="checkbox" name="sem_data"> Incluir sem data</label></div>
    <div class="rodape">
      <button type="button" class="btn so-cel" id="r-filtros" aria-expanded="false">Filtros</button>
      <button type="button" class="btn ghost" id="r-limpar">Limpar<span class="so-largo"> filtros</span></button>
      <button type="button" class="btn" id="r-csv"><span class="so-largo">Baixar planilha</span><span class="so-cel">Planilha</span></button>
      <button class="btn primary"><span class="so-largo">Gerar PDF</span><span class="so-cel">PDF</span></button></div></form>`;
  const saida = Object.assign(document.createElement('div'), {id: 'r-saida', className: 'r-saida'});
  saida.innerHTML = '<section class="cards" id="r-cards" aria-live="polite"></section><section class="painel" id="r-previa"></section>';
  area.after(saida);
  const f = area.querySelector('form');
  const limpar = () => { f.reset(); f.grupo.value = 'fornecedor'; [f.de.value, f.ate.value] = DATAS['Este mês'](); };
  const mesmasDatas = k => { const [de, ate] = DATAS[k](); return f.de.value === de && f.ate.value === ate; };
  const previa = () => {
    for (const b of f.querySelectorAll('[data-pronto]')) { const [t, c, d] = PRONTOS[b.dataset.pronto]; b.setAttribute('aria-pressed', f.tipo.value === t && f.campo.value === c && mesmasDatas(d)); }
    for (const b of f.querySelectorAll('[data-datas]')) b.setAttribute('aria-pressed', mesmasDatas(b.dataset.datas));
    const n = [f.campo.value !== (f.tipo.value === 'paga' ? 'pago_em' : 'vencimento'), f.origem.value, f.tag.value, f.fornecedor.value.trim(), f.sem_data.checked].filter(Boolean).length;
    $('#r-filtros').textContent = n ? `Filtros (${n})` : 'Filtros';
    desenharPrevia(f);
  };
  limpar();
  f.oninput = previa; previa();
  f.tipo.onchange = () => { if (f.tipo.value === 'paga') f.campo.value = 'pago_em'; else if (f.campo.value === 'pago_em') f.campo.value = 'vencimento'; previa(); };
  f.onclick = e => {
    const p = PRONTOS[e.target.dataset.pronto], d = p ? p[2] : e.target.dataset.datas;
    if (p) [f.tipo.value, f.campo.value] = p;
    if (d) { [f.de.value, f.ate.value] = DATAS[d](); previa(); }
  };
  $('#r-filtros').onclick = () => $('#r-filtros').setAttribute('aria-expanded', f.classList.toggle('aberto'));
  $('#r-limpar').onclick = () => { limpar(); previa(); };
  $('#r-csv').onclick = () => baixarCsv(f);
  f.onsubmit = e => { e.preventDefault(); try { gerarPdf(f); } catch (x) { return falha(x); } avisar('Relatório pronto: na janela de impressão, escolha “Salvar como PDF”.'); };
}

// Totais e tabela na tela, com os mesmos grupos do PDF.
function desenharPrevia(f) {
  const l = dadosRelatorio(f), soma = x => x.reduce((a, c) => a + c.valor, 0), g = f.grupo.value;
  const pagas = l.filter(c => c.pago_em), vencidas = l.filter(c => situacao(c) === 'vencida');
  const cartao = (tom, nome, valor, sub) => `<div class="card total t-${tom}"><span class="rotulo">${nome}</span><span class="value">${valor}</span><span class="sub">${sub}</span></div>`;
  $('#r-cards').innerHTML = cartao('', 'Contas no filtro', l.length, g ? `Agrupado por ${AGRUPAR[g][0].toLowerCase()}` : 'Sem agrupamento')
    + cartao('verde', 'Valor total', brl(soma(l)), TIPOS[f.tipo.value])
    + cartao('ok', 'Pago', brl(soma(pagas)), `${pagas.length} conta(s) quitada(s)`)
    + cartao('vermelho', 'A pagar', brl(soma(l.filter(c => !c.pago_em))), vencidas.length ? `${vencidas.length} vencida(s) (${brl(soma(vencidas))})` : 'Nenhuma vencida');
  const linha = c => { const [nome, cor] = SITUACAO[situacao(c)];
    return `<tr><td class="p-venc">${dataBr(c.vencimento)}</td><td class="p-forn"><b>${esc(c.fornecedor)}</b>${c.tags.length ? `<span class="tags">${c.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</span>` : ''}</td>
    <td class="p-doc">${esc(docConta(c))}${c.total_parcelas > 1 ? ` <span class="sub">(${c.parcela}/${c.total_parcelas})</span>` : ''}</td><td class="p-desc">${esc(c.descricao)}</td><td class="p-forma">${esc(c.forma_pagamento) || '—'}</td>
    <td class="p-sit"><span class="pill" style="--c:${cor}">${nome}</span>${c.pago_em ? `<div class="sub">em ${dataBr(c.pago_em)}</div>` : ''}</td><td class="p-valor num"><b>${brl(c.valor)}</b></td></tr>`; };
  let resta = MAX_PREVIA, linhas = 0, corpo = '';
  for (const [nome, itens] of g ? grupos(l, g) : [['', l]]) {
    linhas += itens.length;
    if (resta <= 0) continue;
    if (g) corpo += `<tr class="grupo"><td colspan="6">${esc(nome)} — ${itens.length} conta(s)</td><td class="num">${brl(soma(itens))}</td></tr>`;
    corpo += itens.slice(0, resta).map(linha).join('');
    resta -= itens.length;
  }
  $('#r-previa').innerHTML = `<div class="r-cab"><h2>${TIPOS[f.tipo.value]} · ${l.length} conta(s)</h2><div>${esc(descreverFiltros(f))}</div></div>${!l.length
    ? '<div class="vazio"><h2>Nenhuma conta com esses filtros</h2>Mude as datas ou toque em Limpar.</div>'
    : `<div class="tabela-wrap"><table><thead><tr><th>Vencimento</th><th>Fornecedor</th><th>Documento</th><th>Descrição</th><th>Forma</th><th>Situação</th><th class="num">Valor</th></tr></thead><tbody>${corpo}</tbody>
      <tfoot><tr><td colspan="6">Total geral${g === 'tag' ? ' (cada conta contada uma vez)' : ''}</td><td class="num">${brl(soma(l))}</td></tr></tfoot></table></div>${
      linhas > MAX_PREVIA ? `<div class="sub r-corte">A tela mostra as primeiras ${MAX_PREVIA} linhas de ${linhas}. O PDF e a planilha levam todas.</div>` : ''}`}`;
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
  const de = f.de.value, ate = f.ate.value;
  const p = [`${f.campo.value === 'pago_em' ? 'Pagamento' : 'Vencimento'} ${de && ate ? `de ${dataBr(de)} a ${dataBr(ate)}` : de ? `a partir de ${dataBr(de)}` : ate ? `até ${dataBr(ate)}` : 'em qualquer data'}`];
  if (f.sem_data.checked) p.push('incluindo contas sem data');
  if (f.origem.value) p.push(f.origem.value === 'nota' ? 'só com nota' : 'só sem nota');
  if (f.tag.value) p.push(`tag “${f.tag.value}”`);
  if (f.fornecedor.value.trim()) p.push(`fornecedor contém “${f.fornecedor.value.trim()}”`);
  if (f.grupo.value) p.push(`agrupado por ${AGRUPAR[f.grupo.value][0].toLowerCase()}`);
  return p.join(' · ');
}
// Período no nome do arquivo.
const nomePeriodo = f => f.de.value || f.ate.value ? `${f.de.value || 'início'} a ${f.ate.value || 'fim'}` : 'todas as datas';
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
  document.title = `${TIPOS[f.tipo.value]} ${nomePeriodo(f)}`;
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
  const a = Object.assign(document.createElement('a'), {href: URL.createObjectURL(blob), download: `${TIPOS[f.tipo.value]} ${nomePeriodo(f)}.csv`});
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

