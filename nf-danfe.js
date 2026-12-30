// nf-danfe.js: monta o DANFE (PDF) a partir do XML, no próprio navegador (no Controle NF era o Python brazilfiscalreport).
// Usa as funções de leitura do nf-ler.js. Medidas em milímetros, de cima para baixo.
'use strict';

// Larguras da Helvetica (caracteres 32 a 126), em milésimos do tamanho da fonte.
const PDF_LARGURAS = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,
  1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,
  333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const PDF_WIN = {'€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153};

function criarPdf(largura = 210, altura = 297) {
  const K = 72 / 25.4, n = x => (x * K).toFixed(2), paginas = [];
  let c;
  const novaPagina = () => paginas.push(c = []);
  const larg = (t, tam, neg) => [...String(t)].reduce((s, ch) => s + (PDF_LARGURAS[ch.normalize('NFD').charCodeAt(0) - 32] || 556), 0) * tam / 1000 * (neg ? 1.06 : 1) / K;
  const cod = t => [...String(t)].map(ch => {
    const u = ch.charCodeAt(0);
    const b = PDF_WIN[ch] || (u >= 32 && u < 256 ? u : u === 10 || u === 13 || u === 9 ? 32 : 63);
    return b === 40 || b === 41 || b === 92 ? '\\' + String.fromCharCode(b) : String.fromCharCode(b);
  }).join('');
  const api = {
    larg, novaPagina,
    get total() { return paginas.length; },
    pagina(i) { c = paginas[i]; },
    texto(x, y, t, {tam = 8, neg = false, alinhar = 'e', max = 0, cinza = 0} = {}) {
      t = String(t ?? '');
      if (max) while (t && larg(t, tam, neg) > max) t = t.slice(0, -1);
      if (!t) return;
      if (alinhar === 'd') x -= larg(t, tam, neg); else if (alinhar === 'c') x -= larg(t, tam, neg) / 2;
      c.push(`BT /F${neg ? 2 : 1} ${tam} Tf ${cinza} g ${n(x)} ${n(altura - y)} Td (${cod(t)}) Tj ET`);
    },
    // Quebra o texto em linhas que cabem na largura.
    quebrar(t, max, tam, neg) {
      const linhas = [];
      for (const bloco of String(t ?? '').split(/\r?\n/)) {
        let atual = '';
        for (let p of bloco.split(/\s+/).filter(Boolean)) {
          const junto = atual ? `${atual} ${p}` : p;
          if (larg(junto, tam, neg) <= max) { atual = junto; continue; }
          if (atual) linhas.push(atual);
          while (larg(p, tam, neg) > max) { // palavra maior que a coluna (chave, código): corta
            let k = p.length - 1; while (k > 1 && larg(p.slice(0, k), tam, neg) > max) k--;
            linhas.push(p.slice(0, k)); p = p.slice(k);
          }
          atual = p;
        }
        if (atual) linhas.push(atual);
      }
      return linhas;
    },
    caixa(x, y, l, a) { c.push(`0.5 w 0 G ${n(x)} ${n(altura - y - a)} ${n(l)} ${n(a)} re S`); },
    linha(x1, y1, x2, y2, traco = false) { c.push(`0.4 w 0 G ${traco ? '[3 2] 0 d' : ''} ${n(x1)} ${n(altura - y1)} m ${n(x2)} ${n(altura - y2)} l S ${traco ? '[] 0 d' : ''}`); },
    barra(x, y, l, a) { c.push(`0 g ${n(x)} ${n(altura - y - a)} ${n(l)} ${n(a)} re f`); },
    bytes() {
      const obj = ['<< /Type /Catalog /Pages 2 0 R >>', '',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
      const filhos = paginas.map(p => {
        const fluxo = p.join('\n'), id = obj.length + 1;
        obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(largura)} ${n(altura)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${id + 1} 0 R >>`,
          `<< /Length ${fluxo.length} >>\nstream\n${fluxo}\nendstream`);
        return `${id} 0 R`;
      });
      obj[1] = `<< /Type /Pages /Kids [${filhos.join(' ')}] /Count ${filhos.length} >>`;
      let s = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
      const pos = obj.map((o, i) => { const p = s.length; s += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; });
      const xref = s.length;
      s += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${pos.map(p => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
      return Uint8Array.from(s, ch => ch.charCodeAt(0) & 255);
    },
  };
  novaPagina();
  return api;
}

// ---------------------------------------------------------------- código de barras Code 128 (conjunto C, só números)
const C128 = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
  '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 ' +
  '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
  '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
  '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
  '114131 311141 411131 211412 211214 211232 2331112').split(' ');
function code128c(digitos) {
  const v = [105, ...digitos.match(/\d\d/g).map(Number)];
  v.push(v.reduce((s, x, i) => s + x * (i || 1), 0) % 103, 106);
  return v.map(x => C128[x]).join('');
}
function desenharBarras(pdf, digitos, x, y, l, a) {
  const p = code128c(digitos), m = l / [...p].reduce((s, d) => s + Number(d), 0);
  [...p].forEach((d, i) => { if (i % 2 === 0) pdf.barra(x, y, d * m, a); x += d * m; });
}

// ---------------------------------------------------------------- formatação
const dfNum = (v, casas = 2) => Number(v || 0).toLocaleString('pt-BR', {minimumFractionDigits: casas, maximumFractionDigits: casas});
const dfQtd = v => Number(v || 0).toLocaleString('pt-BR', {maximumFractionDigits: 4});
const dfUnit = v => Number(v || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 4});
const dfData = s => s ? s.slice(0, 10).split('-').reverse().join('/') : '';
const dfHora = s => s?.includes('T') ? s.slice(11, 19) : '';
const dfDoc = d => fmtDoc(d);
const dfCep = c => String(c || '').replace(/^(\d{5})(\d{3})$/, '$1-$2');
const dfFone = f => String(f || '').replace(/^(\d\d)(\d{4,5})(\d{4})$/, '($1) $2-$3');
const dfChave = c => c.replace(/(\d{4})(?=\d)/g, '$1 ');
const DF_FRETE = {0: '0 - Emitente', 1: '1 - Destinatário', 2: '2 - Terceiros', 3: '3 - Próprio/Rem.', 4: '4 - Próprio/Dest.', 9: '9 - Sem frete'};

function dadosDanfe(xml) {
  const nota = nfLerXml(xml), doc = nfDocumentoXml(xml.replace(/^﻿/, '').trim()), inf = nfDeep(doc, 'infNFe');
  const imposto = (det, grupo, campo) => { const g = nfEl(det, `imposto/${grupo}`); if (!g) return '';
    for (const el of [g, ...g.children]) { const t = nfT(el, campo); if (t) return t; } return ''; };
  const itens = nfFilhos(inf, 'det').map((det, i) => ({...nota.itens[i], extra: nfT(det, 'infAdProd'),
    cst: imposto(det, 'ICMS', 'CSOSN') ? imposto(det, 'ICMS', 'orig') + imposto(det, 'ICMS', 'CSOSN') : imposto(det, 'ICMS', 'orig') + imposto(det, 'ICMS', 'CST'),
    bc: imposto(det, 'ICMS', 'vBC'), icms: imposto(det, 'ICMS', 'vICMS'), aliq: imposto(det, 'ICMS', 'pICMS'), ipi: imposto(det, 'IPI', 'vIPI'), aipi: imposto(det, 'IPI', 'pIPI')}));
  return {nota, doc, inf, itens};
}

// ---------------------------------------------------------------- DANFE A4 (modelo 55)
function danfeA4(xml) {
  const {nota, doc, inf, itens} = dadosDanfe(xml);
  const pdf = criarPdf();
  const ide = nfEl(inf, 'ide'), emit = nfEl(inf, 'emit'), dest = nfEl(inf, 'dest'), tot = nfEl(inf, 'total/ICMSTot'), transp = nfEl(inf, 'transp');
  const X = 5, L = 200;
  const semValor = nfT(ide, 'tpAmb') === '2' || !nota.protocolo;
  let y = 5;

  // campo com rótulo pequeno em cima
  const campo = (x, yy, l, rotulo, valor, {alinhar = 'e', tam = 8.5, neg = false, a = 7.5} = {}) => {
    pdf.caixa(x, yy, l, a);
    pdf.texto(x + 1, yy + 2.3, rotulo, {tam: 5.2, max: l - 1.5});
    pdf.texto(alinhar === 'd' ? x + l - 1 : alinhar === 'c' ? x + l / 2 : x + 1, yy + a - 1.6, valor, {tam, neg, alinhar, max: l - 2});
  };
  const linhaCampos = (cols, a = 7.5) => { let x = X; for (const [l, r, v, o] of cols) { campo(x, y, l, r, v, {...o, a}); x += l; } y += a; };
  const titulo = t => { y += 3; pdf.texto(X, y - 0.6, t, {tam: 6.5, neg: true}); };

  // canhoto
  pdf.caixa(X, y, 162, 8); pdf.caixa(X, y + 8, 40, 9); pdf.caixa(X + 40, y + 8, 122, 9); pdf.caixa(X + 162, y, 38, 17);
  pdf.quebrar(`RECEBEMOS DE ${nota.emit_nome} OS PRODUTOS E/OU SERVIÇOS CONSTANTES DA NOTA FISCAL ELETRÔNICA INDICADA AO LADO. EMISSÃO: ${dfData(nota.emissao)}  VALOR TOTAL: R$ ${dfNum(nota.valor_total)}  DESTINATÁRIO: ${nota.dest_nome}`, 160, 6)
    .slice(0, 3).forEach((t, i) => pdf.texto(X + 1, y + 2.6 + i * 2.4, t, {tam: 6}));
  pdf.texto(X + 1, y + 10.4, 'DATA DE RECEBIMENTO', {tam: 5.2});
  pdf.texto(X + 41, y + 10.4, 'IDENTIFICAÇÃO E ASSINATURA DO RECEBEDOR', {tam: 5.2});
  pdf.texto(X + 181, y + 5, 'NF-e', {tam: 11, neg: true, alinhar: 'c'});
  pdf.texto(X + 181, y + 10, `Nº ${nota.numero}`, {tam: 9, neg: true, alinhar: 'c'});
  pdf.texto(X + 181, y + 14, `SÉRIE ${nota.serie}`, {tam: 9, neg: true, alinhar: 'c'});
  y += 19;
  pdf.linha(X, y, X + L, y, true);
  y += 2;

  // cabeçalho (repetido em todas as folhas)
  const folhas = [];
  const cabecalho = () => {
    const a = 34;
    pdf.caixa(X, y, 80, a); pdf.caixa(X + 80, y, 34, a); pdf.caixa(X + 114, y, 86, a);
    let yy = y + 6;
    for (const t of pdf.quebrar(nota.emit_nome, 76, 10.5, true).slice(0, 3)) { pdf.texto(X + 40, yy, t, {tam: 10.5, neg: true, alinhar: 'c'}); yy += 4.6; }
    yy += 1;
    for (const t of [nota.emit_endereco, [nota.emit_bairro, dfCep(nota.emit_cep)].filter(Boolean).join(' - '),
      [nota.emit_municipio, nota.emit_uf].filter(Boolean).join(' - '), nota.emit_fone ? `Fone: ${dfFone(nota.emit_fone)}` : ''].filter(Boolean)) {
      pdf.texto(X + 40, yy, t, {tam: 7.5, alinhar: 'c', max: 77}); yy += 3.4;
    }
    pdf.texto(X + 97, y + 5.5, 'DANFE', {tam: 13, neg: true, alinhar: 'c'});
    ['Documento Auxiliar da', 'Nota Fiscal Eletrônica'].forEach((t, i) => pdf.texto(X + 97, y + 9 + i * 2.8, t, {tam: 6.8, alinhar: 'c'}));
    pdf.texto(X + 83, y + 17.5, '0 - ENTRADA', {tam: 6.8}); pdf.texto(X + 83, y + 20.5, '1 - SAÍDA', {tam: 6.8});
    pdf.caixa(X + 104, y + 15, 7, 7); pdf.texto(X + 107.5, y + 20, nfT(ide, 'tpNF'), {tam: 11, neg: true, alinhar: 'c'});
    pdf.texto(X + 97, y + 26, `Nº ${nota.numero}`, {tam: 8.5, neg: true, alinhar: 'c'});
    pdf.texto(X + 97, y + 29.5, `SÉRIE ${nota.serie}`, {tam: 8.5, neg: true, alinhar: 'c'});
    folhas.push({p: pdf.total - 1, y: y + 33});
    desenharBarras(pdf, nota.chave, X + 118, y + 2, 78, 11);
    pdf.texto(X + 115, y + 15.8, 'CHAVE DE ACESSO', {tam: 5.2});
    pdf.texto(X + 157, y + 19.5, dfChave(nota.chave), {tam: 7.6, neg: true, alinhar: 'c'});
    pdf.linha(X + 114, y + 22, X + L, y + 22);
    ['Consulta de autenticidade no portal nacional da NF-e', 'www.nfe.fazenda.gov.br/portal', 'ou no site da Sefaz Autorizadora']
      .forEach((t, i) => pdf.texto(X + 157, y + 25.5 + i * 3.2, t, {tam: 7, alinhar: 'c'}));
    y += a;
    linhaCampos([[114, 'NATUREZA DA OPERAÇÃO', nota.natureza], [86, 'PROTOCOLO DE AUTORIZAÇÃO DE USO',
      nota.protocolo ? `${nota.protocolo} - ${dfData(nfT(nfDeep(doc, 'protNFe'), 'infProt/dhRecbto'))} ${dfHora(nfT(nfDeep(doc, 'protNFe'), 'infProt/dhRecbto'))}` : 'SEM PROTOCOLO', {alinhar: 'c'}]]);
    linhaCampos([[66, 'INSCRIÇÃO ESTADUAL', nota.emit_ie], [66, 'INSC. ESTADUAL DO SUBST. TRIBUTÁRIO', nfT(emit, 'IEST')], [68, 'CNPJ / CPF', dfDoc(nota.emit_doc)]]);
    if (semValor) pdf.texto(105, 150, 'SEM VALOR FISCAL', {tam: 38, neg: true, alinhar: 'c', cinza: 0.8});
  };
  cabecalho();

  titulo('DESTINATÁRIO / REMETENTE');
  const saida = nfT(ide, 'dhSaiEnt') || nfT(ide, 'dSaiEnt');
  linhaCampos([[125, 'NOME / RAZÃO SOCIAL', nota.dest_nome], [45, 'CNPJ / CPF', dfDoc(nota.dest_doc)], [30, 'DATA DA EMISSÃO', dfData(nota.emissao), {alinhar: 'c'}]]);
  linhaCampos([[100, 'ENDEREÇO', ['xLgr', 'nro', 'xCpl'].map(k => nfT(dest, 'enderDest/' + k)).filter(Boolean).join(', ')], [45, 'BAIRRO', nfT(dest, 'enderDest/xBairro')],
    [25, 'CEP', dfCep(nfT(dest, 'enderDest/CEP'))], [30, 'DATA SAÍDA/ENTRADA', dfData(saida), {alinhar: 'c'}]]);
  linhaCampos([[80, 'MUNICÍPIO', nota.dest_municipio], [40, 'FONE', dfFone(nfT(dest, 'enderDest/fone'))], [10, 'UF', nota.dest_uf], [40, 'INSCRIÇÃO ESTADUAL', nota.dest_ie], [30, 'HORA SAÍDA', dfHora(saida), {alinhar: 'c'}]]);

  if (nota.duplicatas.length) {
    titulo('FATURA / DUPLICATAS');
    nota.duplicatas.forEach((d, i) => {
      const col = i % 4, x = X + col * 50;
      if (col === 0 && i) y += 6;
      pdf.caixa(x, y, 50, 6);
      pdf.texto(x + 1, y + 4, `${d.numero}  ${dfData(d.vencimento)}`, {tam: 7.5, max: 28});
      pdf.texto(x + 49, y + 4, `R$ ${dfNum(d.valor)}`, {tam: 7.5, neg: true, alinhar: 'd'});
    });
    y += 6;
  }

  titulo('CÁLCULO DO IMPOSTO');
  const d = {alinhar: 'd'};
  linhaCampos([[40, 'BASE DE CÁLCULO DO ICMS', dfNum(nfN(tot, 'vBC')), d], [40, 'VALOR DO ICMS', dfNum(nota.valor_icms), d], [40, 'BASE DE CÁLC. ICMS ST', dfNum(nfN(tot, 'vBCST')), d],
    [40, 'VALOR DO ICMS ST', dfNum(nota.valor_icms_st), d], [40, 'VALOR TOTAL DOS PRODUTOS', dfNum(nota.valor_produtos), d]]);
  linhaCampos([[32, 'VALOR DO FRETE', dfNum(nota.valor_frete), d], [32, 'VALOR DO SEGURO', dfNum(nota.valor_seguro), d], [32, 'DESCONTO', dfNum(nota.valor_desconto), d],
    [32, 'OUTRAS DESPESAS', dfNum(nota.valor_outros), d], [32, 'VALOR DO IPI', dfNum(nota.valor_ipi), d], [40, 'VALOR TOTAL DA NOTA', dfNum(nota.valor_total), {alinhar: 'd', neg: true, tam: 10}]]);

  titulo('TRANSPORTADOR / VOLUMES TRANSPORTADOS');
  const tr = nfEl(transp, 'transporta'), veic = nfEl(transp, 'veicTransp'), vol = nfEl(transp, 'vol');
  linhaCampos([[80, 'NOME / RAZÃO SOCIAL', nfT(tr, 'xNome')], [32, 'FRETE POR CONTA', DF_FRETE[nfT(transp, 'modFrete')] || ''], [22, 'CÓDIGO ANTT', nfT(veic, 'RNTC')],
    [20, 'PLACA', nfT(veic, 'placa')], [8, 'UF', nfT(veic, 'UF')], [38, 'CNPJ / CPF', dfDoc(nfT(tr, 'CNPJ') || nfT(tr, 'CPF'))]]);
  linhaCampos([[96, 'ENDEREÇO', nfT(tr, 'xEnder')], [58, 'MUNICÍPIO', nfT(tr, 'xMun')], [8, 'UF', nfT(tr, 'UF')], [38, 'INSCRIÇÃO ESTADUAL', nfT(tr, 'IE')]]);
  linhaCampos([[30, 'QUANTIDADE', nfT(vol, 'qVol')], [40, 'ESPÉCIE', nfT(vol, 'esp')], [40, 'MARCA', nfT(vol, 'marca')], [30, 'NUMERAÇÃO', nfT(vol, 'nVol')],
    [30, 'PESO BRUTO', vol && nfT(vol, 'pesoB') ? dfNum(nfN(vol, 'pesoB'), 3) : '', d], [30, 'PESO LÍQUIDO', vol && nfT(vol, 'pesoL') ? dfNum(nfN(vol, 'pesoL'), 3) : '', d]]);

  // produtos
  const COLS = [['CÓDIGO', 18], ['DESCRIÇÃO DO PRODUTO / SERVIÇO', 56], ['NCM', 14], ['CST', 8], ['CFOP', 8], ['UN', 7], ['QTDE', 14, 'd'], ['V. UNIT.', 16, 'd'],
    ['V. TOTAL', 16, 'd'], ['BC ICMS', 14, 'd'], ['V. ICMS', 11, 'd'], ['V. IPI', 10, 'd'], ['ICMS%', 4, 'd'], ['IPI%', 4, 'd']];
  COLS[1][1] = 52; COLS[12][1] = 6; COLS[13][1] = 6;
  const info = pdf.quebrar([nota.info_complementar, nfT(inf, 'infAdic/infAdFisco')].filter(Boolean).join('\n'), 128, 6.5);
  const FIM = 290, altInfo = 32; // os dados adicionais ficam no pé da 1ª folha
  let topo, limite;
  const abrirTabela = primeira => {
    titulo('DADOS DOS PRODUTOS / SERVIÇOS');
    topo = y; limite = primeira ? FIM - altInfo - 3 : FIM;
    let x = X;
    for (const [r, l] of COLS) { pdf.texto(x + l / 2, y + 3, r, {tam: 5, alinhar: 'c', max: l - 0.4}); x += l; }
    y += 4.5; pdf.linha(X, y, X + L, y);
  };
  const fecharTabela = () => { let x = X; pdf.caixa(X, topo, L, limite - topo); for (const [, l] of COLS.slice(0, -1)) { x += l; pdf.linha(x, topo, x, limite); } };
  abrirTabela(true);
  let primeira = true;
  for (const it of itens) {
    const desc = pdf.quebrar(it.extra ? `${it.descricao}\n${it.extra}` : it.descricao, 50.5, 6.3);
    let resto = desc.length ? desc : [''], inicio = true;
    while (resto.length) {
      let cabem = Math.floor((limite - y - 1.5) / 2.7);
      if (cabem < Math.min(resto.length, 3)) { fecharTabela(); pdf.novaPagina(); primeira = false; y = 5; cabecalho(); abrirTabela(false); cabem = Math.floor((limite - y - 1.5) / 2.7); }
      const parte = resto.slice(0, cabem); resto = resto.slice(cabem);
      const valores = [it.codigo, '', it.ncm, it.cst, it.cfop, it.unidade, dfQtd(it.quantidade), dfUnit(it.valor_unitario), dfNum(it.valor_total),
        dfNum(it.bc), dfNum(it.icms), dfNum(it.ipi), it.aliq ? Math.round(it.aliq) : '', it.aipi ? Math.round(it.aipi) : ''];
      let x = X;
      COLS.forEach(([, l, al], i) => {
        if (inicio && i !== 1) pdf.texto(al ? x + l - 0.6 : x + 0.6, y + 2.8, valores[i], {tam: 6.3, alinhar: al || 'e', max: l - 0.8});
        x += l;
      });
      parte.forEach((t, i) => pdf.texto(X + 18.7, y + 2.8 + i * 2.7, t, {tam: 6.3}));
      y += parte.length * 2.7 + 1.2; inicio = false;
      pdf.linha(X, y, X + L, y, true);
    }
  }
  fecharTabela();

  // dados adicionais (1ª folha) e o que sobrar em folhas seguintes
  pdf.pagina(0);
  let yi = FIM - altInfo;
  pdf.texto(X, yi - 0.6, 'DADOS ADICIONAIS', {tam: 6.5, neg: true});
  pdf.caixa(X, yi, 132, altInfo); pdf.caixa(X + 132, yi, 68, altInfo);
  pdf.texto(X + 1, yi + 2.3, 'INFORMAÇÕES COMPLEMENTARES', {tam: 5.2}); pdf.texto(X + 133, yi + 2.3, 'RESERVADO AO FISCO', {tam: 5.2});
  const cabeAqui = 10, sobra = info.slice(info.length > cabeAqui ? cabeAqui - 1 : cabeAqui);
  info.slice(0, info.length > cabeAqui ? cabeAqui - 1 : cabeAqui).forEach((t, i) => pdf.texto(X + 1, yi + 5.2 + i * 2.7, t, {tam: 6.5}));
  if (sobra.length) {
    pdf.texto(X + 1, yi + 5.2 + (cabeAqui - 1) * 2.7, '(continua na última folha)', {tam: 6.5, neg: true});
    let k = 0;
    while (k < sobra.length) {
      pdf.novaPagina(); y = 5; cabecalho(); titulo('INFORMAÇÕES COMPLEMENTARES (continuação)');
      for (let yy = y + 3; yy < FIM && k < sobra.length; yy += 2.7) pdf.texto(X + 1, yy, sobra[k++], {tam: 6.5});
    }
  }
  folhas.forEach((f, i) => { pdf.pagina(f.p); pdf.texto(X + 97, f.y, `FOLHA ${i + 1}/${folhas.length}`, {tam: 7, alinhar: 'c'}); });
  return pdf.bytes();
}

// ---------------------------------------------------------------- DANFCE (modelo 65): cupom de 80 mm, sem QR Code
function danfeCupom(xml) {
  const {nota, doc, inf, itens} = dadosDanfe(xml);
  const medir = criarPdf(80, 297);
  const linhas = []; // [texto, opções, texto à direita]
  const add = (t, o = {}, dir) => linhas.push([t, o, dir]);
  const centro = (t, o = {}) => medir.quebrar(t, 72, o.tam || 7.5, o.neg).forEach(x => add(x, {...o, alinhar: 'c'}));
  const traco = () => add(null);
  centro(nota.emit_nome, {neg: true, tam: 9});
  centro(`CNPJ ${dfDoc(nota.emit_doc)}  IE ${nota.emit_ie}`);
  centro([nota.emit_endereco, nota.emit_bairro, `${nota.emit_municipio} - ${nota.emit_uf}`].filter(Boolean).join(', '));
  traco(); centro('DANFE NFC-e - Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica', {neg: true}); traco();
  for (const it of itens) {
    medir.quebrar(`${it.codigo} ${it.descricao}`, 72, 7.5).forEach(t => add(t));
    add(`${dfQtd(it.quantidade)} ${it.unidade} x ${dfUnit(it.valor_unitario)}`, {}, dfNum(it.valor_total));
  }
  traco();
  add('Quantidade de itens', {}, String(itens.length));
  add('Valor dos produtos R$', {}, dfNum(nota.valor_produtos));
  if (nota.valor_desconto) add('Desconto R$', {}, dfNum(nota.valor_desconto));
  add('VALOR TOTAL R$', {neg: true, tam: 9}, dfNum(nota.valor_total));
  for (const p of nota.pagamentos) add(p.descricao, {}, dfNum(p.valor));
  traco();
  centro(`NFC-e nº ${nota.numero}  Série ${nota.serie}  ${dfData(nota.emissao)} ${dfHora(nota.emissao)}`);
  centro(nota.protocolo ? `Protocolo de autorização: ${nota.protocolo}` : 'SEM PROTOCOLO DE AUTORIZAÇÃO');
  centro('Consulte pela chave de acesso em', {tam: 7});
  centro(nfT(nfDeep(doc, 'infNFeSupl'), 'urlChave') || 'portal da Sefaz', {tam: 7});
  centro(dfChave(nota.chave), {tam: 6.8, neg: true});
  centro(nota.dest_nome ? `Consumidor: ${nota.dest_nome} ${dfDoc(nota.dest_doc)}` : 'Consumidor não identificado');
  if (nota.info_complementar) { traco(); medir.quebrar(nota.info_complementar, 72, 6.5).forEach(t => add(t, {tam: 6.5})); }

  const pdf = criarPdf(80, Math.max(80, linhas.length * 3.6 + 10));
  let y = 6;
  for (const [t, o, dir] of linhas) {
    if (t === null) pdf.linha(4, y - 1.6, 76, y - 1.6, true);
    else {
      pdf.texto(o.alinhar === 'c' ? 40 : 4, y, t, {tam: 7.5, ...o, max: dir ? 52 : 72});
      if (dir) pdf.texto(76, y, dir, {tam: o.tam || 7.5, neg: o.neg, alinhar: 'd'});
    }
    y += 3.6;
  }
  return pdf.bytes();
}

// xml (texto) -> bytes do PDF
const nfDanfe = xml => nfLerXml(xml).modelo === '65' ? danfeCupom(xml) : danfeA4(xml);
