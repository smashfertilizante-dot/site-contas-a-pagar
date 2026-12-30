// nf-ler.js: lê, no próprio navegador, o que a tela Notas fiscais recebe: XML de NF-e/NFC-e, ZIP e o banco do antigo Controle NF (notas.db).
// Porta do nfe_parser.py do Controle NF: mudou a regra lá, mude aqui.
'use strict';

// Campo tPag (meio de pagamento) -> [descrição, categoria]
const NF_TPAG = {
  '01': ['Dinheiro', 'Dinheiro'], '02': ['Cheque', 'Cheque'], '03': ['Cartão de crédito', 'Cartão'], '04': ['Cartão de débito', 'Cartão'],
  '05': ['Crédito loja', 'Crédito loja'], '10': ['Vale alimentação', 'Vale'], '11': ['Vale refeição', 'Vale'], '12': ['Vale presente', 'Vale'],
  '13': ['Vale combustível', 'Vale'], '14': ['Duplicata mercantil', 'Outros'], '15': ['Boleto bancário', 'Boleto'],
  '16': ['Depósito bancário', 'Transferência'], '17': ['PIX', 'PIX'], '18': ['Transferência bancária / carteira digital', 'Transferência'],
  '19': ['Programa de fidelidade / cashback', 'Outros'], '20': ['PIX estático', 'PIX'], '21': ['Crédito em loja', 'Crédito loja'],
  '22': ['Pagamento eletrônico não informado', 'Outros'], '90': ['Sem pagamento', 'Sem pagamento'], '99': ['Outros', 'Outros'],
};
const NF_RX_PIX = /\bpix\b/i, NF_RX_BOLETO = /\bboletos?\b/i;
const NF_RX_CHAVE_PIX = /(?:chave\s+)?pix\s*(?:\(\s*(?:cnpj|cpf|e-?mail|telefone|celular|aleat[óo]ria)\s*\))?\s*[:\-=]\s*([^\s;,|]{5,})/i;
const NF_ICMSTOT = {valor_total: 'vNF', valor_produtos: 'vProd', valor_desconto: 'vDesc', valor_frete: 'vFrete', valor_seguro: 'vSeg',
  valor_outros: 'vOutro', valor_icms: 'vICMS', valor_icms_st: 'vST', valor_ipi: 'vIPI', valor_pis: 'vPIS', valor_cofins: 'vCOFINS'};

// Caminho "a/b/c" pelos filhos diretos, ignorando o namespace.
const nfFilhos = (el, nome) => el ? [...el.children].filter(f => f.localName === nome) : [];
const nfTodos = (el, caminho) => caminho.split('/').reduce((l, n) => l.flatMap(e => nfFilhos(e, n)), el ? [el] : []);
const nfEl = (el, caminho) => nfTodos(el, caminho)[0] || null;
const nfT = (el, caminho) => (nfEl(el, caminho)?.textContent || '').trim();
const nfN = (el, caminho) => Number(nfT(el, caminho)) || 0;
const nfDeep = (doc, nome) => doc.getElementsByTagNameNS('*', nome)[0] || null;

function nfTextoXml(bytes) {
  const cabeca = new TextDecoder('latin1').decode(bytes.subarray(0, 200));
  const enc = /encoding\s*=\s*["']([\w-]+)["']/i.exec(cabeca)?.[1] || 'utf-8';
  try { return new TextDecoder(/^utf-?8$/i.test(enc) ? 'utf-8' : enc, {fatal: true}).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}

function nfDocumentoXml(texto) {
  const doc = new DOMParser().parseFromString(texto, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('O arquivo não é um XML válido.');
  return doc;
}

function nfPagamentos(inf, info, temDuplicatas) {
  let dets = nfTodos(inf, 'pag/detPag');
  if (!dets.length) dets = nfFilhos(inf, 'pag').filter(p => nfEl(p, 'tPag'));
  const pagamentos = dets.map(dp => {
    let cod = nfT(dp, 'tPag'); if (cod) cod = cod.padStart(2, '0');
    let [descricao, forma] = NF_TPAG[cod] || [cod ? `Código ${cod}` : 'Não informado', 'Outros'];
    if (cod === '99' && nfT(dp, 'xPag')) descricao = nfT(dp, 'xPag');
    return {codigo: cod, forma, descricao, valor: nfN(dp, 'vPag'), prazo: {0: 'À vista', 1: 'A prazo'}[nfT(dp, 'indPag')] || ''};
  });
  let categorias = [...new Set(pagamentos.map(p => p.forma))], origem = categorias.length ? 'nfe' : '';
  const generico = !categorias.length || categorias.every(c => c === 'Outros') || (categorias.join() === 'Sem pagamento' && temDuplicatas);
  if (generico) {
    const texto = [info, ...dets.map(dp => nfT(dp, 'xPag'))].join(' ');
    const achados = [['PIX', NF_RX_PIX], ['Boleto', NF_RX_BOLETO]].filter(([, rx]) => rx.test(texto)).map(([n]) => n);
    if (achados.length) { categorias = achados; origem = 'texto'; }
  }
  let pix = '';
  const m = NF_RX_CHAVE_PIX.exec(info || '');
  if (m) { const c = m[1].replace(/[.)]+$/, ''); if (/\d|@/.test(c)) pix = c; }
  return {pagamentos, forma_pagamento: categorias.join(' + '), forma_origem: origem, pix_chave: pix};
}

// XML (texto) -> objeto no formato de uma linha de contas_pagar_notas.
function nfLerXml(texto) {
  texto = texto.replace(/^﻿/, '').trim();
  if (!texto) throw new Error('Arquivo vazio.');
  const doc = nfDocumentoXml(texto);
  const inf = nfDeep(doc, 'infNFe');
  if (!inf) {
    if (doc.documentElement.localName === 'cteProc' || nfDeep(doc, 'infCte')) throw new Error('Este XML é um CT-e (conhecimento de transporte), não uma NF-e.');
    if (nfDeep(doc, 'infEvento')) throw new Error('Este XML é um evento (cancelamento, carta de correção etc.), não uma NF-e.');
    throw new Error('O XML não contém uma NF-e.');
  }
  const prot = nfEl(nfDeep(doc, 'protNFe'), 'infProt');
  let chave = (inf.getAttribute('Id') || '').replace(/\D/g, '');
  if (chave.length !== 44) chave = nfT(prot, 'chNFe').replace(/\D/g, '');
  if (chave.length !== 44) throw new Error('Não foi possível identificar a chave de acesso da nota.');

  const ide = nfEl(inf, 'ide'), emit = nfEl(inf, 'emit'), dest = nfEl(inf, 'dest'), tot = nfEl(inf, 'total/ICMSTot');
  const cstat = nfT(prot, 'cStat'), tp = nfT(ide, 'tpNF'), info = nfT(inf, 'infAdic/infCpl');
  const documento = el => nfT(el, 'CNPJ') || nfT(el, 'CPF') || nfT(el, 'idEstrangeiro');
  const nota = {
    chave, numero: nfT(ide, 'nNF'), serie: nfT(ide, 'serie'), modelo: nfT(ide, 'mod'),
    tipo: {0: 'Entrada', 1: 'Saída'}[tp] || tp, natureza: nfT(ide, 'natOp'), emissao: nfT(ide, 'dhEmi') || nfT(ide, 'dEmi'),
    emit_doc: documento(emit), emit_nome: nfT(emit, 'xNome'), emit_fantasia: nfT(emit, 'xFant'), emit_ie: nfT(emit, 'IE'),
    emit_municipio: nfT(emit, 'enderEmit/xMun'), emit_uf: nfT(emit, 'enderEmit/UF'),
    emit_endereco: ['xLgr', 'nro', 'xCpl'].map(x => nfT(emit, 'enderEmit/' + x)).filter(Boolean).join(', '),
    emit_bairro: nfT(emit, 'enderEmit/xBairro'), emit_cep: nfT(emit, 'enderEmit/CEP'), emit_fone: nfT(emit, 'enderEmit/fone'),
    dest_doc: documento(dest), dest_nome: nfT(dest, 'xNome'), dest_ie: nfT(dest, 'IE'),
    dest_municipio: nfT(dest, 'enderDest/xMun'), dest_uf: nfT(dest, 'enderDest/UF'),
    ...Object.fromEntries(Object.entries(NF_ICMSTOT).map(([k, tag]) => [k, nfN(tot, tag)])),
    protocolo: nfT(prot, 'nProt'),
    situacao_sefaz: !prot ? 'Sem protocolo de autorização' : cstat === '100' || cstat === '150' ? 'Autorizada' : `${cstat} - ${nfT(prot, 'xMotivo')}`,
    info_complementar: info,
  };
  nota.itens = nfFilhos(inf, 'det').map((det, i) => {
    const p = nfEl(det, 'prod');
    return {n_item: parseInt(det.getAttribute('nItem'), 10) || i + 1, codigo: nfT(p, 'cProd'), descricao: nfT(p, 'xProd'), ncm: nfT(p, 'NCM'),
      cfop: nfT(p, 'CFOP'), unidade: nfT(p, 'uCom'), quantidade: nfN(p, 'qCom'), valor_unitario: nfN(p, 'vUnCom'), valor_total: nfN(p, 'vProd')};
  });
  nota.duplicatas = nfTodos(inf, 'cobr/dup').map(d => ({numero: nfT(d, 'nDup'), vencimento: nfT(d, 'dVenc'), valor: nfN(d, 'vDup')}));
  return Object.assign(nota, nfPagamentos(inf, info, nota.duplicatas.length > 0));
}

// ---------------------------------------------------------------- ZIP (sem biblioteca: o navegador descompacta)
const NF_LIMITE_ZIP = 20 * 1024 * 1024;
async function nfLerZip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const invalido = () => new Error('Arquivo ZIP inválido.');
  let fim = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { fim = i; break; }
  if (fim < 0) throw invalido();
  const n = v.getUint16(fim + 10, true), saida = [];
  let p = v.getUint32(fim + 16, true);
  for (let k = 0; k < n; k++) {
    if (p + 46 > bytes.length || v.getUint32(p, true) !== 0x02014b50) throw invalido();
    const bits = v.getUint16(p + 8, true), metodo = v.getUint16(p + 10, true), comp = v.getUint32(p + 20, true), tam = v.getUint32(p + 24, true);
    const nNome = v.getUint16(p + 28, true), nExtra = v.getUint16(p + 30, true), nCom = v.getUint16(p + 32, true), local = v.getUint32(p + 42, true);
    const nome = new TextDecoder(bits & 0x800 ? 'utf-8' : 'windows-1252').decode(bytes.subarray(p + 46, p + 46 + nNome));
    p += 46 + nNome + nExtra + nCom;
    if (!/\.xml$/i.test(nome)) continue;
    if (tam > NF_LIMITE_ZIP) { saida.push({nome, erro: 'Arquivo grande demais (mais de 20 MB).'}); continue; }
    try {
      const ini = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      let dados = bytes.subarray(ini, ini + comp);
      if (metodo === 8) dados = await nfInflar(dados);
      else if (metodo !== 0) throw new Error('compactação não suportada');
      saida.push({nome, dados});
    } catch (e) { saida.push({nome, erro: 'Não foi possível descompactar (arquivo protegido ou danificado).'}); }
  }
  return saida;
}
async function nfInflar(dados) {
  const leitor = new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const partes = [];
  for (let total = 0; ;) {
    const {done, value} = await leitor.read();
    if (done) break;
    if ((total += value.length) > NF_LIMITE_ZIP) throw new Error('grande demais'); // ZIP que mente o tamanho
    partes.push(value);
  }
  return new Uint8Array(await new Blob(partes).arrayBuffer());
}

// ---------------------------------------------------------------- notas.db (SQLite, só leitura das tabelas)
// Formato: https://www.sqlite.org/fileformat2.html
function nfAbrirSqlite(bytes) {
  if (new TextDecoder().decode(bytes.subarray(0, 15)) !== 'SQLite format 3') throw new Error('Este arquivo não é o notas.db do Controle NF.');
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const pagina = v.getUint16(16) === 1 ? 65536 : v.getUint16(16), util = pagina - bytes[20];
  const texto = new TextDecoder({2: 'utf-16le', 3: 'utf-16be'}[v.getUint32(56)] || 'utf-8');

  const varint = p => { // [valor, próxima posição]
    let x = 0;
    for (let i = 0; i < 8; i++) { const b = bytes[p++]; x = x * 128 + (b & 127); if (b < 128) return [x, p]; }
    return [x * 256 + bytes[p], p + 1];
  };

  function carga(p, total) { // conteúdo de uma linha, juntando as páginas de estouro
    const maximo = util - 35, minimo = Math.floor((util - 12) * 32 / 255) - 23;
    if (total <= maximo) return bytes.subarray(p, p + total);
    const k = minimo + (total - minimo) % (util - 4), aqui = k <= maximo ? k : minimo;
    const buf = new Uint8Array(total);
    buf.set(bytes.subarray(p, p + aqui));
    let prox = v.getUint32(p + aqui), feito = aqui;
    while (feito < total) {
      if (!prox) throw new Error('O notas.db está incompleto ou danificado.');
      const ini = (prox - 1) * pagina, n = Math.min(util - 4, total - feito);
      buf.set(bytes.subarray(ini + 4, ini + 4 + n), feito);
      prox = v.getUint32(ini); feito += n;
    }
    return buf;
  }
  function registro(c) {
    let p = 0;
    const ler = () => { let x = 0; for (let i = 0; i < 9; i++) { const b = c[p++]; x = x * 128 + (b & 127); if (b < 128) break; } return x; };
    const fimCab = ler(), tipos = [];
    while (p < fimCab) tipos.push(ler());
    let q = fimCab;
    const dv = new DataView(c.buffer, c.byteOffset, c.byteLength);
    return tipos.map(t => {
      if (t === 0) return null;
      if (t === 8 || t === 9) return t - 8;
      if (t <= 6) { const n = [0, 1, 2, 3, 4, 6, 8][t]; let x = BigInt(0); for (let i = 0; i < n; i++) x = (x << 8n) | BigInt(c[q++]); return Number(BigInt.asIntN(n * 8, x)); }
      if (t === 7) { const x = dv.getFloat64(q); q += 8; return x; }
      const n = (t - 12 - (t % 2)) / 2, parte = c.subarray(q, q + n); q += n;
      return t % 2 ? texto.decode(parte) : parte;
    });
  }
  function linhas(raiz, saida = [], vistas = new Set()) {
    if (vistas.has(raiz) || raiz < 1 || raiz * pagina > bytes.length) throw new Error('O notas.db está incompleto ou danificado.');
    vistas.add(raiz);
    const base = (raiz - 1) * pagina, cab = base + (raiz === 1 ? 100 : 0), tipo = bytes[cab], n = v.getUint16(cab + 3);
    const ponteiros = cab + (tipo === 5 ? 12 : 8);
    for (let i = 0; i < n; i++) {
      let p = base + v.getUint16(ponteiros + i * 2);
      if (tipo === 5) linhas(v.getUint32(p), saida, vistas);
      else if (tipo === 13) {
        const [total, p1] = varint(p), [rowid, p2] = varint(p1);
        saida.push([rowid, registro(carga(p2, total))]);
      } else throw new Error('Formato do notas.db não reconhecido.');
    }
    if (tipo === 5) linhas(v.getUint32(cab + 8), saida, vistas);
    return saida;
  }
  // Nomes das colunas a partir do CREATE TABLE (o ALTER TABLE também reescreve esse texto).
  function colunas(sql) {
    const corpo = sql.slice(sql.indexOf('(') + 1, sql.lastIndexOf(')')).replace(/--[^\n]*/g, '');
    const partes = []; let nivel = 0, atual = '';
    for (const ch of corpo) {
      if (ch === '(') nivel++; else if (ch === ')') nivel--;
      if (ch === ',' && !nivel) { partes.push(atual); atual = ''; } else atual += ch;
    }
    partes.push(atual);
    return partes.map(s => s.trim()).filter(s => s && !/^(PRIMARY|UNIQUE|FOREIGN|CHECK|CONSTRAINT)\b/i.test(s))
      .map(s => ({nome: s.split(/\s+/)[0].replace(/["`\[\]]/g, ''), rowid: /\bINTEGER\s+PRIMARY\s+KEY\b/i.test(s)}));
  }
  const esquema = new Map(linhas(1).map(([, r]) => r).filter(r => r[0] === 'table').map(r => [r[1], {raiz: r[3], sql: r[4]}]));
  return nome => {
    const t = esquema.get(nome);
    if (!t) return [];
    if (/WITHOUT\s+ROWID\s*;?\s*$/i.test(t.sql)) throw new Error('Formato do notas.db não reconhecido.');
    const cols = colunas(t.sql);
    return linhas(t.raiz).map(([rowid, r]) => Object.fromEntries(cols.map((c, i) => [c.nome, c.rowid ? rowid : r[i] ?? null])));
  };
}

// notas.db -> {situacoes, tags, notas} prontos para gravar no site.
function nfLerControle(bytes) {
  const tabela = nfAbrirSqlite(bytes);
  const status = tabela('status').sort((a, b) => a.ordem - b.ordem);
  if (!status.length) throw new Error('Este arquivo não é o notas.db do Controle NF.');
  const nomeStatus = new Map(status.map(s => [s.id, s.nome]));
  const tags = tabela('tags'), nomeTag = new Map(tags.map(t => [t.id, t.nome]));
  const porNota = linhas => linhas.reduce((m, l) => (m.get(l.nota_id) || m.set(l.nota_id, []).get(l.nota_id)).push(l) && m, new Map());
  const itens = porNota(tabela('itens')), dups = porNota(tabela('duplicatas')), pags = porNota(tabela('pagamentos'));
  const hist = porNota(tabela('historico')), ligacoes = porNota(tabela('nota_tags'));
  const sem = (l, ...fora) => (l || []).map(x => Object.fromEntries(Object.entries(x).filter(([k]) => !['id', 'nota_id', ...fora].includes(k))));
  const notas = tabela('notas').map(n => {
    const xml = n.xml == null ? null : typeof n.xml === 'string' ? n.xml : nfTextoXml(n.xml);
    // Banco de versão antiga: o que faltar vem do XML guardado.
    let doXml = {};
    if (xml && (n.forma_pagamento == null || n.emit_endereco == null)) try { doXml = nfLerXml(xml); } catch { /* XML ruim: fica o que há */ }
    const {id, status_id, contas_pagar, xml: _x, ...resto} = n;
    for (const k of ['forma_pagamento', 'forma_origem', 'pix_chave', 'emit_endereco', 'emit_bairro', 'emit_cep', 'emit_fone']) resto[k] = resto[k] ?? doXml[k] ?? '';
    return {...resto, xml, pagamento_real: resto.pagamento_real || '', observacao: resto.observacao || '',
      situacao: nomeStatus.get(status_id) || status[0].nome,
      incluir_contas: contas_pagar === '1' ? true : contas_pagar === '0' ? false : null,
      tags: (ligacoes.get(id) || []).map(l => nomeTag.get(l.tag_id)).filter(Boolean),
      itens: sem(itens.get(id)).sort((a, b) => a.n_item - b.n_item), duplicatas: sem(dups.get(id)), pagamentos: sem(pags.get(id)),
      historico: sem(hist.get(id)),
      importado_em: n.importado_em ? n.importado_em.replace(' ', 'T') + '-03:00' : null,
      atualizado_em: n.atualizado_em ? n.atualizado_em.replace(' ', 'T') + '-03:00' : null};
  });
  return {
    situacoes: status.map(s => ({nome: s.nome, cor: s.cor, ordem: s.ordem, padrao: !!s.padrao})),
    tags: tags.map(t => ({nome: t.nome, cor: t.cor})),
    notas,
  };
}
