// notas.js: tela Notas fiscais (tabela contas_pagar_notas no banco). Quem garante as permissões é o banco.
let notas = [], situacoesNf = [], notasCarregadas = false;
const selNf = new Set();
const COLS_NF = 'id,chave,numero,serie,modelo,tipo,natureza,emissao,emit_doc,emit_nome,emit_fantasia,emit_municipio,emit_uf,dest_nome,'
  + 'valor_total,valor_produtos,valor_desconto,valor_frete,valor_icms,valor_ipi,protocolo,situacao_sefaz,info_complementar,'
  + 'forma_pagamento,pix_chave,pagamento_real,incluir_contas,itens,duplicatas,pagamentos,situacao,tags,manifestado,observacao,importado_em,atualizado_em';
const podeEditarNf = () => podeTela('notas') && (acesso?.papel === 'admin' || !Array.isArray(acesso?.telas) || acesso.telas.includes('notas'));

async function buscarNotas() {
  const todas = [];
  for (let i = 0; ; i += 1000) {
    const p = ok(await sb.from('contas_pagar_notas').select(COLS_NF).order('emissao', {ascending: false}).order('id').range(i, i + 999));
    todas.push(...p);
    if (p.length < 1000) break;
  }
  return todas;
}
async function carregarNotas() {
  try {
    const [l, s] = await Promise.all([buscarNotas(), sb.from('contas_pagar_nf_situacoes').select('*').order('ordem').then(ok)]);
    notas = l.map(n => ({...n, valor_total: Number(n.valor_total), tags: n.tags || []}));
    situacoesNf = s;
    notasCarregadas = true;
  } catch (x) {
    notasCarregadas = 'erro';
    falha(/contas_pagar_n/.test(x.message || '') ? new Error('A tela de notas ainda não foi ativada no banco.') : x);
  }
  desenharNotas();
}
function prepararPagina() {
  const s = $('#f-sit');
  s.onchange = desenharNotas;
  for (const id of ['#busca', '#f-man', '#de', '#ate']) $(id).oninput = desenharNotas;
  $('#limpar-filtros').onclick = () => { $('#busca').value = $('#de').value = $('#ate').value = $('#f-man').value = $('#f-sit').value = ''; desenharNotas(); };
  $('#cards').onclick = e => { const b = e.target.closest('[data-man]'); if (b) { $('#f-man').value = b.dataset.man; desenharNotas(); } };
  $('#lista').onclick = e => {
    const v = e.target.closest('[data-ver]'); if (v) return verNota(v.dataset.ver);
    const tr = e.target.closest('tr[data-id]');
    if (tr && !e.target.closest('input,button,a')) verNota(tr.dataset.id);
  };
  $('#lista').onchange = e => {
    if (e.target.id === 'sel-todas') { filtradasNf().forEach(n => e.target.checked ? selNf.add(n.id) : selNf.delete(n.id)); return desenharNotas(); }
    const c = e.target.closest('[data-sel]'); if (!c) return;
    c.checked ? selNf.add(c.dataset.sel) : selNf.delete(c.dataset.sel); desenharNotas();
  };
  $('#b-manifestar').onclick = () => marcarManifestado(true);
  $('#b-desmanifestar').onclick = () => marcarManifestado(false);
  $('#b-limpar').onclick = () => { selNf.clear(); desenharNotas(); };
  carregarNotas();
}

const contasDaNota = n => contas.filter(c => c.ativo && c.nota_chave === n.chave);
function filtradasNf() {
  const b = semAcento($('#busca').value).trim(), sit = $('#f-sit').value, man = $('#f-man').value, de = $('#de').value, ate = $('#ate').value;
  return notas.filter(n => (!sit || n.situacao === sit) && (!man || (man === 'sim') === n.manifestado)
    && (!de || (n.emissao || '').slice(0, 10) >= de) && (!ate || (n.emissao || '').slice(0, 10) <= ate)
    && (!b || semAcento([n.numero, n.emit_nome, n.emit_fantasia, n.emit_doc, n.chave, n.natureza, n.observacao, ...n.tags].join(' ')).includes(b)
      || (b.replace(/\D/g, '') && String(n.emit_doc || '').includes(b.replace(/\D/g, '')))));
}
const corSit = nome => situacoesNf.find(s => s.nome === nome)?.cor || '#64748b';
const marcaMan = n => n.manifestado ? '<span class="pill" style="--c:#16a34a">Manifestado</span>' : '<span class="pill" style="--c:#94a3b8">Não manifestado</span>';

function desenharNotas() {
  if (!$('#lista')) return;
  const s = $('#f-sit'), atual = s.value;
  s.innerHTML = '<option value="">Todas as situações</option>' + situacoesNf.map(x => `<option>${esc(x.nome)}</option>`).join('');
  s.value = situacoesNf.some(x => x.nome === atual) ? atual : '';
  const soma = l => l.reduce((a, n) => a + n.valor_total, 0), qtd = l => `${l.length} nota${l.length === 1 ? '' : 's'}`;
  const card = (nome, l, man) => `<button class="card" data-man="${man}"><div class="sub">${nome}</div><div class="value">${qtd(l)}</div><div class="sub">${brl(soma(l))}</div></button>`;
  const semMan = notas.filter(n => !n.manifestado);
  $('#cards').innerHTML = card('Todas as notas', notas, '') + card('Manifestadas', notas.filter(n => n.manifestado), 'sim')
    + card('Não manifestadas', semMan, 'nao') + card('Com contas a pagar', notas.filter(n => contasDaNota(n).length), '');
  const l = filtradasNf();
  for (const id of [...selNf]) if (!l.some(n => n.id === id)) selNf.delete(id);
  $('#total').textContent = `${qtd(l)} · ${brl(soma(l))}`;
  $('#limpar-filtros').hidden = !($('#busca').value || $('#f-sit').value || $('#f-man').value || $('#de').value || $('#ate').value);
  const editar = podeEditarNf();
  $('#lista').innerHTML = notasCarregadas !== true
    ? `<div class="vazio"><h2>${notasCarregadas === 'erro' ? 'Não foi possível carregar as notas' : 'Carregando notas…'}</h2></div>`
    : !l.length ? `<div class="vazio"><h2>${notas.length ? 'Nenhuma nota com estes filtros' : 'Nenhuma nota ainda'}</h2>${
        notas.length ? 'Mude a situação, as datas ou a busca.' : 'As notas entram pelo Controle NF (rotina de importação).'}</div>`
    : `<table class="t-notas"><thead><tr>${editar ? `<th class="c-sel"><input type="checkbox" id="sel-todas" aria-label="Selecionar todas" ${l.every(n => selNf.has(n.id)) ? 'checked' : ''}></th>` : ''}
        <th>Emissão</th><th>Nota</th><th>Fornecedor</th><th>Situação</th><th>Manifestação</th><th>Contas</th><th class="num">Valor</th><th></th></tr></thead><tbody>${l.map(n => {
      const cs = contasDaNota(n), pagas = cs.filter(c => c.pago_em).length;
      return `<tr data-id="${n.id}" class="${selNf.has(n.id) ? 'sel' : ''}">
        ${editar ? `<td class="c-sel"><input type="checkbox" data-sel="${n.id}" aria-label="Selecionar" ${selNf.has(n.id) ? 'checked' : ''}></td>` : ''}
        <td class="c-emis">${dataBr(n.emissao)}</td>
        <td class="c-doc">NF ${esc(n.numero)}${n.serie ? `<div class="sub">Série ${esc(n.serie)}</div>` : ''}</td>
        <td class="c-forn"><div class="strong">${esc(n.emit_nome || n.emit_fantasia)}</div><div class="sub">${esc(fmtDoc(n.emit_doc))}${n.natureza ? ' · ' + esc(n.natureza) : ''}</div>${
          n.tags.filter(t => t !== 'Manifestado').length ? `<div class="tags">${n.tags.filter(t => t !== 'Manifestado').map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}</td>
        <td class="c-sit"><span class="pill" style="--c:${esc(corSit(n.situacao))}">${esc(n.situacao)}</span></td>
        <td class="c-man">${marcaMan(n)}</td>
        <td class="c-contas">${cs.length ? `${cs.length} conta${cs.length === 1 ? '' : 's'}<div class="sub">${pagas} paga${pagas === 1 ? '' : 's'}</div>` : '<span class="sub">—</span>'}</td>
        <td class="c-valor num strong">${brl(n.valor_total)}</td>
        <td class="c-acao num"><button class="btn sm" data-ver="${n.id}">${editar ? 'Abrir' : 'Ver'}</button></td></tr>`;
    }).join('')}</tbody></table>`;
  const sl = l.filter(n => selNf.has(n.id));
  $('#bulk').hidden = !sl.length || !editar;
  $('#bulk-info').textContent = `${sl.length} selecionada${sl.length === 1 ? '' : 's'} · ${brl(soma(sl))}`;
}

async function gravarNota(id, dados) {
  const r = ok(await sb.from('contas_pagar_notas').update(dados).eq('id', id).select(COLS_NF));
  if (!r.length) throw new Error('O banco não aceitou a alteração. Seu usuário pode não ter a tela Notas fiscais liberada.');
  const i = notas.findIndex(n => n.id === id);
  notas[i] = {...r[0], valor_total: Number(r[0].valor_total), tags: r[0].tags || []};
}
async function marcarManifestado(sim) {
  const ids = [...selNf].filter(id => notas.find(n => n.id === id).manifestado !== sim);
  if (!ids.length) return avisar(sim ? 'As notas selecionadas já estão manifestadas.' : 'Nenhuma das notas selecionadas está manifestada.');
  const b = $(sim ? '#b-manifestar' : '#b-desmanifestar'); b.disabled = true;
  try {
    for (const id of ids) {
      const n = notas.find(x => x.id === id);
      await gravarNota(id, {tags: sim ? [...n.tags, 'Manifestado'] : n.tags.filter(t => t !== 'Manifestado')});
    }
    selNf.clear();
    avisar(`${ids.length} nota${ids.length === 1 ? '' : 's'} ${sim ? 'marcada(s) como Manifestado' : 'sem a marca Manifestado'}.`);
  } catch (x) { falha(x); } finally { b.disabled = false; desenharNotas(); }
}

function verNota(id) {
  const n = notas.find(x => x.id === id); if (!n) return;
  const editar = podeEditarNf(), cs = contasDaNota(n), dis = editar ? '' : 'disabled';
  const linha = (r, v) => v ? `<div><div class="sub">${r}</div><div>${v}</div></div>` : '';
  const outrasTags = n.tags.filter(t => t !== 'Manifestado').join(', ');
  dlg.innerHTML = `<form class="f-nota">
    <div><div class="sub">NF ${esc(n.numero)}${n.serie ? ' · série ' + esc(n.serie) : ''} · emitida em ${dataBr(n.emissao)}</div><h2>${esc(n.emit_nome || n.emit_fantasia)}</h2>
      <div class="sub">${esc(fmtDoc(n.emit_doc))}${n.emit_municipio ? ` · ${esc(n.emit_municipio)}/${esc(n.emit_uf)}` : ''}</div></div>
    <div class="nf-resumo">
      ${linha('Valor da nota', `<span class="strong">${brl(n.valor_total)}</span>`)}
      ${linha('Natureza', esc(n.natureza))}
      ${linha('Pagamento', esc(n.pagamento_real || n.forma_pagamento || 'Não informado'))}
      ${linha('Chave de acesso', `<span class="chave">${esc(n.chave.replace(/(\d{4})(?=\d)/g, '$1 '))}</span>`)}
    </div>
    <label class="nf-man"><input type="checkbox" name="man" ${n.manifestado ? 'checked' : ''} ${dis}> <span><span class="strong">Manifestado</span><span class="sub"> · a nota já foi manifestada na Sefaz</span></span></label>
    <div class="grid2">
      <label class="campo">Situação<select class="input" name="situacao" ${dis}>${situacoesNf.map(s => `<option ${s.nome === n.situacao ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></label>
      <label class="campo">Contas a pagar<select class="input" name="incluir" ${dis}>
        <option value="" ${n.incluir_contas == null ? 'selected' : ''}>Seguir a regra</option><option value="1" ${n.incluir_contas === true ? 'selected' : ''}>Incluir</option><option value="0" ${n.incluir_contas === false ? 'selected' : ''}>Não incluir</option></select></label>
    </div>
    <label class="campo">Tags (separe por vírgula)<input class="input" name="tags" list="lista-tags" value="${esc(outrasTags)}" ${dis}></label>
    <label class="campo">Observação<textarea class="input" name="obs" rows="2" ${dis}>${esc(n.observacao)}</textarea></label>
    <details open><summary class="strong">Contas a pagar desta nota (${cs.length})</summary>${cs.length
      ? `<div class="lista-dia">${cs.sort((a, b) => a.parcela - b.parcela).map(c => itemConta(c, false)).join('')}</div>`
      : '<div class="sub">Nenhuma conta ligada a esta nota. Ela aparece aqui quando a nota é importada nas contas.</div>'}</details>
    <details><summary class="strong">Produtos (${n.itens.length})</summary><table class="mini"><thead><tr><th>Produto</th><th class="num">Qtd.</th><th class="num">Total</th></tr></thead><tbody>${
      n.itens.map(i => `<tr><td>${esc(i.descricao)}<div class="sub">${esc(i.codigo)}${i.ncm ? ' · NCM ' + esc(i.ncm) : ''}${i.cfop ? ' · CFOP ' + esc(i.cfop) : ''}</div></td><td class="num">${Number(i.quantidade || 0).toLocaleString('pt-BR')} ${esc(i.unidade)}</td><td class="num">${brl(i.valor_total)}</td></tr>`).join('')}</tbody></table></details>
    ${n.duplicatas.length ? `<details><summary class="strong">Parcelas da nota (${n.duplicatas.length})</summary><table class="mini"><tbody>${
      n.duplicatas.map(d => `<tr><td>${esc(d.numero)}</td><td>${dataBr(d.vencimento)}</td><td class="num">${brl(d.valor)}</td></tr>`).join('')}</tbody></table></details>` : ''}
    <details><summary class="strong">Impostos e totais</summary><div class="nf-resumo">
      ${linha('Produtos', brl(n.valor_produtos))}${linha('Desconto', brl(n.valor_desconto))}${linha('Frete', brl(n.valor_frete))}${linha('ICMS', brl(n.valor_icms))}${linha('IPI', brl(n.valor_ipi))}
      ${linha('Protocolo', esc(n.protocolo))}</div>${n.info_complementar ? `<div class="sub" style="white-space:pre-wrap;margin-top:8px">${esc(n.info_complementar)}</div>` : ''}</details>
    <div class="rodape">${danfes.has(n.chave) ? `<button type="button" class="btn" data-danfe="${esc(n.chave)}">Ver DANFE</button>` : ''}
      <button type="button" class="btn" data-fechar>${editar ? 'Cancelar' : 'Fechar'}</button>${editar ? '<button class="btn primary">Salvar</button>' : ''}</div></form>`;
  if (!editar) { dlg.querySelector('[data-fechar]').onclick = () => dlg.close(); dlg.querySelector('form').onsubmit = e => e.preventDefault(); if (!dlg.open) dlg.showModal(); return; }
  aoSalvar(async f => {
    const tags = [...new Set(f.tags.value.split(',').map(limparTag).filter(t => t && t !== 'Manifestado'))];
    if (f.man.checked) tags.push('Manifestado');
    await gravarNota(n.id, {situacao: f.situacao.value, tags, observacao: f.obs.value.trim(),
      incluir_contas: f.incluir.value === '' ? null : f.incluir.value === '1'});
    desenharNotas();
    return 'Nota atualizada.';
  }, false);
}
