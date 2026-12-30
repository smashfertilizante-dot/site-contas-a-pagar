// notas.js: tela Notas fiscais (o antigo Controle NF dentro do site). Quem garante as permissões é o banco (RLS).
// Usa: comum.js (login, contas, DANFEs guardados), nf-ler.js (XML, ZIP, notas.db) e nf-danfe.js (PDF).

const NF_COLS = ['id', 'chave', 'numero', 'serie', 'modelo', 'tipo', 'natureza', 'emissao',
  'emit_doc', 'emit_nome', 'emit_fantasia', 'emit_ie', 'emit_municipio', 'emit_uf', 'emit_endereco', 'emit_bairro', 'emit_cep', 'emit_fone',
  'dest_doc', 'dest_nome', 'dest_ie', 'dest_municipio', 'dest_uf',
  'valor_total', 'valor_produtos', 'valor_desconto', 'valor_frete', 'valor_seguro', 'valor_outros', 'valor_icms', 'valor_icms_st', 'valor_ipi', 'valor_pis', 'valor_cofins',
  'protocolo', 'situacao_sefaz', 'info_complementar', 'forma_pagamento', 'forma_origem', 'pix_chave', 'pagamento_real', 'incluir_contas',
  'itens', 'duplicatas', 'pagamentos', 'historico', 'situacao', 'tags', 'observacao', 'arquivo_nome', 'importado_em', 'atualizado_em', 'excluida_em', 'excluida_motivo'];
// No banco o histórico da nota se chama historico_controlenf (coluna que já existia).
const NF_SELECT = NF_COLS.map(c => c === 'historico' ? 'historico:historico_controlenf' : c).join(',');
const NF_FORMAS = ['PIX', 'Boleto', 'Cartão', 'Transferência', 'Dinheiro', 'Cheque', 'Débito automático', 'Sem pagamento', 'Outros'];
const NF_CORES = ['#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0891b2', '#475569'];
const NF_NAO_COBRA = /^\W*(dev|remessa|retorno|bonif|doa)/i; // devolução, remessa etc. não viram conta

let notas = [], nfSituacoes = [], nfTags = [], nfCarregado = false, nfAba = 'notas';
let nfOrdem = {col: 'emissao', desc: true}, nfContasIdx = new Map();
const nfSel = new Set();
const nfF = {q: '', situacao: '', tag: '', pag: '', site: '', tipo: '', de: '', ate: '', fornecedor: '', excluidas: false};
let nfPeriodo = '', nfMes = null;

const nfEdita = () => podeTela('notas') && podeFazer('lancar');
const nfEnvia = () => nfEdita() && podeFazer('importar');
const nfAgora = () => new Date().toISOString();
// O banco guarda a emissão com data e hora; a tela trabalha com o dia no fuso de Brasília.
const nfDia = v => v && v.length > 10 ? new Date(v).toLocaleDateString('en-CA', {timeZone: 'America/Sao_Paulo'}) : v || '';
// Do XML ou do notas.db para o banco: só a data vira meio-dia e hora sem fuso vale Brasília, para o dia não mudar.
const nfInstante = v => !v ? null : v.length === 10 ? `${v}T12:00:00-03:00` : /(Z|[+-]\d\d:?\d\d)$/.test(v) ? v : `${v.replace(' ', 'T')}-03:00`;
function nfParaBanco({historico, ...dados}) {
  if (historico) dados.historico_controlenf = historico;
  if ('emissao' in dados) dados.emissao = nfInstante(dados.emissao);
  return dados;
}
// Linha nova vai completa: num envio em lote, o que faltar numa das notas chegaria como nulo no banco.
function nfLinhaNova(nota) {
  const vazio = c => c.startsWith('valor_') ? 0 : ['itens', 'duplicatas', 'pagamentos', 'historico', 'tags'].includes(c) ? []
    : c === 'observacao' ? '' : c === 'situacao' ? nfPadrao() : ['importado_em', 'atualizado_em'].includes(c) ? nfAgora() : null;
  const cols = [...NF_COLS.filter(c => !['id', 'excluida_em', 'excluida_motivo'].includes(c)), 'xml'];
  return nfParaBanco(Object.fromEntries(cols.map(c => [c, nota[c] ?? vazio(c)])));
}
const nfAtivas = () => notas.filter(n => !n.excluida_em);
const nfQtd = (l, um = 'nota', varias = um + 's') => `${l.length} ${l.length === 1 ? um : varias}`;
const nfSoma = l => l.reduce((a, n) => a + n.valor_total, 0);
const nfChaveForn = n => n.emit_doc || n.emit_nome || '';
const nfDigitos = v => String(v || '').replace(/\D/g, '');
const nfSemZeros = v => nfDigitos(v).replace(/^0+/, '');
const nfSit = nome => nfSituacoes.find(s => s.nome === nome);
const nfPadrao = () => (nfSituacoes.find(s => s.padrao) || nfSituacoes[0])?.nome || 'Novo';
const nfCorTag = nome => nfTags.find(t => t.nome === nome)?.cor || '#475569';
const nfPill = (texto, cor) => `<span class="pill" style="--c:${esc(cor)}">${esc(texto)}</span>`;
const nfNormal = n => ({...n, emissao: nfDia(n.emissao), ...Object.fromEntries(NF_COLS.filter(c => c.startsWith('valor_')).map(c => [c, Number(n[c] || 0)])),
  tags: n.tags || [], itens: n.itens || [], duplicatas: n.duplicatas || [], pagamentos: n.pagamentos || [], historico: n.historico || [],
  observacao: n.observacao || '', situacao: n.situacao || ''});

// ---------------------------------------------------------------- carga
async function nfCarregar() {
  try {
    const todas = [];
    for (let i = 0; ; i += 500) {
      const p = ok(await sb.from('contas_pagar_notas').select(NF_SELECT).order('emissao', {ascending: false}).order('id').range(i, i + 499));
      todas.push(...p);
      if (p.length < 500) break;
    }
    const [s, t] = await Promise.all([sb.from('contas_pagar_nf_situacoes').select('*').order('ordem').then(ok), sb.from('contas_pagar_nf_tags').select('*').order('nome').then(ok)]);
    notas = todas.map(nfNormal); nfSituacoes = s; nfTags = t;
    nfCarregado = true;
  } catch (x) {
    nfCarregado = 'erro';
    falha(/contas_pagar_n/.test(x.message || '') ? new Error('A tela de notas ainda não foi ativada no banco.') : x);
  }
  desenharNotas();
}

// ---------------------------------------------------------------- ligação com o Contas a pagar (mesmo banco)
// Conta vinda da nota: pela chave. Conta lançada à mão: mesmo CNPJ e o número da nota no campo Documento.
function nfIndexarContas() {
  nfContasIdx = new Map();
  const por = (k, c) => (nfContasIdx.get(k) || nfContasIdx.set(k, []).get(k)).push(c);
  for (const c of contas) {
    if (!c.ativo) continue;
    if (c.nota_chave) por(c.nota_chave, c);
    else { const doc = nfDigitos(c.fornecedor_doc); if (doc) for (const x of new Set((c.documento || '').match(/\d+/g) || [])) por(`${doc}|${nfSemZeros(x)}`, c); }
  }
}
const nfContas = n => [...(nfContasIdx.get(n.chave) || []), ...(nfContasIdx.get(`${nfDigitos(n.emit_doc)}|${nfSemZeros(n.numero)}`) || [])]
  .sort((a, b) => a.parcela - b.parcela || (a.vencimento || '').localeCompare(b.vencimento || ''));
function nfSite(n) {
  const l = nfContas(n), pagas = l.filter(c => c.pago_em);
  return {total: l.length, pagas: pagas.length, pago_em: pagas.map(c => c.pago_em).sort().pop() || null,
    semComprovante: pagas.filter(c => !(c.anexos || []).some(a => a.tipo === 'comprovante')).length};
}
function nfSitePill(n) {
  const s = nfSite(n);
  if (!s.total) return '<span class="sub">—</span>';
  const aviso = s.semComprovante ? '<div class="sub">⚠ sem comprovante</div>' : '';
  return (s.pagas === s.total ? nfPill(`Paga ${dataBr(s.pago_em).slice(0, 5)}`, '#16a34a')
    : s.pagas ? nfPill(`Pagas ${s.pagas} de ${s.total}`, '#d97706') : nfPill('Em aberto', '#2563eb')) + aviso;
}
// Pagamento real: o marcado à mão; sem ele, a forma das contas já pagas; sem isso, o que a nota informa.
function nfReal(n) {
  if (n.pagamento_real) return n.pagamento_real;
  const formas = new Set(nfContas(n).filter(c => c.pago_em && c.forma_pagamento && c.forma_pagamento !== 'Sem pagamento')
    .map(c => NF_FORMAS.includes(c.forma_pagamento) ? c.forma_pagamento : 'Outros'));
  return NF_FORMAS.filter(f => formas.has(f)).join(' + ');
}
const nfEfetivo = n => nfReal(n) || n.forma_pagamento || '';
function nfChips(n) {
  const real = nfReal(n), v = real || n.forma_pagamento;
  if (!v) return '<span class="sub">—</span>';
  return v.split(' + ').map(f => `<span class="tag">${esc(f)}${real ? ' ✓' : n.forma_origem === 'texto' ? ' ?' : ''}</span>`).join(' ');
}

// ---------------------------------------------------------------- gravação
async function nfGravar(n, dados, historico = []) {
  if (historico.length) dados.historico = [...n.historico, ...historico.map(descricao => ({data: nfAgora(), descricao}))];
  dados.atualizado_em = nfAgora();
  const r = ok(await sb.from('contas_pagar_notas').update(nfParaBanco(dados)).eq('id', n.id).select(NF_SELECT));
  if (!r.length) throw new Error('O banco não aceitou a alteração. Seu usuário pode só ter permissão de consulta.');
  return Object.assign(n, nfNormal(r[0]));
}
const nfMudarSituacao = (n, nova) => n.situacao !== nova && nfGravar(n, {situacao: nova}, [`Status alterado de “${n.situacao}” para “${nova}”`]);
const nfMudarReal = (n, formas) => {
  const novo = NF_FORMAS.filter(f => formas.includes(f)).join(' + '), antigo = n.pagamento_real || '';
  return novo !== antigo && nfGravar(n, {pagamento_real: novo}, [`Pagamento real alterado de “${antigo || 'não definido'}” para “${novo || 'não definido'}”`]);
};
// Devolve o nome da tag como está guardado (sem diferenciar maiúsculas), criando se preciso.
async function nfObterTag(texto) {
  const nome = limparTag(texto);
  if (!nome) return null;
  const achada = nfTags.find(t => t.nome.toLowerCase() === nome.toLowerCase());
  if (achada) return achada.nome;
  const nova = {nome, cor: NF_CORES[nfTags.length % NF_CORES.length]};
  ok(await sb.from('contas_pagar_nf_tags').insert(nova));
  nfTags.push(nova);
  return nome;
}
const nfAddTag = (n, nome) => !n.tags.includes(nome) && nfGravar(n, {tags: [...n.tags, nome]}, [`Tag “${nome}” adicionada`]);
const nfTirarTag = (n, nome) => n.tags.includes(nome) && nfGravar(n, {tags: n.tags.filter(t => t !== nome)}, [`Tag “${nome}” removida`]);

async function nfExcluir(lista) {
  const motivo = await pedirJustificativa(`Excluir ${nfQtd(lista)}`, 'A nota sai da lista, mas pode ser restaurada em “Ver excluídas”. As contas já lançadas não mudam.');
  if (!motivo) return false;
  for (const n of lista) await nfGravar(n, {excluida_em: nfAgora(), excluida_motivo: `${motivo} (por ${usuario})`}, [`Nota excluída por ${usuario}: ${motivo}`]);
  avisar(`${nfQtd(lista, 'nota excluída', 'notas excluídas')}.`);
  return true;
}
const nfRestaurar = async lista => {
  for (const n of lista) await nfGravar(n, {excluida_em: null, excluida_motivo: null}, [`Nota restaurada por ${usuario}`]);
  avisar(`${nfQtd(lista, 'nota restaurada', 'notas restauradas')}.`);
};

// ---------------------------------------------------------------- DANFE e XML
function nfBaixar(dados, nome, tipo) {
  const url = URL.createObjectURL(new Blob([dados], {type: tipo}));
  const a = Object.assign(document.createElement('a'), {href: url, download: nome});
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const nfNomeDanfe = n => `DANFE ${n.numero}-${n.serie} ${String(n.emit_fantasia || n.emit_nome || '').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60)}.pdf`;
async function nfXmls(lista) {
  const mapa = new Map(), ids = lista.map(n => n.id);
  for (let i = 0; i < ids.length; i += 50) for (const r of ok(await sb.from('contas_pagar_notas').select('id,xml').in('id', ids.slice(i, i + 50)))) mapa.set(r.id, r.xml);
  return mapa;
}
async function nfAbrirDanfe(n) {
  const janela = window.open('', '_blank'); // abre já no clique, senão o navegador bloqueia
  try {
    const xml = (await nfXmls([n])).get(n.id);
    if (!xml) { janela?.close(); if (danfes.has(n.chave)) return verDanfe(n.chave); throw new Error('Esta nota está sem o XML. Importe o XML dela de novo.'); }
    const url = URL.createObjectURL(new Blob([nfDanfe(xml)], {type: 'application/pdf'}));
    if (janela) janela.location = url; else nfBaixar(nfDanfe(xml), nfNomeDanfe(n), 'application/pdf');
  } catch (x) { janela?.close(); falha(x); }
}
async function nfSalvarDanfe(n) {
  const xml = (await nfXmls([n])).get(n.id);
  if (!xml) throw new Error('Esta nota está sem o XML. Importe o XML dela de novo.');
  nfBaixar(nfDanfe(xml), nfNomeDanfe(n), 'application/pdf');
}
async function nfSalvarXml(n) {
  const xml = (await nfXmls([n])).get(n.id);
  if (!xml) throw new Error('Esta nota está sem o XML. Importe o XML dela de novo.');
  nfBaixar(xml, `${n.chave}-nfe.xml`, 'application/xml');
}
// ZIP sem compactação, para baixar vários DANFEs de uma vez.
function nfZip(arquivos) {
  const tabela = Array.from({length: 256}, (_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = d => { let c = 0xffffffff; for (const b of d) c = tabela[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const le = (...campos) => { const s = []; for (const [v, n] of campos) for (let i = 0; i < n; i++) s.push((v >>> (8 * i)) & 255); return new Uint8Array(s); };
  const partes = [], indice = [];
  let pos = 0;
  for (const {nome, dados} of arquivos) {
    const nb = new TextEncoder().encode(nome), c = crc(dados), comum = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [c, 4], [dados.length, 4], [dados.length, 4], [nb.length, 2], [0, 2]];
    const local = le([0x04034b50, 4], ...comum);
    indice.push(le([0x02014b50, 4], [20, 2], ...comum, [0, 2], [0, 2], [0, 2], [0, 4], [pos, 4]), nb);
    partes.push(local, nb, dados);
    pos += local.length + nb.length + dados.length;
  }
  const tam = indice.reduce((a, p) => a + p.length, 0);
  return new Blob([...partes, ...indice, le([0x06054b50, 4], [0, 2], [0, 2], [arquivos.length, 2], [arquivos.length, 2], [tam, 4], [pos, 4], [0, 2])], {type: 'application/zip'});
}
async function nfDanfesZip(lista) {
  const xmls = await nfXmls(lista), usados = new Set(), arquivos = [], sem = [];
  for (const n of lista) {
    try {
      let nome = nfNomeDanfe(n); if (usados.has(nome)) nome = nome.replace(/\.pdf$/, ` ${n.chave.slice(-8)}.pdf`); usados.add(nome);
      arquivos.push({nome, dados: nfDanfe(xmls.get(n.id) || '')});
    } catch { sem.push(n.numero); }
  }
  if (arquivos.length) nfBaixar(nfZip(arquivos), `DANFEs ${hoje()}.zip`, 'application/zip');
  avisar(`${nfQtd(arquivos, 'DANFE gerado', 'DANFEs gerados')}.${sem.length ? ` Sem XML legível: nota(s) ${sem.join(', ')}.` : ''}`, !arquivos.length);
}

// ---------------------------------------------------------------- importar XML / ZIP
async function nfInserir(dados) {
  const r = await sb.from('contas_pagar_notas').insert([].concat(dados).map(nfLinhaNova)).select(NF_SELECT);
  if (r.error) throw r.error;
  notas.push(...r.data.map(nfNormal));
}
async function nfImportarUm(nome, bytes) {
  const xml = nfTextoXml(bytes).replace(/^\uFEFF/, '');
  const nota = nfLerXml(xml);
  const antiga = notas.find(n => n.chave === nota.chave);
  if (antiga) {
    const dados = {}, hist = [];
    if (antiga.excluida_em) { Object.assign(dados, {excluida_em: null, excluida_motivo: null}); hist.push(`Nota restaurada ao importar “${nome}”`); }
    if (!(await nfXmls([antiga])).get(antiga.id)) { Object.assign(dados, nota, {xml}); hist.push(`XML anexado pelo arquivo “${nome}”`); }
    if (hist.length) await nfGravar(antiga, dados, hist);
    return {arquivo: nome, resultado: hist.length ? 'atualizada' : 'duplicada', mensagem: hist.length ? hist[0] : 'Esta nota já estava cadastrada.'};
  }
  const situacao = nfPadrao();
  await nfInserir({...nota, xml, situacao, arquivo_nome: nome, importado_em: nfAgora(), atualizado_em: nfAgora(),
    historico: [{data: nfAgora(), descricao: `Nota importada do arquivo “${nome}” no status “${situacao}”`}]});
  return {arquivo: nome, resultado: 'nova', mensagem: 'Nota adicionada.'};
}
async function nfImportar(arquivos) {
  if (!nfEdita()) return avisar('Seu usuário só pode consultar as notas.', true);
  const b = $('#nf-importar'), res = [];
  b.disabled = true;
  try {
    for (const arq of arquivos) {
      let itens;
      try {
        const bytes = new Uint8Array(await arq.arrayBuffer());
        if (/\.zip$/i.test(arq.name)) {
          itens = (await nfLerZip(bytes)).map(z => ({...z, nome: `${arq.name} › ${z.nome}`}));
          if (!itens.length) throw new Error('O ZIP não contém arquivos XML.');
        } else if (/\.xml$/i.test(arq.name)) itens = [{nome: arq.name, dados: bytes}];
        else throw new Error('Envie arquivos .xml ou .zip.');
      } catch (x) { res.push({arquivo: arq.name, resultado: 'erro', mensagem: x.message}); continue; }
      for (const [i, it] of itens.entries()) {
        b.textContent = `Importando ${i + 1}/${itens.length}…`;
        try {
          if (it.erro) throw new Error(it.erro);
          res.push(await nfImportarUm(it.nome, it.dados));
        } catch (x) { res.push({arquivo: it.nome, resultado: x.code === '23505' ? 'duplicada' : 'erro', mensagem: x.code === '23505' ? 'Esta nota já estava cadastrada.' : x.message}); }
      }
    }
  } finally { b.disabled = false; b.textContent = 'Importar XML / ZIP'; }
  desenharNotas();
  const conta = r => res.filter(x => x.resultado === r).length;
  dlg.innerHTML = `<form><h2>Importação concluída</h2>
    <div class="sub">${conta('nova')} nova(s) · ${conta('atualizada')} atualizada(s) · ${conta('duplicada')} já cadastrada(s) · ${conta('erro')} com erro</div>
    <div class="nf-rolagem"><table class="mini"><tbody>${res.map(r => `<tr><td>${esc(r.arquivo)}</td><td class="${r.resultado === 'erro' ? 'erro' : 'sub'}">${esc(r.mensagem)}</td></tr>`).join('')}</tbody></table></div>
    <div class="rodape"><button type="button" class="btn primary" data-fechar>Fechar</button></div></form>`;
  nfModal();
}
function nfModal(larga = false) {
  dlg.classList.toggle('nf-larga', larga);
  dlg.querySelectorAll('[data-fechar]').forEach(b => b.onclick = () => dlg.close());
  const f = dlg.querySelector('form'); if (f) f.onsubmit = e => e.preventDefault();
  if (!dlg.open) dlg.showModal();
}

// ---------------------------------------------------------------- trazer o notas.db do Controle NF
// Nunca passa por cima do que foi feito no site: nota que já existe só recebe o que está faltando.
function nfComplemento(site, velha, semXml) {
  const d = {};
  if (semXml && velha.xml) d.xml = velha.xml;
  const tags = [...new Set([...site.tags, ...velha.tags])];
  if (tags.length > site.tags.length) d.tags = tags;
  if (!site.observacao && velha.observacao) d.observacao = velha.observacao;
  if (!site.pagamento_real && velha.pagamento_real) d.pagamento_real = velha.pagamento_real;
  if (site.incluir_contas == null && velha.incluir_contas != null) d.incluir_contas = velha.incluir_contas;
  if (site.situacao === nfPadrao() && velha.situacao !== site.situacao && !site.historico.some(h => h.descricao.startsWith('Status alterado'))) d.situacao = velha.situacao;
  const tem = new Set(site.historico.map(h => h.data + h.descricao)), novos = velha.historico.filter(h => !tem.has(h.data + h.descricao));
  if (novos.length) d.historico = [...novos, ...site.historico];
  return d;
}
async function nfGravarControle(dados, progresso) {
  const cor = (c, padrao) => /^#[0-9a-f]{6}$/i.test(c) ? c : padrao; // o banco só aceita #rrggbb
  // Situações e tags que já estão no site ficam como estão (nome, cor, ordem e padrão): só entra o que falta.
  const sitNomes = new Map();
  let ordem = Math.max(0, ...nfSituacoes.map(s => s.ordem));
  for (const s of dados.situacoes) {
    const nome = String(s.nome || '').trim().slice(0, 40).trim();
    if (!nome) continue;
    let atual = nfSituacoes.find(x => x.nome.toLowerCase() === nome.toLowerCase());
    if (!atual) {
      atual = {nome, cor: cor(s.cor, '#64748b'), ordem: ++ordem, padrao: false};
      ok(await sb.from('contas_pagar_nf_situacoes').insert(atual));
      nfSituacoes.push(atual);
    }
    sitNomes.set(s.nome, atual.nome);
  }
  const nomes = new Map();
  for (const t of dados.tags) {
    const nome = limparTag(t.nome);
    if (!nome) continue;
    let atual = nfTags.find(x => x.nome.toLowerCase() === nome.toLowerCase());
    if (!atual) { atual = {nome, cor: cor(t.cor, '#475569')}; ok(await sb.from('contas_pagar_nf_tags').insert(atual)); nfTags.push(atual); }
    nomes.set(t.nome, atual.nome);
  }
  const limpar = v => Object.fromEntries(Object.entries(v).filter(([k]) => k === 'xml' || (NF_COLS.includes(k) && k !== 'id')));
  const velhas = dados.notas.filter(n => /^\d{44}$/.test(n.chave)).map(n => ({...limpar(n),
    situacao: sitNomes.get(n.situacao) || nfPadrao(), tags: n.tags.map(t => nomes.get(t)).filter(Boolean)}));
  const porChave = new Map(notas.map(n => [n.chave, n]));
  const novas = velhas.filter(n => !porChave.has(n.chave)), repetidas = velhas.filter(n => porChave.has(n.chave));
  for (let i = 0; i < novas.length; i += 20) {
    progresso(`Trazendo notas ${i}/${velhas.length}…`);
    await nfInserir(novas.slice(i, i + 20));
  }
  const xmls = await nfXmls(repetidas.map(n => porChave.get(n.chave)));
  let completadas = 0;
  for (const [i, velha] of repetidas.entries()) {
    progresso(`Conferindo notas que já estavam no site ${i + 1}/${repetidas.length}…`);
    const site = porChave.get(velha.chave), d = nfComplemento(site, velha, !xmls.get(site.id));
    if (Object.keys(d).length) { await nfGravar(site, d); completadas++; }
  }
  return {novas: novas.length, completadas, iguais: repetidas.length - completadas, puladas: dados.notas.length - velhas.length};
}
async function nfTrazerControle(arq) {
  let dados;
  try { dados = nfLerControle(new Uint8Array(await arq.arrayBuffer())); } catch (x) { return falha(x); }
  dlg.innerHTML = `<form><h2>Trazer dados do Controle NF</h2>
    <div>O arquivo tem <b>${nfQtd(dados.notas)}</b> (${brl(dados.notas.reduce((a, n) => a + (n.valor_total || 0), 0))}), ${nfQtd(dados.situacoes, 'situação', 'situações')} e ${nfQtd(dados.tags, 'tag')}.</div>
    <div class="sub">Nota que já está no site não é sobrescrita: só recebe o que estiver faltando. Pode repetir a importação sem duplicar.</div>
    <div class="sub" id="nf-progresso"></div>
    <div class="rodape"><button type="button" class="btn" data-fechar>Cancelar</button><button type="button" class="btn primary" id="nf-confirmar">Importar</button></div></form>`;
  nfModal();
  const b = $('#nf-confirmar');
  b.onclick = async () => {
    b.disabled = true; dlg.oncancel = e => e.preventDefault(); $('#dialogo [data-fechar]').disabled = true;
    try {
      const r = await nfGravarControle(dados, t => $('#nf-progresso').textContent = t);
      dlg.close();
      avisar(`${r.novas} nota(s) trazida(s), ${r.completadas} completada(s), ${r.iguais} já igual(is).${r.puladas ? ` ${r.puladas} sem chave válida ficaram de fora.` : ''}`);
    } catch (x) { dlg.close(); falha(x); }
    finally { dlg.oncancel = null; nfCarregar(); }
  };
}

// ---------------------------------------------------------------- filtros e lista
function nfFiltradas() {
  const b = semAcento(nfF.q).trim(), dig = b.replace(/[.\-\/\s]/g, ''), soDigitos = /^\d+$/.test(dig);
  const l = notas.filter(n => {
    if (!!n.excluida_em !== nfF.excluidas) return false;
    if (nfF.situacao && n.situacao !== nfF.situacao) return false;
    if (nfF.tag === '-' ? n.tags.length : nfF.tag && !n.tags.includes(nfF.tag)) return false;
    if (nfF.pag === 'nenhuma' ? nfEfetivo(n) : nfF.pag && !nfEfetivo(n).split(' + ').includes(nfF.pag)) return false;
    if (nfF.tipo && n.tipo !== nfF.tipo) return false;
    const dia = (n.emissao || '').slice(0, 10);
    if (nfF.de && dia < nfF.de || nfF.ate && dia > nfF.ate) return false;
    if (nfF.fornecedor && nfChaveForn(n) !== nfF.fornecedor) return false;
    if (nfF.site) {
      const s = nfSite(n);
      if (!({sem_comprovante: s.semComprovante, paga: s.total && s.pagas === s.total, aberta: s.total > s.pagas, fora: !s.total}[nfF.site])) return false;
    }
    if (!b) return true;
    return semAcento([n.emit_nome, n.emit_fantasia, n.dest_nome, n.natureza, n.observacao, ...n.tags].join(' ')).includes(b)
      || soDigitos && (nfSemZeros(n.numero) === nfSemZeros(dig) || n.chave.includes(dig) || nfDigitos(n.emit_doc).includes(dig) || nfDigitos(n.dest_doc).includes(dig));
  });
  const v = {numero: n => Number(n.numero) || 0, emissao: n => n.emissao || '', emit: n => semAcento(n.emit_fantasia || n.emit_nome),
    situacao: n => nfSit(n.situacao)?.ordem ?? 999, valor: n => n.valor_total, importado: n => n.importado_em || ''}[nfOrdem.col];
  return l.sort((a, b2) => (v(a) > v(b2) ? 1 : v(a) < v(b2) ? -1 : (Number(a.numero) || 0) - (Number(b2.numero) || 0) || String(a.id).localeCompare(String(b2.id))) * (nfOrdem.desc ? -1 : 1));
}
const nfOpcoes = (lista, atual, vazio) => `<option value="">${vazio}</option>` + lista.map(([v, r]) => `<option value="${esc(v)}" ${v === atual ? 'selected' : ''}>${esc(r)}</option>`).join('');
const nfTodasTags = () => [...new Set([...nfTags.map(t => t.nome), ...notas.flatMap(n => n.tags)])].sort((a, b) => a.localeCompare(b, 'pt-BR'));

function nfDesenharLista() {
  const l = nfFiltradas(), edita = nfEdita(), ativas = nfAtivas();
  for (const id of [...nfSel]) if (!l.some(n => n.id === id)) nfSel.delete(id);
  const card = (nome, lista, sit, cor) => `<button type="button" class="card nf-card ${nfF.situacao === sit ? 'ligado' : ''}" data-nf-sit="${esc(sit)}"${cor ? ` style="--c:${esc(cor)}"` : ''}>
    <div class="sub">${esc(nome)}</div><div class="value">${nfQtd(lista)}</div><div class="sub">${brl(nfSoma(lista))}</div></button>`;
  $('#nf-cards').innerHTML = card('Todas as notas', ativas, '') + nfSituacoes.map(s => card(s.nome, ativas.filter(n => n.situacao === s.nome), s.nome, s.cor)).join('');
  const forn = new Map(ativas.map(n => [nfChaveForn(n), n.emit_fantasia || n.emit_nome]));
  const selects = {
    'nf-f-situacao': [nfSituacoes.map(s => [s.nome, s.nome]), nfF.situacao, 'Todas as situações'],
    'nf-f-tag': [[['-', 'Sem tag'], ...nfTodasTags().map(t => [t, t])], nfF.tag, 'Todas as tags'],
    'nf-f-pag': [[['nenhuma', 'Não informado'], ...[...new Set([...NF_FORMAS, ...ativas.flatMap(n => nfEfetivo(n).split(' + ').filter(Boolean))])].map(f => [f, f])], nfF.pag, 'Qualquer pagamento'],
    'nf-f-site': [[['aberta', 'Em aberto no contas'], ['paga', 'Pagas'], ['sem_comprovante', 'Pagas sem comprovante'], ['fora', 'Fora do contas a pagar']], nfF.site, 'Contas a pagar: todas'],
    'nf-f-tipo': [[['Saída', 'Saída (de fornecedor)'], ['Entrada', 'Entrada']], nfF.tipo, 'Entrada e saída'],
    'nf-f-fornecedor': [[...forn].sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'pt-BR')), nfF.fornecedor, 'Todos os fornecedores'],
  };
  for (const [id, [ops, atual, vazio]] of Object.entries(selects)) $('#' + id).innerHTML = nfOpcoes(ops, atual, vazio);
  $('#nf-total').textContent = `${nfQtd(l)} · ${brl(nfSoma(l))}`;
  $('#nf-limpar').hidden = !Object.values(nfF).some(Boolean);
  $('#nf-excluidas').textContent = nfF.excluidas ? 'Voltar para as notas' : `Ver excluídas (${notas.length - ativas.length})`;
  const th = (col, rotulo, cls = '') => `<th class="${cls}"><button type="button" class="nf-ord" data-nf-ord="${col}">${rotulo}${nfOrdem.col === col ? nfOrdem.desc ? ' ↓' : ' ↑' : ''}</button></th>`;
  $('#nf-lista').innerHTML = !l.length
    ? `<div class="vazio"><h2>${nfAtivas().length ? 'Nenhuma nota com estes filtros' : nfF.excluidas ? 'Nenhuma nota excluída' : 'Nenhuma nota ainda'}</h2>${
      notas.length ? 'Mude os filtros ou a busca.' : edita ? 'Arraste aqui os XML ou ZIP, ou use “Importar XML / ZIP”.' : 'As notas aparecem aqui depois de importadas.'}</div>`
    : `<div class="nf-rolagem-x"><table class="t-notas"><thead><tr>${edita ? `<th class="c-sel"><input type="checkbox" id="nf-todas" aria-label="Selecionar todas" ${l.every(n => nfSel.has(n.id)) ? 'checked' : ''}></th>` : ''}
      ${th('situacao', 'Situação')}${th('numero', 'Nota')}${th('emissao', 'Emissão')}${th('emit', 'Emitente')}<th>Pagamento</th><th>No contas</th>${th('valor', 'Valor', 'num')}${th('importado', 'Importada')}</tr></thead><tbody>${l.map(n => `
      <tr data-nf="${n.id}" class="${nfSel.has(n.id) ? 'sel' : ''}">
        ${edita ? `<td class="c-sel"><input type="checkbox" data-nf-sel="${n.id}" aria-label="Selecionar" ${nfSel.has(n.id) ? 'checked' : ''}></td>` : ''}
        <td class="c-sit">${nfPill(n.situacao, nfSit(n.situacao)?.cor || '#64748b')}</td>
        <td class="c-doc"><button type="button" class="nf-abrir">NF ${esc(n.numero)}</button>${n.observacao ? ' <span title="Tem observação">📝</span>' : ''}<div class="sub">Série ${esc(n.serie)}</div></td>
        <td class="c-emis">${dataBr(n.emissao)}</td>
        <td class="c-forn"><div class="strong">${esc(n.emit_fantasia || n.emit_nome)}</div><div class="sub">${esc(fmtDoc(n.emit_doc))}</div>${
          n.tags.length ? `<div class="tags">${n.tags.map(t => `<span class="tag" style="border-color:${esc(nfCorTag(t))}">${esc(t)}</span>`).join('')}</div>` : ''}</td>
        <td class="c-pag">${nfChips(n)}</td>
        <td class="c-contas">${nfSitePill(n)}</td>
        <td class="c-valor num strong">${brl(n.valor_total)}</td>
        <td class="c-imp sub">${n.importado_em ? new Date(n.importado_em).toLocaleDateString('pt-BR') : '—'}</td></tr>`).join('')}</tbody></table></div>`;
  const sl = l.filter(n => nfSel.has(n.id));
  $('#nf-bulk').hidden = !sl.length || !edita;
  $('#nf-bulk-info').textContent = `${nfQtd(sl, 'selecionada')} · ${brl(nfSoma(sl))}`;
  $('#nf-b-situacao').innerHTML = nfOpcoes(nfSituacoes.map(s => [s.nome, s.nome]), '', 'Mover para…');
  $('#nf-b-tirar').innerHTML = nfOpcoes([...new Set(sl.flatMap(n => n.tags))].map(t => [t, t]), '', 'Tirar tag…');
  $('#nf-b-excluir').hidden = nfF.excluidas; $('#nf-b-restaurar').hidden = !nfF.excluidas;
}
async function nfLote(botao, acao) {
  const sl = notas.filter(n => nfSel.has(n.id));
  if (!sl.length) return;
  botao.disabled = true;
  try { await acao(sl); } catch (x) { falha(x); }
  finally { botao.disabled = false; desenharNotas(); }
}

// ---------------------------------------------------------------- detalhes da nota
function verNota(id) {
  const n = notas.find(x => String(x.id) === String(id));
  if (!n) return;
  const edita = nfEdita(), dis = edita ? '' : 'disabled', cs = nfContas(n);
  const info = (r, v, cls = '') => v ? `<div class="${cls}"><dt>${r}</dt><dd>${v}</dd></div>` : '';
  const bloco = (titulo, corpo, aberto = false) => `<details ${aberto ? 'open' : ''} data-bloco="${titulo.split(' (')[0]}"><summary class="strong">${titulo}</summary>${corpo}</details>`;
  const marcadas = (nfReal(n) || '').split(' + ').filter(Boolean);
  const abertos = new Set([...dlg.querySelectorAll('details[open][data-bloco]')].map(d => d.dataset.bloco)), rolagem = dlg.open && dlg.dataset.nota === String(n.id) ? dlg.scrollTop : 0;
  dlg.dataset.nota = n.id;
  dlg.innerHTML = `<form class="f-nota">
    <div><div class="sub">NF ${esc(n.numero)} · série ${esc(n.serie)} · emitida em ${dataBr(n.emissao)} · ${esc(n.tipo)}${n.excluida_em ? ' · <b>excluída</b>: ' + esc(n.excluida_motivo) : ''}</div>
      <h2>${esc(n.emit_nome || n.emit_fantasia)}</h2><div class="sub">${esc(fmtDoc(n.emit_doc))}${n.emit_municipio ? ` · ${esc(n.emit_municipio)}/${esc(n.emit_uf)}` : ''}</div></div>
    <dl class="grade">${info('Valor da nota', `<span class="strong">${brl(n.valor_total)}</span>`)}${info('Natureza', esc(n.natureza))}${info('Sefaz', esc(n.situacao_sefaz))}${info('Protocolo', esc(n.protocolo))}
      ${info('Chave de acesso', `<span class="nf-chave">${esc(n.chave.replace(/(\d{4})(?=\d)/g, '$1 '))}</span> <button type="button" class="btn sm ghost" data-copiar="${esc(n.chave)}">Copiar</button>`, 'largo')}</dl>
    <div class="grade">
      <label class="campo">Situação<select class="input" name="situacao" ${dis}>${nfSituacoes.map(s => `<option ${s.nome === n.situacao ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></label>
      <div class="campo">Tags<div class="tag-editor">${n.tags.map(t => `<span class="tag" style="border-color:${esc(nfCorTag(t))}">${esc(t)}${edita ? `<button type="button" data-tirar="${esc(t)}" aria-label="Tirar a tag ${esc(t)}">×</button>` : ''}</span>`).join('')}
        ${edita ? '<input name="tag" list="nf-lista-tags" placeholder="Nova tag + Enter" maxlength="40">' : ''}</div></div>
      <div class="campo largo">Pagamento real <span class="sub">${n.pagamento_real ? 'marcado à mão' : marcadas.length ? 'veio das contas pagas' : 'não definido'}</span>
        <div class="nf-formas">${NF_FORMAS.map(f => `<button type="button" class="btn sm ${marcadas.includes(f) ? 'primary' : ''}" data-forma="${f}" aria-pressed="${marcadas.includes(f)}" ${dis}>${f}</button>`).join('')}</div></div>
      <label class="campo largo">Observação<textarea class="input" name="obs" rows="3" ${dis}>${esc(n.observacao)}</textarea></label>
    </div>
    ${bloco(`Contas a pagar desta nota (${cs.length})`, cs.length ? `<div class="lista-dia">${cs.map(c => itemConta(c, false)).join('')}</div>
        <div class="sub">Toque na conta para pagar, anexar ou ver o comprovante.</div>`
      : `<div class="sub">Ainda não está no Contas a pagar.</div>${nfEnvia() && !n.excluida_em ? '<button type="button" class="btn sm" data-enviar>Enviar para o Contas a pagar</button>' : ''}`, true)}
    ${bloco('Forma de pagamento na nota', `<div>${n.pagamentos.map(p => `${esc(p.descricao)}${p.valor ? ` · ${brl(p.valor)}` : ''}${p.prazo ? ` · ${esc(p.prazo)}` : ''}`).join('<br>') || esc(n.forma_pagamento) || 'Não informada'}${
        n.forma_origem === 'texto' ? '<div class="sub">? Deduzido do texto das informações complementares.</div>' : ''}${
        n.pix_chave ? `<div>Chave PIX: <b>${esc(n.pix_chave)}</b> <button type="button" class="btn sm ghost" data-copiar="${esc(n.pix_chave)}">Copiar</button></div>` : ''}</div>`)}
    ${n.duplicatas.length ? bloco(`Parcelas da nota (${n.duplicatas.length})`, `<table class="mini"><tbody>${n.duplicatas.map(d => `<tr><td>${esc(d.numero)}</td><td>${dataBr(d.vencimento)}</td><td class="num">${brl(d.valor)}</td></tr>`).join('')}</tbody></table>`) : ''}
    ${bloco(`Produtos (${n.itens.length})`, `<table class="mini"><thead><tr><th>Produto</th><th class="num">Qtd.</th><th class="num">Unit.</th><th class="num">Total</th></tr></thead><tbody>${n.itens.map(i => `<tr><td>${esc(i.descricao)}<div class="sub">${esc(i.codigo)}${i.ncm ? ' · NCM ' + esc(i.ncm) : ''}${i.cfop ? ' · CFOP ' + esc(i.cfop) : ''}</div></td>
        <td class="num">${Number(i.quantidade || 0).toLocaleString('pt-BR')} ${esc(i.unidade)}</td><td class="num">${brl(i.valor_unitario)}</td><td class="num">${brl(i.valor_total)}</td></tr>`).join('')}</tbody></table>`)}
    ${bloco('Emitente e destinatário', `<dl class="grade">${info('Emitente', esc(n.emit_nome), 'largo')}${info('Fantasia', esc(n.emit_fantasia))}${info('IE', esc(n.emit_ie))}
        ${info('Endereço', esc([n.emit_endereco, n.emit_bairro, n.emit_cep].filter(Boolean).join(' · ')), 'largo')}${info('Telefone', esc(dfFone(n.emit_fone)))}
        ${info('Destinatário', esc(n.dest_nome), 'largo')}${info('CNPJ / CPF', esc(fmtDoc(n.dest_doc)))}${info('IE', esc(n.dest_ie))}${info('Município', esc([n.dest_municipio, n.dest_uf].filter(Boolean).join('/')))}</dl>`)}
    ${bloco('Tributos e totais', `<dl class="grade">${[['Produtos', n.valor_produtos], ['Desconto', n.valor_desconto], ['Frete', n.valor_frete], ['Seguro', n.valor_seguro], ['Outras despesas', n.valor_outros],
        ['ICMS', n.valor_icms], ['ICMS ST', n.valor_icms_st], ['IPI', n.valor_ipi], ['PIS', n.valor_pis], ['COFINS', n.valor_cofins]].map(([r, v]) => info(r, brl(v))).join('')}</dl>`)}
    ${n.info_complementar ? bloco('Informações complementares', `<div class="sub nf-texto">${esc(n.info_complementar)}</div>`) : ''}
    ${bloco(`Histórico (${n.historico.length})`, `<table class="mini"><tbody>${[...n.historico].reverse().map(h => `<tr><td class="sub" style="white-space:nowrap">${new Date(h.data.replace(' ', 'T')).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'})}</td><td>${esc(h.descricao)}</td></tr>`).join('')}</tbody></table>`)}
    <div class="rodape">${edita ? `<span class="esq">${n.excluida_em ? '<button type="button" class="btn" data-restaurar>Restaurar</button>' : '<button type="button" class="btn danger" data-excluir>Excluir</button>'}</span>` : ''}
      <button type="button" class="btn" data-danfe-abrir>Abrir DANFE</button><button type="button" class="btn" data-danfe-salvar>Salvar DANFE</button><button type="button" class="btn" data-xml>Salvar XML</button>
      <button type="button" class="btn primary" data-fechar>Fechar</button></div></form>`;
  nfModal(true);
  for (const d of dlg.querySelectorAll('details[data-bloco]')) if (abertos.has(d.dataset.bloco)) d.open = true;
  dlg.scrollTop = rolagem;
  const f = dlg.querySelector('form');
  // Cada mudança grava na hora (como no Controle NF) e redesenha a janela e a lista.
  const fazer = async acao => { try { await acao(); } catch (x) { falha(x); } desenharNotas(); if (dlg.open && f.isConnected) verNota(n.id); };
  f.situacao.onchange = () => fazer(() => nfMudarSituacao(n, f.situacao.value));
  f.obs.onchange = () => fazer(() => nfGravar(n, {observacao: f.obs.value.trim()}, ['Observação atualizada']));
  if (f.tag) f.tag.onkeydown = e => { if (e.key !== 'Enter') return; e.preventDefault(); const t = f.tag.value; fazer(async () => { const nome = await nfObterTag(t); if (nome) await nfAddTag(n, nome); }); };
  f.onclick = e => {
    const b = e.target.closest('button, [data-abrir]');
    if (!b) return;
    if (b.dataset.copiar) return navigator.clipboard.writeText(b.dataset.copiar).then(() => avisar('Copiado.'), () => avisar('Não foi possível copiar.', true));
    if (b.dataset.tirar) return fazer(() => nfTirarTag(n, b.dataset.tirar));
    if (b.dataset.forma) {
      const x = b.dataset.forma;
      const novo = marcadas.includes(x) ? marcadas.filter(m => m !== x) : x === 'Sem pagamento' ? [x] : [...marcadas.filter(m => m !== 'Sem pagamento'), x];
      return fazer(() => nfMudarReal(n, novo));
    }
    if ('excluir' in b.dataset) return nfExcluir([n]).then(sim => { if (sim) { dlg.close(); desenharNotas(); } }, falha);
    if ('restaurar' in b.dataset) return fazer(() => nfRestaurar([n]));
    if ('danfeAbrir' in b.dataset) return nfAbrirDanfe(n);
    if ('danfeSalvar' in b.dataset) return nfSalvarDanfe(n).catch(falha);
    if ('xml' in b.dataset) return nfSalvarXml(n).catch(falha);
    if ('enviar' in b.dataset) { b.disabled = true; return fazer(() => nfEnviar(nfParcelas([n]).filter(p => !p.fora), t => b.textContent = t)); }
    if (b.dataset.abrir && !e.target.closest('[data-danfe]')) { dlg.classList.remove('nf-larga'); abrir(contas.find(c => String(c.id) === b.dataset.abrir)); }
  };
}

// ---------------------------------------------------------------- fornecedores
function nfFornecedores() {
  const campos = ['emit_doc', 'emit_nome', 'emit_fantasia', 'emit_ie', 'emit_endereco', 'emit_bairro', 'emit_cep', 'emit_municipio', 'emit_uf', 'emit_fone', 'pix_chave'];
  const formas = t => [...new Set((t || '').split(' + ').filter(Boolean).map(f => NF_FORMAS.includes(f) ? f : 'Outros'))].sort().join();
  const mapa = new Map();
  for (const n of nfAtivas().sort((a, b) => (b.emissao || '').localeCompare(a.emissao || ''))) {
    const k = nfChaveForn(n);
    const f = mapa.get(k) || mapa.set(k, {chave: k, qtd: 0, total: 0, ultima: n.emissao, pagamentos: {}, conferidas: 0, certas: 0}).get(k);
    f.qtd++; f.total += n.valor_total;
    const real = nfReal(n);
    if (real) { f.conferidas++; if (formas(n.forma_pagamento) === formas(real)) f.certas++; }
    for (const c of campos) f[c] = f[c] || n[c] || '';
    for (const x of nfEfetivo(n).split(' + ').filter(Boolean)) f.pagamentos[x] = (f.pagamentos[x] || 0) + 1;
  }
  return [...mapa.values()].sort((a, b) => b.total - a.total);
}
function nfDesenharFornecedores() {
  const b = semAcento($('#nf-q-forn')?.value || '');
  if (!$('#nf-q-forn')) $('#nf-conteudo').innerHTML = `<section class="painel"><div class="filtros"><input class="input" id="nf-q-forn" type="search" placeholder="Buscar fornecedor, CNPJ ou cidade…" aria-label="Buscar fornecedor"><span class="sub" id="nf-total-forn"></span></div><div id="nf-forn"></div></section>`;
  $('#nf-q-forn').oninput = nfDesenharFornecedores;
  const l = nfFornecedores().filter(f => !b || semAcento([f.emit_nome, f.emit_fantasia, f.emit_doc, f.emit_municipio].join(' ')).includes(b));
  $('#nf-total-forn').textContent = nfQtd(l, 'fornecedor', 'fornecedores');
  $('#nf-forn').innerHTML = !l.length ? '<div class="vazio"><h2>Nenhum fornecedor</h2></div>'
    : `<div class="nf-rolagem-x"><table class="t-forn"><thead><tr><th>Fornecedor</th><th>Cidade</th><th class="num">Notas</th><th class="num">Total</th><th>Última</th><th>Como paga</th><th class="num">Nota acerta</th></tr></thead><tbody>${l.map(f => `
      <tr data-forn="${esc(f.chave)}"><td><button type="button" class="nf-abrir">${esc(f.emit_fantasia || f.emit_nome)}</button><div class="sub">${esc(fmtDoc(f.emit_doc))}</div></td>
      <td>${esc([f.emit_municipio, f.emit_uf].filter(Boolean).join('/'))}</td><td class="num">${f.qtd}</td><td class="num strong">${brl(f.total)}</td><td>${dataBr(f.ultima)}</td>
      <td>${Object.entries(f.pagamentos).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span class="tag">${esc(k)} ${v}</span>`).join(' ') || '—'}</td>
      <td class="num">${f.conferidas ? `${Math.round(100 * f.certas / f.conferidas)}%<div class="sub">${f.conferidas} conferida(s)</div>` : '—'}</td></tr>`).join('')}</tbody></table></div>`;
  $('#nf-forn').onclick = e => {
    const tr = e.target.closest('[data-forn]');
    if (!tr) return;
    const f = l.find(x => x.chave === tr.dataset.forn);
    const info = (r, v, cls = '') => v ? `<div class="${cls}"><dt>${r}</dt><dd>${esc(v)}</dd></div>` : '';
    dlg.innerHTML = `<form><h2>${esc(f.emit_nome || f.emit_fantasia)}</h2><dl class="grade">
      ${info('Nome fantasia', f.emit_fantasia)}${info('CNPJ / CPF', fmtDoc(f.emit_doc))}${info('Inscrição estadual', f.emit_ie)}${info('Telefone', dfFone(f.emit_fone))}
      ${info('Endereço', [f.emit_endereco, f.emit_bairro, f.emit_municipio && `${f.emit_municipio}/${f.emit_uf}`, dfCep(f.emit_cep)].filter(Boolean).join(' · '), 'largo')}
      ${info('Chave PIX', f.pix_chave, 'largo')}${info('Notas', `${f.qtd} · ${brl(f.total)}`)}${info('Última nota', dataBr(f.ultima))}</dl>
      <div class="rodape"><button type="button" class="btn" data-fechar>Fechar</button><button type="button" class="btn primary" id="nf-ver-notas">Ver notas</button></div></form>`;
    nfModal();
    $('#nf-ver-notas').onclick = () => { dlg.close(); nfFiltrar({fornecedor: f.chave}); };
  };
}
function nfFiltrar(filtro) {
  Object.assign(nfF, {q: '', situacao: '', tag: '', pag: '', site: '', tipo: '', de: '', ate: '', fornecedor: '', excluidas: false}, filtro);
  nfTrocarAba('notas');
}

// ---------------------------------------------------------------- resumo
function nfDesenharResumo() {
  const mesAtual = hoje().slice(0, 7);
  const periodos = {'': ['Todo o período'], mes: ['Este mês', mesAtual + '-01', fimDoMes(mesAtual)], anterior: ['Mês passado', mesMais(mesAtual, -1) + '-01', fimDoMes(mesMais(mesAtual, -1))],
    ano: ['Este ano', hoje().slice(0, 4) + '-01-01', hoje().slice(0, 4) + '-12-31'], doze: ['Últimos 12 meses', mesMais(mesAtual, -11) + '-01', hoje()]};
  const [, de = '', ate = ''] = periodos[nfPeriodo];
  const l = nfAtivas().filter(n => { const d = (n.emissao || '').slice(0, 10); return (!de || d >= de) && (!ate || d <= ate); });
  const agrupar = chaves => { const m = new Map(); for (const n of l) for (const [k, rotulo] of chaves(n)) { const g = m.get(k) || m.set(k, {k, rotulo, qtd: 0, valor: 0}).get(k); g.qtd++; g.valor += n.valor_total; } return [...m.values()]; };
  const barras = (titulo, grupos, filtro, por = 'valor') => {
    const max = Math.max(...grupos.map(g => g[por]), 1);
    return `<section class="quadro"><h2>${titulo}</h2>${grupos.length ? `<div class="hbarras">${grupos.map(g => `<button type="button" class="hb" data-filtro="${esc(JSON.stringify(filtro(g.k)))}">
      <span class="nome">${esc(g.rotulo)}</span><span class="trilho"><span class="barra" style="width:${100 * g[por] / max}%"></span></span><span class="val">${g.qtd} · ${compacto(g.valor)}</span></button>`).join('')}</div>` : '<div class="sub">Sem dados neste período.</div>'}</section>`;
  };
  const periodo = {de, ate};
  const meses = agrupar(n => n.emissao ? [[n.emissao.slice(0, 7), mesBr(n.emissao)]] : []).sort((a, b) => a.k.localeCompare(b.k)).slice(-12);
  const venc = nfAtivas().flatMap(n => n.duplicatas.map(d => ({n, d}))).filter(x => x.d.vencimento >= hoje() && x.d.vencimento <= somaDias(30)).sort((a, b) => a.d.vencimento.localeCompare(b.d.vencimento));
  const ultima = l.map(n => n.emissao || '').sort().pop();
  const card = (r, v, s = '') => `<div class="card"><div class="sub">${r}</div><div class="value">${v}</div><div class="sub">${s}</div></div>`;
  $('#nf-conteudo').innerHTML = `<div class="filtros nf-solto"><label>Período <select class="input" id="nf-periodo">${Object.entries(periodos).map(([k, [r]]) => `<option value="${k}" ${k === nfPeriodo ? 'selected' : ''}>${r}</option>`).join('')}</select></label></div>
    <section class="cards">${card('Notas', l.length)}${card('Valor total', brl(nfSoma(l)))}${card('Fornecedores', new Set(l.map(nfChaveForn)).size)}${card('Última emissão', ultima ? dataBr(ultima) : '—')}</section>
    <div class="dash-grade">
      ${barras('Por situação', nfSituacoes.map(s => agrupar(n => n.situacao === s.nome ? [[s.nome, s.nome]] : [])[0]).filter(Boolean), k => ({...periodo, situacao: k}), 'qtd')}
      ${barras('Por tag', [...agrupar(n => n.tags.map(t => [t, t])).sort((a, b) => b.valor - a.valor), ...agrupar(n => n.tags.length ? [] : [['-', 'Sem tag']])], k => ({...periodo, tag: k}))}
      ${barras('Por mês de emissão (até 12)', meses, k => ({de: k + '-01', ate: fimDoMes(k)}))}
      ${barras('Maiores fornecedores', agrupar(n => [[nfChaveForn(n), n.emit_fantasia || n.emit_nome]]).sort((a, b) => b.valor - a.valor).slice(0, 8), k => ({...periodo, fornecedor: k}))}
      ${barras('Formas de pagamento', agrupar(n => (nfEfetivo(n) || 'nenhuma').split(' + ').map(f => [f, f === 'nenhuma' ? 'Não informado' : f])).sort((a, b) => b.valor - a.valor), k => ({...periodo, pag: k}))}
      <section class="quadro"><h2>Vencimentos das notas nos próximos 30 dias</h2>${venc.length ? `<table class="mini"><tbody>${venc.slice(0, 12).map(({n, d}) => `<tr data-nf="${n.id}" style="cursor:pointer"><td>${dataBr(d.vencimento).slice(0, 5)}</td><td>${esc(n.emit_fantasia || n.emit_nome)}<div class="sub">NF ${esc(n.numero)}</div></td><td class="num">${brl(d.valor)}</td></tr>`).join('')}</tbody></table>
        <div class="sub">${venc.length} parcela(s) · ${brl(venc.reduce((a, x) => a + x.d.valor, 0))} (independe do período)</div>` : '<div class="sub">Nenhuma parcela vencendo.</div>'}</section>
    </div>`;
  $('#nf-periodo').onchange = e => { nfPeriodo = e.target.value; nfDesenharResumo(); };
}

// ---------------------------------------------------------------- para o Contas a pagar (mesma regra do contas.py)
function nfFora(n, temParcelas) {
  if (n.incluir_contas === true) return '';
  if (n.incluir_contas === false) return 'Retirada por você';
  if (nfContas(n).some(c => !c.nota_chave)) return 'Já lançada à mão no Contas a pagar';
  if (n.pagamento_real === 'Sem pagamento') return 'Marcada como sem pagamento';
  if (temParcelas) return '';
  return NF_NAO_COBRA.test(n.natureza || '') ? 'Devolução, remessa ou bonificação' : '';
}
// Uma linha por parcela da nota (nota sem parcelas = uma linha sem vencimento).
function nfParcelas(lista) {
  return lista.flatMap(n => {
    const dups = n.duplicatas.length ? n.duplicatas : [{vencimento: '', valor: n.valor_total}];
    const fora = nfFora(n, n.duplicatas.length > 0);
    return dups.map((d, i) => ({nota: n, fora, parcela: i + 1, total: dups.length, vencimento: d.vencimento || '', valor: Number(d.valor || 0),
      noSite: contas.find(c => c.chave_origem === `${n.chave}-${i + 1}` || c.nota_chave === n.chave && c.parcela === i + 1)}));
  });
}
async function nfEnviar(parcelas, progresso) {
  if (!parcelas.length) throw new Error('Não há parcelas para enviar.');
  const entidades = t => new DOMParser().parseFromString(String(t || ''), 'text/html').documentElement.textContent; // &amp; no XML de alguns emissores
  const pacote = {formato: 'controlenf-contas-a-pagar', versao: 1, gerado_em: nfAgora(), contas: parcelas.map(p => ({
    chave_origem: `${p.nota.chave}-${p.parcela}`, nota_chave: p.nota.chave, nota_numero: p.nota.numero, parcela: p.parcela, total_parcelas: p.total,
    fornecedor: entidades(p.nota.emit_nome || p.nota.emit_fantasia), fornecedor_doc: p.nota.emit_doc, descricao: p.nota.natureza,
    emissao: p.nota.emissao?.slice(0, 10) || null, vencimento: p.vencimento || null, valor: p.valor,
    forma_pagamento: p.nota.pagamento_real || p.nota.forma_pagamento, pix_chave: p.nota.pix_chave, pago_em: null}))};
  progresso('Enviando contas…');
  const r = ok(await sb.rpc('contas_pagar_importar', {arquivo: pacote}));
  // DANFE de cada nota enviada, para o botão "Ver DANFE" das contas.
  const sem = [...new Set(parcelas.map(p => p.nota))].filter(n => !danfes.has(n.chave)), xmls = await nfXmls(sem), mapa = {};
  for (const n of sem) if (xmls.get(n.id)) try {
    let s = ''; for (const b of nfDanfe(xmls.get(n.id))) s += String.fromCharCode(b);
    mapa[n.chave] = btoa(s);
  } catch (e) { console.error('DANFE', n.chave, e); }
  let aviso = '';
  try { await enviarDanfes(mapa, progresso); } catch (e) { console.error(e); aviso = ' Os DANFEs não puderam ser guardados.'; }
  await carregar();
  avisar(`${r.novas} conta(s) nova(s). ${r.ja_existiam} já estava(m) no Contas a pagar e não mudou(aram).${aviso}`, !!aviso);
}
function nfDesenharEnvio() {
  const doMes = nfAtivas().filter(n => !nfMes || (n.emissao || '').startsWith(nfMes));
  const linhas = nfParcelas(doMes.sort((a, b) => (b.emissao || '').localeCompare(a.emissao || '')));
  const vao = linhas.filter(p => !p.fora), novas = vao.filter(p => !p.noSite), fora = linhas.filter(p => p.fora && !p.noSite);
  const soma = l => brl(l.reduce((a, p) => a + p.valor, 0)), edita = nfEdita();
  const linha = p => `<tr data-nf="${p.nota.id}"><td>${dataBr(p.nota.emissao)}</td><td><button type="button" class="nf-abrir">${esc(p.nota.emit_fantasia || p.nota.emit_nome)}</button><div class="sub">NF ${esc(p.nota.numero)} · parcela ${p.parcela}/${p.total}${p.fora ? ' · ' + esc(p.fora) : ''}</div></td>
    <td>${p.vencimento ? dataBr(p.vencimento) : '<span class="sub">sem vencimento</span>'}</td><td class="num strong">${brl(p.valor)}</td>
    <td class="num">${p.noSite ? nfPill(p.noSite.ativo ? p.noSite.pago_em ? 'Paga' : 'Já está' : 'Na lixeira', p.noSite.pago_em ? '#16a34a' : '#64748b')
      : edita ? `<button type="button" class="btn sm" data-incluir="${p.fora ? 1 : 0}">${p.fora ? 'Incluir' : 'Retirar'}</button>` : ''}</td></tr>`;
  const tabela = (titulo, l) => `<h2 class="nf-titulo">${titulo}</h2>${l.length ? `<div class="nf-rolagem-x"><table><thead><tr><th>Emissão</th><th>Fornecedor</th><th>Vencimento</th><th class="num">Valor</th><th></th></tr></thead><tbody>${l.map(linha).join('')}</tbody></table></div>` : '<div class="sub nf-titulo">Nenhuma.</div>'}`;
  $('#nf-conteudo').innerHTML = `<section class="painel">
    <div class="filtros"><label>Mês de emissão <input class="input" type="month" id="nf-mes" value="${nfMes}"></label>
      <button type="button" class="btn sm ghost" id="nf-mes-todos">${nfMes ? 'Ver todos os meses' : 'Só este mês'}</button>
      <span class="sub">${novas.length} parcela(s) para enviar · ${soma(novas)}</span>
      ${nfEnvia() ? `<button type="button" class="btn primary" id="nf-enviar" ${novas.length ? '' : 'disabled'}>Enviar para o Contas a pagar</button>` : ''}</div>
    ${tabela('Vão para o Contas a pagar', vao)}${tabela('Ficam de fora', fora)}</section>`;
  $('#nf-mes').onchange = e => { nfMes = e.target.value; nfDesenharEnvio(); };
  $('#nf-mes-todos').onclick = () => { nfMes = nfMes ? '' : hoje().slice(0, 7); nfDesenharEnvio(); };
  const b = $('#nf-enviar');
  if (b) b.onclick = async () => {
    b.disabled = true;
    try { await nfEnviar(novas, t => b.textContent = t); } catch (x) { falha(x); }
    desenharNotas();
  };
  $$('#nf-conteudo [data-incluir]').forEach(x => x.onclick = async () => {
    const n = notas.find(y => String(y.id) === x.closest('tr').dataset.nf), sim = x.dataset.incluir === '1';
    x.disabled = true;
    try { await nfGravar(n, {incluir_contas: sim}, [sim ? 'Incluída no envio para o contas a pagar' : 'Retirada do envio para o contas a pagar']); } catch (e) { falha(e); }
    desenharNotas();
  });
}

// ---------------------------------------------------------------- situações e tags
function nfGerenciar() {
  const usadas = nome => notas.filter(n => n.situacao === nome).length;
  dlg.innerHTML = `<form><h2>Situações e tags</h2>
    <div class="strong">Situações</div>
    <div class="nf-cad">${nfSituacoes.map((s, i) => `<div class="nf-linha" data-s="${esc(s.nome)}">
      <input type="color" value="${esc(s.cor)}" aria-label="Cor"><input class="input" value="${esc(s.nome)}" maxlength="40" aria-label="Nome">
      <label title="Situação das notas novas"><input type="radio" name="padrao" ${s.padrao ? 'checked' : ''}> padrão</label>
      <button type="button" class="btn sm" data-mover="-1" ${i ? '' : 'disabled'} aria-label="Subir">↑</button><button type="button" class="btn sm" data-mover="1" ${i < nfSituacoes.length - 1 ? '' : 'disabled'} aria-label="Descer">↓</button>
      <button type="button" class="btn sm danger" data-apagar>Excluir</button><span class="sub">${usadas(s.nome)}</span></div>`).join('')}
      <div class="nf-linha"><input class="input" id="nf-nova-sit" placeholder="Nova situação" maxlength="40"><button type="button" class="btn sm" id="nf-add-sit">Adicionar</button></div></div>
    <div class="strong">Tags</div>
    <div class="nf-cad">${nfTags.map(t => `<div class="nf-linha" data-t="${esc(t.nome)}"><input type="color" value="${esc(t.cor)}" aria-label="Cor"><input class="input" value="${esc(t.nome)}" maxlength="40" aria-label="Nome">
      <button type="button" class="btn sm danger" data-apagar>Excluir</button><span class="sub">${notas.filter(n => n.tags.includes(t.nome)).length}</span></div>`).join('') || '<div class="sub">Nenhuma tag ainda.</div>'}</div>
    <div class="rodape"><button type="button" class="btn primary" data-fechar>Fechar</button></div></form>`;
  nfModal();
  const sits = () => sb.from('contas_pagar_nf_situacoes');
  const fazer = async acao => {
    try { await acao(); } catch (x) { falha(x); }
    await nfCarregar(); if (dlg.open) nfGerenciar();
  };
  $('#nf-add-sit').onclick = () => {
    const nome = limparTag($('#nf-nova-sit').value);
    if (!nome) return;
    if (nfSituacoes.some(s => s.nome.toLowerCase() === nome.toLowerCase())) return avisar('Já existe uma situação com esse nome.', true);
    fazer(async () => ok(await sits().insert({nome, cor: NF_CORES[nfSituacoes.length % NF_CORES.length], ordem: Math.max(0, ...nfSituacoes.map(s => s.ordem)) + 1, padrao: false})));
  };
  for (const div of $$('#dialogo [data-s]')) {
    const s = nfSit(div.dataset.s), [cor, nomeI] = div.querySelectorAll('.input, [type=color]'), radio = div.querySelector('[type=radio]');
    cor.onchange = () => fazer(async () => ok(await sits().update({cor: cor.value}).eq('nome', s.nome)));
    nomeI.onchange = () => fazer(async () => {
      const novo = limparTag(nomeI.value);
      if (!novo || novo === s.nome) return;
      if (nfSituacoes.some(x => x !== s && x.nome.toLowerCase() === novo.toLowerCase())) throw new Error('Já existe uma situação com esse nome.');
      ok(await sits().update({nome: novo}).eq('nome', s.nome)); // o banco leva as notas junto (chave estrangeira em cascata)
    });
    radio.onchange = () => fazer(async () => { ok(await sits().update({padrao: true}).eq('nome', s.nome)); for (const x of nfSituacoes) if (x.padrao && x !== s) ok(await sits().update({padrao: false}).eq('nome', x.nome)); });
    div.querySelectorAll('[data-mover]').forEach(b => b.onclick = () => fazer(async () => {
      const lista = [...nfSituacoes], i = lista.indexOf(s), j = i + Number(b.dataset.mover);
      [lista[i], lista[j]] = [lista[j], lista[i]];
      for (const [k, x] of lista.entries()) if (x.ordem !== k + 1) ok(await sits().update({ordem: k + 1}).eq('nome', x.nome));
    }));
    div.querySelector('[data-apagar]').onclick = () => {
      if (s.padrao) return avisar('Esta é a situação padrão. Escolha outra como padrão antes de excluir.', true);
      if (usadas(s.nome)) return avisar(`Há ${usadas(s.nome)} nota(s) nesta situação (contando as excluídas). Mova-as antes de excluir.`, true);
      fazer(async () => ok(await sits().delete().eq('nome', s.nome)));
    };
  }
  for (const div of $$('#dialogo [data-t]')) {
    const t = nfTags.find(x => x.nome === div.dataset.t), [cor, nomeI] = div.querySelectorAll('input');
    const trocarNasNotas = async novo => { for (const n of notas.filter(n => n.tags.includes(t.nome))) await nfGravar(n, {tags: [...new Set(n.tags.flatMap(x => x === t.nome ? novo ? [novo] : [] : [x]))]}, [novo ? `Tag “${t.nome}” renomeada para “${novo}”` : `Tag “${t.nome}” removida`]); };
    cor.onchange = () => fazer(async () => ok(await sb.from('contas_pagar_nf_tags').update({cor: cor.value}).eq('nome', t.nome)));
    nomeI.onchange = () => fazer(async () => {
      const novo = limparTag(nomeI.value);
      if (!novo || novo === t.nome) return;
      if (nfTags.some(x => x !== t && x.nome.toLowerCase() === novo.toLowerCase())) throw new Error('Já existe uma tag com esse nome.');
      ok(await sb.from('contas_pagar_nf_tags').update({nome: novo}).eq('nome', t.nome));
      await trocarNasNotas(novo);
    });
    div.querySelector('[data-apagar]').onclick = () => fazer(async () => { await trocarNasNotas(null); ok(await sb.from('contas_pagar_nf_tags').delete().eq('nome', t.nome)); });
  }
}

// ---------------------------------------------------------------- página
const NF_ABAS = {notas: nfDesenharLista, fornecedores: nfDesenharFornecedores, resumo: nfDesenharResumo, enviar: nfDesenharEnvio};
const nfModeloLista = () => `
  <section class="cards nf-cards" id="nf-cards"></section>
  <section class="painel">
    <div class="filtros f-grade">
      <input class="input" id="busca" type="search" placeholder="Buscar fornecedor, número, chave, CNPJ, tag ou observação…" aria-label="Buscar" value="${esc(nfF.q)}">
      ${['situacao', 'tag', 'pag', 'site', 'tipo', 'fornecedor'].map(k => `<select class="input" id="nf-f-${k}" data-f="${k}" aria-label="${k}"></select>`).join('')}
      <label>Emissão de <input class="input" type="date" data-f="de" value="${nfF.de}"></label><label>até <input class="input" type="date" data-f="ate" value="${nfF.ate}"></label>
      <button type="button" class="btn sm ghost" id="nf-limpar" hidden>Limpar filtros</button><button type="button" class="btn sm ghost" id="nf-excluidas"></button>
      <span class="sub" id="nf-total"></span>
    </div>
    <div class="bulk" id="nf-bulk" hidden>
      <span class="strong" id="nf-bulk-info"></span>
      <select class="input sm" id="nf-b-situacao" aria-label="Mover para a situação"></select>
      <input class="input sm" id="nf-b-tag" list="nf-lista-tags" placeholder="Pôr tag + Enter" maxlength="40" aria-label="Pôr tag">
      <select class="input sm" id="nf-b-tirar" aria-label="Tirar tag"></select>
      <button type="button" class="btn sm" id="nf-b-danfe">Gerar DANFEs</button>
      <button type="button" class="btn sm danger" id="nf-b-excluir">Excluir</button><button type="button" class="btn sm" id="nf-b-restaurar" hidden>Restaurar</button>
    </div>
    <div id="nf-lista"></div>
  </section>`;
function nfLigarLista() {
  const filtro = e => { const k = e.target.dataset.f || (e.target.id === 'busca' && 'q'); if (!k) return; nfF[k] = e.target.value; nfDesenharLista(); };
  const painel = $('#nf-conteudo .filtros');
  painel.oninput = filtro;
  $('#nf-cards').onclick = e => { const b = e.target.closest('[data-nf-sit]'); if (b) { nfF.situacao = b.dataset.nfSit; nfDesenharLista(); } };
  $('#nf-limpar').onclick = () => { nfFiltrar({}); };
  $('#nf-excluidas').onclick = () => { nfF.excluidas = !nfF.excluidas; nfSel.clear(); nfDesenharLista(); };
  $('#nf-lista').onclick = e => {
    const o = e.target.closest('[data-nf-ord]');
    if (o) { nfOrdem = {col: o.dataset.nfOrd, desc: nfOrdem.col === o.dataset.nfOrd ? !nfOrdem.desc : ['emissao', 'valor', 'importado', 'numero'].includes(o.dataset.nfOrd)}; return nfDesenharLista(); }
    const tr = e.target.closest('tr[data-nf]');
    if (tr && !e.target.closest('input, .c-sel')) verNota(tr.dataset.nf);
  };
  $('#nf-lista').onchange = e => {
    if (e.target.id === 'nf-todas') for (const n of nfFiltradas()) e.target.checked ? nfSel.add(n.id) : nfSel.delete(n.id);
    else if (e.target.dataset.nfSel) { const n = notas.find(x => String(x.id) === e.target.dataset.nfSel); e.target.checked ? nfSel.add(n.id) : nfSel.delete(n.id); }
    else return;
    nfDesenharLista();
  };
  $('#nf-b-situacao').onchange = e => { const v = e.target.value; if (v) nfLote(e.target, async l => { for (const n of l) await nfMudarSituacao(n, v); avisar(`${nfQtd(l)} em “${v}”.`); }); };
  $('#nf-b-tirar').onchange = e => { const v = e.target.value; if (v) nfLote(e.target, async l => { for (const n of l) await nfTirarTag(n, v); }); };
  $('#nf-b-tag').onkeydown = e => {
    if (e.key !== 'Enter') return;
    const texto = e.target.value;
    nfLote(e.target, async l => { const t = await nfObterTag(texto); if (!t) return; for (const n of l) await nfAddTag(n, t); e.target.value = ''; avisar(`Tag “${t}” em ${nfQtd(l)}.`); });
  };
  $('#nf-b-danfe').onclick = e => nfLote(e.target, nfDanfesZip);
  $('#nf-b-excluir').onclick = e => nfLote(e.target, nfExcluir);
  $('#nf-b-restaurar').onclick = e => nfLote(e.target, nfRestaurar);
}
function nfTrocarAba(aba) {
  nfAba = NF_ABAS[aba] ? aba : 'notas';
  $('#nf-conteudo').innerHTML = '';
  history.replaceState(null, '', nfAba === 'notas' ? location.pathname : `#${nfAba}`);
  desenharNotas();
}
function desenharNotas() {
  if (!$('#nf-conteudo')) return;
  $$('[data-aba]').forEach(b => b.setAttribute('aria-selected', b.dataset.aba === nfAba));
  for (const id of ['#nf-importar', '#nf-gerenciar', '#nf-trazer']) $(id).hidden = !nfEdita();
  if (nfCarregado !== true) return void ($('#nf-conteudo').innerHTML = `<section class="painel"><div class="vazio"><h2>${nfCarregado === 'erro' ? 'Não foi possível carregar as notas' : 'Carregando notas…'}</h2></div></section>`);
  nfIndexarContas();
  $('#nf-lista-tags').innerHTML = nfTodasTags().map(t => `<option value="${esc(t)}">`).join('');
  if (nfAba === 'notas' && !$('#nf-lista')) { $('#nf-conteudo').innerHTML = nfModeloLista(); nfLigarLista(); }
  if (nfAba === 'fornecedores' && !$('#nf-forn')) $('#nf-conteudo').innerHTML = '';
  NF_ABAS[nfAba]();
}
function prepararPagina() {
  nfMes = hoje().slice(0, 7);
  if (NF_ABAS[location.hash.slice(1)]) nfAba = location.hash.slice(1);
  $$('[data-aba]').forEach(b => b.onclick = () => nfTrocarAba(b.dataset.aba));
  $('#nf-importar').onclick = () => $('#nf-arquivo').click();
  $('#nf-arquivo').onchange = e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) nfImportar(l); };
  $('#nf-trazer').onclick = () => $('#nf-db').click();
  $('#nf-db').onchange = e => { const a = e.target.files[0]; e.target.value = ''; if (a) nfTrazerControle(a); };
  $('#nf-gerenciar').onclick = nfGerenciar;
  dlg.addEventListener('close', () => dlg.classList.remove('nf-larga'));
  $('#nf-conteudo').addEventListener('click', e => { // linhas clicáveis do resumo e do envio
    if (nfAba === 'notas') return;
    const f = e.target.closest('[data-filtro]'), tr = e.target.closest('tr[data-nf]');
    if (f) nfFiltrar(JSON.parse(f.dataset.filtro));
    else if (tr && !e.target.closest('[data-incluir]')) verNota(tr.dataset.nf);
  });
  // Arrastar XML ou ZIP para a página.
  addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
  addEventListener('drop', e => { const l = [...e.dataTransfer.files]; if (!l.length) return; e.preventDefault(); if (nfCarregado === true) nfImportar(l); });
  nfCarregar();
}
