// A chave abaixo é pública por natureza: quem protege os dados são o login e as regras do banco.
const sb = supabase.createClient('https://meipjhcyycocpjmekglg.supabase.co', 'sb_publishable_IdLq1I-N04Xx7WkZBdG2Ew_4YYCartR',
  {auth: {storageKey: 'contas-a-pagar'}});
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brl = v => Number(v || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
const compacto = v => v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', {maximumFractionDigits: 1})} mi`
  : v >= 1e3 ? `R$ ${(v / 1e3).toLocaleString('pt-BR', {maximumFractionDigits: 1})} mil` : `R$ ${Math.round(v)}`;
const dataBr = s => s ? s.slice(0, 10).split('-').reverse().join('/') : '—';
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesBr = m => `${MESES[+m.slice(5, 7) - 1]}/${m.slice(2, 4)}`;
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoje = () => iso(new Date());
const somaDias = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const em30 = () => somaDias(30);
const mesMais = (m, n) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1); return iso(d).slice(0, 7); };
const fimDoMes = m => iso(new Date(+m.slice(0, 4), +m.slice(5, 7), 0));
const dataMaisMes = s => { if (!s) return ''; const [a, m, d] = s.split('-').map(Number); const ult = new Date(a, m + 1, 0).getDate();
  return iso(new Date(a, m, Math.min(d, ult))); };
const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const fmtDoc = d => { d = String(d || '').replace(/\D/g, '');
  return d.length === 14 ? d.replace(/(..)(...)(...)(....)(..)/, '$1.$2.$3/$4-$5') : d.length === 11 ? d.replace(/(...)(...)(...)(..)/, '$1.$2.$3-$4') : d; };
// "1.234,56", "1234,56" e "1234.56" -> número
const lerValor = t => { t = String(t).replace(/[R$\s]/g, ''); if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : NaN; };
const fmtValor = n => Number(n).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
// Campo de valor: digita só os números e a vírgula entra sozinha (1234 -> 12,34).
function mascaraValor(inp) {
  const aplicar = () => {
    const d = inp.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 13);
    inp.value = d ? fmtValor(Number(d) / 100) : '';
  };
  inp.addEventListener('input', aplicar);
  if (inp.value) inp.value = fmtValor(lerValor(inp.value) || 0);
}
// Mesmo dia N meses depois (31/01 + 1 mês = 28 ou 29/02).
const somaMeses = (s, n) => { const [a, m, d] = s.split('-').map(Number); const ult = new Date(a, m - 1 + n + 1, 0).getDate();
  return iso(new Date(a, m - 1 + n, Math.min(d, ult))); };
// Todas as parcelas da mesma compra: criadas juntas no site (grupo) ou vindas da mesma nota.
const parcelasDe = c => contas.filter(x => x.ativo && (c.grupo ? x.grupo === c.grupo : c.nota_chave && x.nota_chave === c.nota_chave && !x.grupo))
  .sort((a, b) => a.parcela - b.parcela || (a.vencimento || '').localeCompare(b.vencimento || ''));
async function copiar(texto) {
  if (!texto) return avisar('Não há linha digitável para copiar.', true);
  try { await navigator.clipboard.writeText(texto); }
  catch { const t = Object.assign(document.createElement('textarea'), {value: texto}); document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); }
  avisar('Linha digitável copiada.');
}
const limparTag =t =>String(t || '').replace(/\s+/g, ' ').trim().replace(/^#/, '').slice(0, 40);
const FORMAS = ['PIX', 'Boleto', 'Cartão', 'Transferência', 'Dinheiro', 'Cheque', 'Débito automático', 'Outros'];
const SITUACAO = {paga: ['Paga', '#16a34a'], 'sem-data': ['Sem vencimento', '#64748b'], vencida: ['Vencida', '#dc2626'],
  hoje: ['Vence hoje', '#d97706'], 'a-vencer': ['A vencer', '#2563eb'], lixeira: ['Excluída', '#94a3b8']};
const situacao = c => !c.ativo ? 'lixeira' : c.pago_em ? 'paga' : !c.vencimento ? 'sem-data' : c.vencimento < hoje() ? 'vencida' : c.vencimento === hoje() ? 'hoje' : 'a-vencer';
const noPrazo30 = c => !c.pago_em && c.vencimento && c.vencimento >= hoje() && c.vencimento <= em30();
const docConta = c => c.origem === 'nota' && c.nota_chave ? `NF ${c.documento || ''}` : (c.documento || 'Sem nota');
const dlg = $('#dialogo');
let contas = [], usuario = '', danfes = new Set();
const sel = new Set();
const ativas = () => contas.filter(c => c.ativo);
const todasTags = () => [...new Set(contas.flatMap(c => c.tags || []))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

function avisar(msg, erro = false) {
  const el = document.createElement('div');
  el.className = 'aviso' + (erro ? ' err' : '');
  el.textContent = msg;
  $('#avisos').append(el);
  setTimeout(() => el.remove(), erro ? 8000 : 4500);
}
const falha = e => avisar(/fetch/i.test(e.message) ? 'Sem conexão com o servidor. Tente de novo.' : e.message || String(e), true);
const ok = r => { if (r.error) throw r.error; return r.data; };

// ---------------------------------------------------------------- acesso
async function entrar() {
  const {data: {session}} = await sb.auth.getSession();
  if (!session) { $('#app').hidden = true; $('#login').hidden = false; return; }
  if (!ok(await sb.rpc('pode_contas_pagar'))) {
    await sb.auth.signOut({scope: 'local'});
    $('#login').hidden = false;
    throw new Error('Este usuário não tem acesso ao contas a pagar.');
  }
  const email = session.user.email || '';
  usuario = email.endsWith('@fitthos.local') ? email.split('@')[0].replace(/^./, c => c.toUpperCase()) : email;
  $('#btn-sair').textContent = `Sair (${usuario})`;
  await carregar();
  $('#login').hidden = true;
  $('#app').hidden = false;
  mostrarLembretes(true);
}
$('#form-login').onsubmit = async e => {
  e.preventDefault();
  const f = e.target, b = f.querySelector('button'), er = $('#login-erro');
  b.disabled = true; er.hidden = true;
  try {
    // Usuário sem "@" (ex.: Fitthos) é um login interno: vira fitthos@fitthos.local.
    const login = f.email.value.trim().toLowerCase();
    const {error} = await sb.auth.signInWithPassword({email: login.includes('@') ? login : `${login}@fitthos.local`, password: f.senha.value});
    if (error) throw error.code === 'invalid_credentials' ? new Error('Usuário ou senha incorretos.') : error;
    f.senha.value = '';
    await entrar();
  } catch (x) { er.textContent = /fetch/i.test(x.message) ? 'Sem conexão com o servidor. Tente de novo.' : x.message; er.hidden = false; }
  finally { b.disabled = false; }
};
$('#btn-sair').onclick = async () => { await sb.auth.signOut({scope: 'local'}); location.reload(); };
$('#btn-senha').onclick = () => {
  dlg.innerHTML = `<form><h2>Trocar senha</h2>
    <label class="campo">Nova senha<input class="input" type="password" name="senha" minlength="8" autocomplete="new-password" required></label>
    <div class="rodape"><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primary">Salvar senha</button></div></form>`;
  aoSalvar(async f => { ok(await sb.auth.updateUser({password: f.senha.value})); return 'Senha alterada.'; }, false);
};

// ---------------------------------------------------------------- dados
async function carregar() {
  const todas = [];
  for (let i = 0; ; i += 1000) { // a API devolve no máximo 1000 linhas por vez
    const p = ok(await sb.from('contas_pagar').select('*').order('vencimento', {nullsFirst: false}).order('id').range(i, i + 999));
    todas.push(...p);
    if (p.length < 1000) break;
  }
  contas = todas.map(c => ({...c, valor: Number(c.valor), tags: c.tags || [], anexos: c.anexos || []}));
  danfes = await listarDanfes();
  const [u] = ok(await sb.from('contas_pagar_importacoes').select('gerado_em').order('gerado_em', {ascending: false}).limit(1));
  $('#ultima').textContent = u ? `Última importação de notas: arquivo de ${new Date(u.gerado_em).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'})}` : 'Nenhuma importação de notas ainda';
  const tags = todasTags(), atual = $('#f-tag').value;
  $('#f-tag').innerHTML = '<option value="">Todas as tags</option><option value="-">Sem tag</option>' + tags.map(t => `<option>${esc(t)}</option>`).join('');
  $('#f-tag').value = tags.includes(atual) || atual === '-' ? atual : '';
  $('#lista-tags').innerHTML = tags.map(t => `<option value="${esc(t)}">`).join('');
  for (const id of [...sel]) if (!contas.some(c => c.id === id)) sel.delete(id);
  desenhar();
  if (!$('#view-dash').hidden) desenharDash();
  if (!$('#view-cal').hidden) desenharCal();
  const n = lembretes().length;
  $('#btn-lembretes').innerHTML = `Lembretes${n ? `<span class="badge">${n}</span>` : ''}`;
}
const recarregar = () => carregar().catch(falha);

// ---------------------------------------------------------------- DANFE (armazenamento "danfes": <chave>.pdf)
async function listarDanfes() {
  const nomes = new Set();
  for (let i = 0; ; i += 1000) {
    const p = ok(await sb.storage.from('danfes').list('', {limit: 1000, offset: i, sortBy: {column: 'name', order: 'asc'}}));
    p.forEach(o => nomes.add(o.name.replace(/\.pdf$/, '')));
    if (p.length < 1000) break;
  }
  return nomes;
}
const temDanfe = c => c.nota_chave && danfes.has(c.nota_chave);
// Abre um arquivo guardado por um link temporário (10 min).
async function abrirArquivo(bucket, caminho, msgErro) {
  const janela = window.open('', '_blank'); // abre já no clique, senão o navegador bloqueia
  try {
    const {signedUrl} = ok(await sb.storage.from(bucket).createSignedUrl(caminho, 600));
    if (janela) janela.location = signedUrl; else location.href = signedUrl;
  } catch (x) {
    janela?.close();
    falha(new Error(msgErro));
  }
}
const verDanfe = chave => abrirArquivo('danfes', `${chave}.pdf`, 'Não foi possível abrir o DANFE. Exporte as notas de novo no sistema e importe aqui.');

// ---------------------------------------------------------------- anexos (armazenamento "anexos": <id da conta>/<arquivo>)
const TIPOS_ANEXO = {boleto: 'Boleto', comprovante: 'Comprovante', outro: 'Outro'};
const tamanho = n => n >= 1048576 ? `${(n / 1048576).toLocaleString('pt-BR', {maximumFractionDigits: 1})} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
const nomeSeguro = s => semAcento(s).replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '').slice(-60) || 'arquivo';
const MAX_ANEXO = 10 * 1024 * 1024;
// PDF vai como está; foto é reduzida (lado maior 1600 px, JPEG) para não pesar no armazenamento.
async function prepararArquivo(f) {
  if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
    if (f.size > MAX_ANEXO) throw new Error(`O PDF tem ${tamanho(f.size)}; o limite é 10 MB.`);
    return {blob: f, nome: f.name, tipo: 'application/pdf'};
  }
  if (!f.type.startsWith('image/')) throw new Error('Anexe um PDF ou uma foto (JPG ou PNG).');
  let img;
  try { img = await createImageBitmap(f); } catch { throw new Error('Não consegui ler esta imagem. Envie em JPG, PNG ou PDF.'); }
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const tela = Object.assign(document.createElement('canvas'), {width: Math.round(img.width * k), height: Math.round(img.height * k)});
  const ctx = tela.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, tela.width, tela.height);
  ctx.drawImage(img, 0, 0, tela.width, tela.height);
  const blob = await new Promise(r => tela.toBlob(r, 'image/jpeg', 0.78));
  // Imagem que já era pequena (ex.: print de tela) fica como está se a redução não ajudou.
  if (f.size <= blob.size && f.size <= 1.5 * 1024 * 1024 && ['image/jpeg', 'image/png', 'image/webp'].includes(f.type))
    return {blob: f, nome: f.name, tipo: f.type};
  return {blob, nome: f.name.replace(/\.[^.]+$/, '') + '.jpg', tipo: 'image/jpeg'};
}
// Lê a lista atual do banco antes de gravar, para não perder anexo enviado por outra pessoa ao mesmo tempo.
async function gravarAnexos(conta, mudar) {
  const [atual] = ok(await sb.from('contas_pagar').select('anexos').eq('id', conta.id));
  if (!atual) throw new Error('A conta não foi encontrada. Atualize a página.');
  const lista = mudar(atual.anexos || []);
  ok(await sb.from('contas_pagar').update({anexos: lista}).eq('id', conta.id).select('id'));
  conta.anexos = lista;
}
async function enviarAnexo(conta, arquivo, tipo) {
  const p = await prepararArquivo(arquivo);
  const caminho = `${conta.id}/${Date.now()}-${nomeSeguro(p.nome)}`;
  const {error} = await sb.storage.from('anexos').upload(caminho, p.blob, {contentType: p.tipo});
  if (error) throw new Error('Falha ao enviar o arquivo: ' + error.message);
  await gravarAnexos(conta, l => [...l, {caminho, nome: p.nome, tipo, tamanho: p.blob.size, enviado_em: new Date().toISOString()}]);
}
async function apagarAnexo(conta, caminho) {
  ok(await sb.storage.from('anexos').remove([caminho]));
  await gravarAnexos(conta, l => l.filter(a => a.caminho !== caminho));
}
// Antes de apagar contas de vez, apaga os arquivos delas.
async function apagarArquivosDe(lista) {
  const caminhos = lista.flatMap(c => (c.anexos || []).map(a => a.caminho));
  for (let i = 0; i < caminhos.length; i += 100) ok(await sb.storage.from('anexos').remove(caminhos.slice(i, i + 100)));
}
async function enviarDanfes(mapa, progresso) {
  const faltam = Object.keys(mapa).filter(k => /^\d{44}$/.test(k) && !danfes.has(k));
  let enviados = 0;
  for (const chave of faltam) {
    progresso(`Enviando DANFEs ${enviados + 1}/${faltam.length}…`);
    const bin = Uint8Array.from(atob(mapa[chave]), ch => ch.charCodeAt(0));
    const {error} = await sb.storage.from('danfes').upload(`${chave}.pdf`, new Blob([bin], {type: 'application/pdf'}), {contentType: 'application/pdf', upsert: true});
    if (error) throw new Error(`Falha ao enviar o DANFE ${chave}: ${error.message}`);
    danfes.add(chave);
    enviados++;
  }
  return enviados;
}

// Atualiza várias contas com o mesmo conteúdo (em lotes, para a URL não ficar grande demais).
async function atualizar(ids, patch) {
  let n = 0;
  for (let i = 0; i < ids.length; i += 80) n += ok(await sb.from('contas_pagar').update(patch).in('id', ids.slice(i, i + 80)).select('id')).length;
  return n;
}

// ---------------------------------------------------------------- abas
function mostrar(aba) {
  dica.hidden = true;
  for (const a of ['contas', 'dash', 'cal']) {
    $('#view-' + a).hidden = aba !== a;
    $('#aba-' + a).setAttribute('aria-selected', aba === a);
  }
  if (aba === 'dash') desenharDash();
  if (aba === 'cal') desenharCal();
}
$('#aba-contas').onclick = () => mostrar('contas');
$('#aba-dash').onclick = () => mostrar('dash');
$('#aba-cal').onclick = () => mostrar('cal');
// Celular: "Mais" mostra Relatórios, Importar notas, Trocar senha e Sair.
const abrirMais = sim => { $('#secundarias').classList.toggle('aberto', sim); $('#btn-mais').setAttribute('aria-expanded', sim); };
$('#btn-mais').onclick = () => abrirMais(!$('#secundarias').classList.contains('aberto'));
$('#secundarias').addEventListener('click', e => { if (e.target.closest('button')) abrirMais(false); });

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
        <td class="c-acao num"><button class="btn sm" data-abrir="${c.id}">${lixeira ? 'Ver' : c.pago_em ? 'Ver' : 'Pagar'}</button></td></tr>`;
    }).join('')}</tbody></table>`;
  const sl = l.filter(c => sel.has(c.id));
  $('#bulk').hidden = !sl.length;
  $('#bulk-info').textContent = `${sl.length} selecionada${sl.length === 1 ? '' : 's'} · ${brl(soma(sl))}`;
  $$('#bulk [data-ativas]').forEach(e => e.hidden = lixeira);
  $$('#bulk [data-lixeira]').forEach(e => e.hidden = !lixeira);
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
$('#btn-nova').onclick = () => abrir(null);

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
$('#b-excluir').onclick = e => {
  const n = sel.size;
  if (!confirm(`Mover ${n} conta(s) para a lixeira? Dá para restaurar depois.`)) return;
  emLote(e.target, async () => `${await atualizar([...sel], {ativo: false})} conta(s) movida(s) para a lixeira.`);
};
$('#b-restaurar').onclick = e => emLote(e.target, async () => `${await atualizar([...sel], {ativo: true})} conta(s) restaurada(s).`);
$('#b-apagar').onclick = e => {
  const manuais = selecionadas().filter(c => c.origem === 'manual'), notas = sel.size - manuais.length;
  if (!manuais.length) return avisar('Contas que vieram de nota não podem ser apagadas de vez: elas ficam na lixeira para não voltarem na importação.', true);
  if (!confirm(`Apagar de vez ${manuais.length} conta(s) sem nota? Não dá para desfazer.${notas ? `\n${notas} conta(s) de nota continuam na lixeira.` : ''}`)) return;
  emLote(e.target, async () => {
    await apagarArquivosDe(manuais);
    for (let i = 0; i < manuais.length; i += 80) ok(await sb.from('contas_pagar').delete().in('id', manuais.slice(i, i + 80).map(c => c.id)));
    return `${manuais.length} conta(s) apagada(s).`;
  });
};
$('#b-limpar').onclick = () => { sel.clear(); desenhar(); };

// ---------------------------------------------------------------- detalhes e edição
function aoSalvar(salvar, recarregaDepois = true) {
  const f = dlg.querySelector('form');
  dlg.querySelectorAll('[data-fechar]').forEach(b => b.onclick = () => dlg.close());
  f.onsubmit = async e => {
    e.preventDefault();
    const b = f.querySelector('.rodape .primary');
    b.disabled = true;
    try { const msg = await salvar(f); dlg.close(); avisar(msg); if (recarregaDepois) recarregar(); }
    catch (x) { falha(x); b.disabled = false; }
  };
  if (!dlg.open) dlg.showModal();
}

// c = conta existente; modelo = dados para uma conta nova (duplicar).
function abrir(c, modelo = null) {
  const v = c || modelo || {};
  const nota = c?.origem === 'nota';
  const naLixeira = c && !c.ativo;
  const campo = (rotulo, nome, valor, extra = '', cls = '') =>
    `<label class="campo ${cls}">${rotulo}<input class="input" name="${nome}" value="${esc(valor)}" ${extra}></label>`;
  const info = (rotulo, valor, cls = '') => valor ? `<div class="${cls}"><dt>${rotulo}</dt><dd>${esc(valor)}</dd></div>` : '';
  const formas = v.forma_pagamento && !FORMAS.includes(v.forma_pagamento) ? [v.forma_pagamento, ...FORMAS] : FORMAS;
  let tags = [...(v.tags || [])];
  dlg.innerHTML = `<form>
    <div><h2>${c ? esc(c.fornecedor) : modelo?.fornecedor ? 'Nova conta (cópia)' : 'Nova conta sem nota'}</h2>
      ${c ? `<div class="sub">${esc(docConta(c))}${c.total_parcelas > 1 ? ` · parcela ${c.parcela} de ${c.total_parcelas}` : ''} · alterada em ${new Date(c.atualizado_em).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'})}${naLixeira ? ' · <b>na lixeira</b>' : ''}</div>` : ''}</div>
    ${nota ? `<dl class="grade">
      ${info('Emissão da nota', dataBr(c.emissao))}${info('CNPJ / CPF', fmtDoc(c.fornecedor_doc))}
      ${info('Chave PIX encontrada na nota', c.pix_chave, 'largo')}${info('Chave de acesso', c.nota_chave, 'largo')}
      ${temDanfe(c) ? '' : '<div class="largo sub">O DANFE desta nota ainda não está no site: exporte as notas de novo no sistema e importe aqui.</div>'}</dl>` : ''}
    <div class="grade">
      ${campo('Fornecedor ou favorecido', 'fornecedor', v.fornecedor, 'required maxlength="200"', 'largo')}
      ${campo('Descrição', 'descricao', v.descricao, 'maxlength="300" placeholder="Ex.: aluguel de dezembro"', 'largo')}
      ${campo('Valor (R$)', 'valor', v.valor != null ? Number(v.valor).toFixed(2).replace('.', ',') : '', 'required inputmode="numeric" placeholder="0,00" autocomplete="off"')}
      ${campo('Vencimento', 'vencimento', v.vencimento, 'type="date"' + (nota ? '' : ' required'))}
      <label class="campo">Forma de pagamento<select class="input" name="forma_pagamento"><option value="">Não informada</option>${formas.map(f => `<option ${f === v.forma_pagamento ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></label>
      ${campo('Pago em', 'pago_em', c ? c.pago_em : '', 'type="date"')}
      <div class="campo largo" data-so-boleto>Linha digitável / nº do boleto${c?.total_parcelas > 1 ? ` (parcela ${c.parcela})` : ''}
        <div style="display:flex;gap:6px"><input class="input" name="boleto" value="${esc(v.boleto)}" maxlength="120" placeholder="Cole aqui a linha digitável" autocomplete="off">
        <button type="button" class="btn sm" id="d-copiar-boleto">Copiar</button></div></div>
      <div class="campo largo" id="d-parcelas"></div>
      ${campo(nota ? 'Número da nota' : 'Documento (opcional)', 'documento', v.documento, 'maxlength="80" placeholder="Nº do boleto, recibo…"')}
      ${nota ? '' : campo('CNPJ / CPF (opcional)', 'fornecedor_doc', fmtDoc(v.fornecedor_doc), 'maxlength="18"')}
      ${nota ? '' : campo('Data de emissão (opcional)', 'emissao', v.emissao, 'type="date"')}
      ${nota ? '' : campo('Chave PIX (opcional)', 'pix_chave', v.pix_chave, 'maxlength="200"', 'largo')}
      <div class="campo largo">Tags<div class="tag-editor" id="d-tags"></div></div>
      <div class="campo largo">Anexos (boleto, comprovante…)
        <div id="d-anexos"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-weight:400">
          <button type="button" class="btn sm" data-anexar="boleto">+ Boleto</button>
          <button type="button" class="btn sm" data-anexar="comprovante">+ Comprovante</button>
          <button type="button" class="btn sm" data-anexar="outro">+ Outro arquivo</button>
          <span class="sub">PDF ou foto (fotos são reduzidas automaticamente)</span>
        </div>
        <input type="file" id="d-arquivo" accept="application/pdf,image/*" multiple hidden>
      </div>
      <label class="campo largo">Observações<textarea class="input" name="observacoes" rows="2" maxlength="2000">${esc(v.observacoes)}</textarea></label>
    </div>
    <div class="rodape">
      <span class="esq">${!c ? '' : naLixeira
        ? `<button type="button" class="btn primary" id="d-restaurar">Restaurar</button>${nota ? '' : '<button type="button" class="btn danger" id="d-apagar">Apagar de vez</button>'}`
        : `<button type="button" class="btn danger" id="d-excluir">Excluir</button><button type="button" class="btn" id="d-duplicar" title="Cria uma conta nova igual, com vencimento um mês depois">Duplicar</button>`}${
        c && temDanfe(c) ? `<button type="button" class="btn" data-danfe="${esc(c.nota_chave)}">Ver DANFE</button>` : ''}</span>
      <button type="button" class="btn" data-fechar>Cancelar</button>
      ${c && !naLixeira ? `<button type="button" class="btn" id="d-pago">${c.pago_em ? 'Desfazer pagamento' : 'Pago hoje'}</button>` : ''}
      <button class="btn primary">${c ? 'Salvar' : 'Lançar conta'}</button>
    </div></form>`;

  const editor = $('#d-tags');
  const desenharTags = () => {
    editor.innerHTML = tags.map((t, i) => `<span class="tag">${esc(t)}<button type="button" data-rm="${i}" aria-label="Tirar a tag ${esc(t)}">×</button></span>`).join('')
      + '<input list="lista-tags" placeholder="Digite e tecle Enter" aria-label="Nova tag">';
    const inp = editor.querySelector('input');
    inp.onkeydown = e => {
      if ((e.key === 'Enter' || e.key === ',') && inp.value.trim()) { e.preventDefault(); addTag(inp.value); }
      else if (e.key === 'Enter') e.preventDefault();
      else if (e.key === 'Backspace' && !inp.value && tags.length) { tags.pop(); desenharTags(); }
    };
    inp.onchange = () => { if (inp.value.trim() && todasTags().includes(inp.value.trim())) addTag(inp.value); };
  };
  const addTag = t => { t = limparTag(t); if (t && !tags.includes(t)) tags.push(t); desenharTags(); editor.querySelector('input').focus(); };
  editor.onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { tags.splice(+b.dataset.rm, 1); desenharTags(); } else editor.querySelector('input').focus(); };
  desenharTags();
  mascaraValor(dlg.querySelector('[name="valor"]'));

  // Boleto: linha digitável e parcelas (cada parcela vira uma conta, com lembrete e calendário próprios).
  const form = dlg.querySelector('form');
  const irmas = c && c.total_parcelas > 1 ? parcelasDe(c) : [];
  const podeDividir = !naLixeira && !c?.pago_em && (!c || c.total_parcelas === 1);
  let divisao = null; // [{vencimento, valor, boleto}] enquanto estiver dividindo
  const valorTotal = () => lerValor(form.valor.value || '') || 0;
  function gerarParcelas(n, primeiro, intervalo) {
    const total = Math.round(valorTotal() * 100), base = Math.floor(total / n), resto = total - base * n;
    return Array.from({length: n}, (_, i) => ({
      vencimento: !primeiro ? '' : intervalo === 'mensal' ? somaMeses(primeiro, i) : maisDias(primeiro, i * +intervalo),
      valor: (base + (i === 0 ? resto : 0)) / 100,
      boleto: divisao?.[i]?.boleto || (i === 0 ? form.boleto.value : ''),
    }));
  }
  function desenharParcelas() {
    const boleto = form.forma_pagamento.value === 'Boleto';
    dlg.querySelector('[data-so-boleto]').hidden = !boleto || !!divisao;
    for (const n of ['valor', 'vencimento']) form[n].disabled = !!divisao;
    const caixa = $('#d-parcelas');
    if (irmas.length) {
      caixa.hidden = false;
      caixa.innerHTML = `Parcelas desta compra (${irmas.length}) · total ${brl(irmas.reduce((a, x) => a + x.valor, 0))}
        <div style="font-weight:400">${irmas.map(x => `<div class="item-dia" data-ir-parcela="${x.id}" style="${x.id === c.id ? 'background:var(--primary-soft);border-radius:6px;padding:8px 6px' : ''}">
          <div class="info"><div class="strong" style="color:var(--text)">Parcela ${x.parcela} de ${x.total_parcelas}${x.id === c.id ? ' (esta)' : ''}</div>
          <div class="sub">Vence ${dataBr(x.vencimento)}${x.boleto ? ' · ' + esc(x.boleto.slice(0, 24)) + (x.boleto.length > 24 ? '…' : '') : ''}</div></div>
          <div class="num"><div class="strong" style="color:var(--text)">${brl(x.valor)}</div><span class="pill" style="--c:${SITUACAO[situacao(x)][1]}">${SITUACAO[situacao(x)][0]}</span></div></div>`).join('')}</div>`;
      return;
    }
    caixa.hidden = !boleto || !podeDividir;
    if (caixa.hidden) return;
    if (!divisao) {
      caixa.innerHTML = `Parcelas do boleto
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-weight:400"><button type="button" class="btn sm" id="p-dividir">Dividir em parcelas…</button>
        <span class="sub">Ex.: 30/60/90 dias. Cada parcela fica com vencimento, valor e linha digitável próprios.</span></div>`;
      return;
    }
    const soma = divisao.reduce((a, p) => a + p.valor, 0), dif = Math.round((soma - valorTotal()) * 100) / 100;
    caixa.innerHTML = `Parcelas do boleto
      <div style="display:grid;gap:8px;font-weight:400;background:var(--surface-2);border-radius:10px;padding:10px 12px">
        <div class="p-cab" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">
          <label class="campo">Quantidade<input class="input" type="number" id="p-n" min="2" max="48" value="${divisao.length}" style="width:90px"></label>
          <label class="campo">1º vencimento<input class="input" type="date" id="p-primeiro" value="${esc(divisao[0].vencimento)}"></label>
          <label class="campo">Intervalo<select class="input" id="p-intervalo">${[['mensal', 'Todo mês'], ['30', 'A cada 30 dias'], ['28', 'A cada 28 dias'], ['15', 'A cada 15 dias'], ['7', 'Toda semana']]
            .map(([k, t]) => `<option value="${k}" ${k === (divisao.intervalo || 'mensal') ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <button type="button" class="btn sm ghost" id="p-cancelar" style="margin-left:auto">Não dividir</button>
        </div>
        <table class="mini parcelas"><thead><tr><th>#</th><th>Vencimento</th><th>Valor</th><th>Linha digitável / nº do boleto</th></tr></thead><tbody>
          ${divisao.map((p, i) => `<tr><td>${i + 1}</td>
            <td><input class="input sm" type="date" data-p="${i}" data-campo="vencimento" value="${esc(p.vencimento)}" required></td>
            <td><input class="input sm" data-p="${i}" data-campo="valor" value="${fmtValor(p.valor)}" inputmode="numeric" style="width:110px"></td>
            <td><input class="input sm" data-p="${i}" data-campo="boleto" value="${esc(p.boleto)}" maxlength="120" style="width:100%" placeholder="Linha digitável (opcional)" aria-label="Linha digitável da parcela ${i + 1}"></td></tr>`).join('')}
        </tbody></table>
        <div class="sub" id="p-soma">${somaTexto(soma, dif)}</div>
      </div>`;
    caixa.querySelectorAll('[data-campo="valor"]').forEach(mascaraValor);
  }
  const somaTexto = (soma, dif) => `Soma das parcelas: <b>${brl(soma)}</b> · valor da conta: ${brl(valorTotal())}${
    Math.abs(dif) >= 0.01 ? ` · <b style="color:var(--danger)">diferença de ${brl(dif)}</b> (pode ser juros ou desconto)` : ' ✓'}`;
  const regerar = () => {
    const n = Math.min(48, Math.max(2, parseInt($('#p-n').value) || 2)), intervalo = $('#p-intervalo').value;
    divisao = Object.assign(gerarParcelas(n, $('#p-primeiro').value, intervalo), {intervalo});
    desenharParcelas();
  };
  $('#d-parcelas').addEventListener('click', e => {
    const ir = e.target.closest('[data-ir-parcela]');
    if (ir && ir.dataset.irParcela !== c.id) abrir(contas.find(x => x.id === ir.dataset.irParcela));
    else if (e.target.id === 'p-dividir') {
      if (!(valorTotal() > 0)) { avisar('Informe primeiro o valor total da conta.', true); return form.valor.focus(); }
      divisao = Object.assign(gerarParcelas(3, form.vencimento.value || somaDias(30), 'mensal'), {intervalo: 'mensal'});
      desenharParcelas();
    } else if (e.target.id === 'p-cancelar') { divisao = null; desenharParcelas(); }
  });
  $('#d-parcelas').addEventListener('change', e => { if (['p-n', 'p-primeiro', 'p-intervalo'].includes(e.target.id)) regerar(); });
  $('#d-parcelas').addEventListener('input', e => {
    const i = e.target.dataset.p;
    if (i == null) return;
    const campo = e.target.dataset.campo;
    divisao[+i][campo] = campo === 'valor' ? (lerValor(e.target.value) || 0) : e.target.value.trim();
    const soma = divisao.reduce((a, p) => a + p.valor, 0);
    $('#p-soma').innerHTML = somaTexto(soma, Math.round((soma - valorTotal()) * 100) / 100);
  });
  form.forma_pagamento.addEventListener('change', () => { if (form.forma_pagamento.value !== 'Boleto') divisao = null; desenharParcelas(); });
  $('#d-copiar-boleto').onclick = () => copiar(form.boleto.value);
  desenharParcelas();

  // Anexos: conta existente envia na hora; conta nova guarda na fila e envia depois de lançar.
  const pendentes = [];
  let tipoAnexo = 'boleto';
  const desenharAnexos = () => {
    const linha = (rotulo, nome, extra, acoes) => `<div class="item-dia" style="cursor:default">
      <span class="tag">${rotulo}</span><div class="info"><div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;color:var(--text)">${esc(nome)}</div><div class="sub">${extra}</div></div>${acoes}</div>`;
    $('#d-anexos').innerHTML = (c?.anexos || []).map(a => linha(TIPOS_ANEXO[a.tipo] || 'Outro', a.nome,
        `${tamanho(a.tamanho || 0)} · ${new Date(a.enviado_em).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'})}`,
        `<button type="button" class="btn sm" data-anexo-abrir="${esc(a.caminho)}">Abrir</button><button type="button" class="btn sm ghost danger" data-anexo-apagar="${esc(a.caminho)}" aria-label="Apagar anexo">×</button>`)).join('')
      + pendentes.map((p, i) => linha(TIPOS_ANEXO[p.tipo], p.arquivo.name, 'será enviado ao lançar a conta',
        `<button type="button" class="btn sm ghost danger" data-pendente="${i}" aria-label="Tirar">×</button>`)).join('')
      || '<div class="sub" style="font-weight:400">Nenhum anexo.</div>';
  };
  desenharAnexos();
  dlg.querySelectorAll('[data-anexar]').forEach(b => b.onclick = () => { tipoAnexo = b.dataset.anexar; $('#d-arquivo').click(); });
  $('#d-arquivo').onchange = async e => {
    const arquivos = [...e.target.files];
    e.target.value = '';
    if (!c) { pendentes.push(...arquivos.map(arquivo => ({arquivo, tipo: tipoAnexo}))); return desenharAnexos(); }
    for (const [i, arq] of arquivos.entries()) {
      $('#d-anexos').insertAdjacentHTML('beforeend', `<div class="sub" id="d-enviando">Enviando ${arquivos.length > 1 ? `${i + 1}/${arquivos.length} ` : ''}${esc(arq.name)}…</div>`);
      try { await enviarAnexo(c, arq, tipoAnexo); } catch (x) { falha(x); }
      $('#d-enviando')?.remove();
      desenharAnexos();
    }
    desenhar();
    avisar('Anexo guardado.');
  };
  $('#d-anexos').onclick = async e => {
    const ab = e.target.closest('[data-anexo-abrir]'), ap = e.target.closest('[data-anexo-apagar]'), pe = e.target.closest('[data-pendente]');
    if (ab) abrirArquivo('anexos', ab.dataset.anexoAbrir, 'Não foi possível abrir o anexo.');
    else if (pe) { pendentes.splice(+pe.dataset.pendente, 1); desenharAnexos(); }
    else if (ap) {
      const a = c.anexos.find(x => x.caminho === ap.dataset.anexoApagar);
      if (!confirm(`Apagar o anexo “${a?.nome}”? Não dá para desfazer.`)) return;
      try { await apagarAnexo(c, ap.dataset.anexoApagar); desenharAnexos(); desenhar(); avisar('Anexo apagado.'); } catch (x) { falha(x); }
    }
  };

  aoSalvar(async f => {
    const pendente = editor.querySelector('input').value;
    if (limparTag(pendente)) addTag(pendente);
    const d = {};
    for (const [k, val] of new FormData(f)) d[k] = val.trim() || null;
    if (!d.fornecedor) throw new Error('Informe o fornecedor ou favorecido.');
    if ('fornecedor_doc' in d) d.fornecedor_doc = d.fornecedor_doc ? d.fornecedor_doc.replace(/\D/g, '') : null;
    d.tags = tags;
    if (d.forma_pagamento !== 'Boleto' && !divisao) delete d.boleto; // campo escondido: não mexe no que estiver gravado
    if (divisao) return salvarDivisao(d);
    d.valor = lerValor(d.valor || '');
    if (!(d.valor >= 0) || (!nota && !(d.valor > 0))) throw new Error('Valor inválido. Use, por exemplo, 1.234,56.');
    const r = ok(await (c ? sb.from('contas_pagar').update(d).eq('id', c.id) : sb.from('contas_pagar').insert(d)).select('id'));
    if (!r.length) throw new Error('A conta não foi encontrada. Atualize a página.');
    if (!c && pendentes.length) {
      const nova = {id: r[0].id, anexos: []};
      let falhas = 0;
      for (const p of pendentes) try { await enviarAnexo(nova, p.arquivo, p.tipo); } catch { falhas++; }
      if (falhas) return `Conta lançada, mas ${falhas} anexo(s) não foram enviados. Abra a conta e anexe de novo.`;
      return `Conta lançada com ${pendentes.length} anexo(s).`;
    }
    return c ? 'Conta salva.' : 'Conta lançada.';
  });

  // A conta vira a parcela 1; as demais são criadas com os mesmos dados e ficam ligadas pelo "grupo".
  async function salvarDivisao(d) {
    divisao.forEach((p, i) => {
      if (!p.vencimento) throw new Error(`Informe o vencimento da parcela ${i + 1}.`);
      if (!(p.valor > 0)) throw new Error(`Informe o valor da parcela ${i + 1}.`);
    });
    const n = divisao.length;
    delete d.boleto;
    const comum = c ? {origem: c.origem, nota_chave: c.nota_chave, fornecedor_doc: c.fornecedor_doc, emissao: c.emissao,
      pix_chave: c.pix_chave, documento: c.documento, ...d} : {...d};
    const linha = (p, i) => ({...comum, parcela: i + 1, total_parcelas: n, valor: p.valor, vencimento: p.vencimento,
      boleto: p.boleto || null, vencimento_da_nota: false, ...(i > 0 && {pago_em: null})});
    let primeira;
    if (c) {
      const r = ok(await sb.from('contas_pagar').update({...d, ...linha(divisao[0], 0), grupo: c.id}).eq('id', c.id).select('id'));
      if (!r.length) throw new Error('A conta não foi encontrada. Atualize a página.');
      primeira = c.id;
    } else {
      primeira = ok(await sb.from('contas_pagar').insert(linha(divisao[0], 0)).select('id'))[0].id;
      ok(await sb.from('contas_pagar').update({grupo: primeira}).eq('id', primeira).select('id'));
    }
    const resto = divisao.slice(1).map((p, k) => ({...linha(p, k + 1), grupo: primeira,
      chave_origem: c?.chave_origem ? `${c.chave_origem}/p${k + 2}de${n}` : null}));
    ok(await sb.from('contas_pagar').insert(resto).select('id'));
    if (!c && pendentes.length) {
      const nova = {id: primeira, anexos: []};
      for (const p of pendentes) try { await enviarAnexo(nova, p.arquivo, p.tipo); } catch { /* fica sem o anexo */ }
    }
    return `Conta dividida em ${n} parcelas.`;
  }
  const acao = (id, fn) => { if ($(id)) $(id).onclick = async () => { try { const msg = await fn(); if (msg) { dlg.close(); avisar(msg); recarregar(); } } catch (x) { falha(x); } }; };
  if (c && !naLixeira) $('#d-pago').onclick = () => {
    const f = dlg.querySelector('form');
    f.pago_em.value = c.pago_em ? '' : hoje();
    f.requestSubmit();
  };
  acao('#d-excluir', async () => (await atualizar([c.id], {ativo: false})) && 'Conta movida para a lixeira.');
  acao('#d-restaurar', async () => (await atualizar([c.id], {ativo: true})) && 'Conta restaurada.');
  acao('#d-apagar', async () => {
    if (!confirm(`Apagar de vez a conta de ${c.fornecedor} (${brl(c.valor)})${c.anexos.length ? ` e os ${c.anexos.length} anexo(s)` : ''}? Não dá para desfazer.`)) return;
    await apagarArquivosDe([c]);
    ok(await sb.from('contas_pagar').delete().eq('id', c.id));
    return 'Conta apagada.';
  });
  if ($('#d-duplicar')) $('#d-duplicar').onclick = () => abrir(null, {
    fornecedor: c.fornecedor, descricao: c.descricao, valor: c.valor, vencimento: dataMaisMes(c.vencimento),
    forma_pagamento: c.forma_pagamento, documento: c.origem === 'manual' ? c.documento : '', fornecedor_doc: c.fornecedor_doc,
    pix_chave: c.pix_chave, tags: c.tags, observacoes: c.observacoes,
  });
}

// ---------------------------------------------------------------- dashboard
const hojeMes = hoje().slice(0, 7);
$('#d-de').value = mesMais(hojeMes, -5);
$('#d-ate').value = mesMais(hojeMes, 2);
$('#d-de').oninput = $('#d-ate').oninput = () => desenharDash();

// Escala "redonda" para o eixo: 4 a 5 linhas.
function escala(max) {
  const bruto = max / 4, pot = 10 ** Math.floor(Math.log10(bruto || 1));
  const passo = [1, 2, 2.5, 5, 10].map(m => m * pot).find(p => p >= bruto);
  return {passo, topo: Math.ceil(max / passo) * passo || passo};
}

function graficoMeses(meses) {
  const max = Math.max(0, ...meses.map(m => m.pago + m.aberto));
  if (!max) return '<div class="vazio" style="padding:24px">Nenhuma conta com vencimento neste período.</div>';
  const {passo, topo} = escala(max), linhas = [];
  for (let v = 0; v <= topo + passo / 2; v += passo) linhas.push(v);
  const pct = v => (v / topo * 100).toFixed(3) + '%';
  return `<div class="colunas">
    <div class="eixo-y">${linhas.map(v => `<span style="bottom:${pct(v)}">${compacto(v)}</span>`).join('')}</div>
    <div class="plot">${linhas.slice(1).map(v => `<div class="gl" style="bottom:${pct(v)}"></div>`).join('')}
      ${meses.map(m => {
        const topoS1 = !m.aberto;
        return `<button class="col" data-mes="${m.mes}" aria-label="${mesBr(m.mes)}: pago ${brl(m.pago)}, a pagar ${brl(m.aberto)}"
          data-dica="${esc(`${mesBr(m.mes)}\nPago: ${brl(m.pago)}\nA pagar: ${brl(m.aberto)}\nTotal: ${brl(m.pago + m.aberto)} (${m.qtd} conta${m.qtd === 1 ? '' : 's'})`)}">
          ${m.aberto ? `<span class="seg s2 topo" style="height:${pct(m.aberto)}"></span>` : ''}
          ${m.pago ? `<span class="seg s1 ${topoS1 ? 'topo' : ''}" style="height:${pct(m.pago)}"></span>` : ''}</button>`;
      }).join('')}</div>
    <div class="eixo-x">${meses.map(m => `<span>${MESES[+m.mes.slice(5, 7) - 1]}<span class="ano">/${m.mes.slice(2, 4)}</span></span>`).join('')}</div>
  </div>
  <details class="tabela"><summary>Ver como tabela</summary><table class="mini"><thead><tr><th>Mês</th><th class="num">Pago</th><th class="num">A pagar</th><th class="num">Total</th></tr></thead>
    <tbody>${meses.map(m => `<tr><td>${mesBr(m.mes)}</td><td class="num">${brl(m.pago)}</td><td class="num">${brl(m.aberto)}</td><td class="num">${brl(m.pago + m.aberto)}</td></tr>`).join('')}</tbody></table></details>`;
}

// itens: [{nome, valor, qtd, filtro}] já ordenados; vira top N + "Outros".
function barras(itens, n = 8, vazio = 'Nada no período.') {
  if (!itens.length) return `<div class="vazio" style="padding:24px">${vazio}</div>`;
  let lista = itens;
  if (itens.length > n) {
    const resto = itens.slice(n - 1);
    lista = [...itens.slice(0, n - 1), {nome: `Outros (${resto.length})`, valor: resto.reduce((a, i) => a + i.valor, 0), qtd: resto.reduce((a, i) => a + i.qtd, 0), outros: true}];
  }
  const max = Math.max(...lista.map(i => i.valor)) || 1;
  return `<div class="hbarras">${lista.map(i => `<button class="hb ${i.outros ? 'outros' : ''}" ${i.filtro ? `data-filtro='${esc(JSON.stringify(i.filtro))}'` : ''}
      data-dica="${esc(`${i.nome}\n${brl(i.valor)} · ${i.qtd} conta${i.qtd === 1 ? '' : 's'}`)}">
      <span class="nome" title="${esc(i.nome)}">${esc(i.nome)}</span>
      <span class="trilho"><span class="barra" style="width:${(i.valor / max * 100).toFixed(2)}%"></span></span>
      <span class="val">${compacto(i.valor)}</span></button>`).join('')}</div>`;
}

function agrupar(lista, chave) {
  const m = new Map();
  for (const c of lista) for (const k of [].concat(chave(c))) {
    const g = m.get(k) || {nome: k, valor: 0, qtd: 0};
    g.valor += c.valor; g.qtd++;
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => b.valor - a.valor);
}

function desenharDash() {
  let de = $('#d-de').value || mesMais(hojeMes, -5), ate = $('#d-ate').value || mesMais(hojeMes, 2);
  if (de > ate) [de, ate] = [ate, de];
  const ini = de + '-01', fim = fimDoMes(ate);
  const at = ativas(), abertas = at.filter(c => !c.pago_em);
  const periodo = at.filter(c => c.vencimento && c.vencimento >= ini && c.vencimento <= fim);
  const soma = l => l.reduce((a, c) => a + c.valor, 0);
  const pagasPeriodo = at.filter(c => c.pago_em && c.pago_em >= ini && c.pago_em <= fim);
  const tile = (nome, valor, sub, acao) => `<button class="card" ${acao}><div class="sub">${nome}</div><div class="value">${valor}</div><div class="sub">${sub}</div></button>`;
  const vencidas = abertas.filter(c => situacao(c) === 'vencida');
  $('#d-cards').innerHTML =
    tile('Em aberto (tudo)', brl(soma(abertas)), `${abertas.length} contas`, 'data-ir="aberto"')
    + tile('Vencidas', brl(soma(vencidas)), `${vencidas.length} contas`, 'data-ir="vencida"')
    + tile('Vencem em 30 dias', brl(soma(abertas.filter(noPrazo30))), `${abertas.filter(noPrazo30).length} contas`, 'data-ir="30"')
    + tile('Pago no período', brl(soma(pagasPeriodo)), `${pagasPeriodo.length} contas · ${mesBr(de)} a ${mesBr(ate)}`, 'data-ir="paga"');

  const meses = [];
  for (let m = de; m <= ate; m = mesMais(m, 1)) {
    const l = periodo.filter(c => c.vencimento.startsWith(m));
    meses.push({mes: m, pago: soma(l.filter(c => c.pago_em)), aberto: soma(l.filter(c => !c.pago_em)), qtd: l.length});
  }
  const semVenc = abertas.filter(c => !c.vencimento);
  const forn = agrupar(abertas, c => c.fornecedor).map(g => ({...g, filtro: {busca: g.nome, situacao: 'aberto'}}));
  const formas = agrupar(periodo, c => c.forma_pagamento || 'Não informada')
    .map(g => ({...g, filtro: {busca: g.nome === 'Não informada' ? '' : g.nome, situacao: '', de: ini, ate: fim}}));
  const tags = agrupar(periodo, c => c.tags.length ? c.tags : ['Sem tag'])
    .map(g => ({...g, filtro: {tag: g.nome === 'Sem tag' ? '-' : g.nome, situacao: '', de: ini, ate: fim}}));
  const proximas = abertas.filter(c => c.vencimento && c.vencimento <= somaDias(15)).sort((a, b) => a.vencimento.localeCompare(b.vencimento));

  $('#d-corpo').innerHTML = `
    <section class="quadro largo"><div class="cab"><div><h2>Vencimentos por mês</h2><div class="sub">Valor das contas pelo mês de vencimento${semVenc.length ? ` · ${semVenc.length} conta(s) em aberto sem vencimento (${brl(soma(semVenc))}) não aparecem` : ''}</div></div>
      <div class="legenda"><span><i style="--c:var(--s1)"></i>Pago</span><span><i style="--c:var(--s2)"></i>A pagar</span></div></div>
      ${graficoMeses(meses)}</section>
    <section class="quadro"><div><h2>Maiores fornecedores em aberto</h2><div class="sub">Tudo que falta pagar, qualquer vencimento</div></div>${barras(forn, 8, 'Nenhuma conta em aberto.')}</section>
    <section class="quadro"><div><h2>Vencidas e próximos 15 dias</h2><div class="sub">Em aberto, por data de vencimento</div></div>${proximas.length
      ? `<table class="mini"><tbody>${proximas.slice(0, 10).map(c => `<tr data-abrir="${c.id}" style="cursor:pointer"><td style="white-space:nowrap">${
          situacao(c) === 'vencida' ? `<span class="pill" style="--c:#dc2626">${dataBr(c.vencimento)}</span>` : dataBr(c.vencimento)}</td>
          <td><div class="strong">${esc(c.fornecedor)}</div></td><td class="num">${brl(c.valor)}</td></tr>`).join('')}</tbody></table>${
          proximas.length > 10 ? `<button class="btn sm ghost" data-ir="aberto">Ver todas as ${proximas.length}</button>` : ''}`
      : '<div class="vazio" style="padding:24px">Nada vencido nem vencendo nos próximos 15 dias.</div>'}</section>
    <section class="quadro"><div><h2>Formas de pagamento</h2><div class="sub">Contas com vencimento no período</div></div>${barras(formas)}</section>
    <section class="quadro"><div><h2>Por tag</h2><div class="sub">Contas com vencimento no período; uma conta com duas tags conta nas duas</div></div>${barras(tags)}</section>`;
}

// Leva para a lista com os filtros do clique.
function irParaLista(f) {
  for (const id of ['#busca', '#origem', '#f-tag', '#de', '#ate']) $(id).value = '';
  $('#situacao').value = f.situacao ?? 'aberto';
  if (f.busca) $('#busca').value = f.busca;
  if (f.tag) $('#f-tag').value = f.tag;
  if (f.de) $('#de').value = f.de;
  if (f.ate) $('#ate').value = f.ate;
  sel.clear();
  mostrar('contas');
  desenhar();
  window.scrollTo({top: 0});
}
$('#view-dash').addEventListener('click', e => {
  const ir = e.target.closest('[data-ir]'), mes = e.target.closest('[data-mes]'), f = e.target.closest('[data-filtro]'), ab = e.target.closest('[data-abrir]');
  if (ir) irParaLista({situacao: ir.dataset.ir});
  else if (mes) irParaLista({situacao: '', de: mes.dataset.mes + '-01', ate: fimDoMes(mes.dataset.mes)});
  else if (f) irParaLista(JSON.parse(f.dataset.filtro));
  else if (ab) abrir(contas.find(c => c.id === ab.dataset.abrir));
});
// Dica (tooltip) dos gráficos
const dica = $('#dica');
function mostrarDica(el, x, y) {
  dica.textContent = el.dataset.dica;
  dica.hidden = false;
  const r = dica.getBoundingClientRect();
  dica.style.left = Math.min(x + 14, innerWidth - r.width - 8) + 'px';
  dica.style.top = (y + 16 + r.height > innerHeight ? y - r.height - 10 : y + 16) + 'px';
}
// Só com mouse: no toque a dica ficaria presa na tela depois do toque.
$('#view-dash').addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const el = e.target.closest('[data-dica]'); el ? mostrarDica(el, e.clientX, e.clientY) : (dica.hidden = true); });
$('#view-dash').addEventListener('pointerleave', () => dica.hidden = true);
$('#view-dash').addEventListener('focusin', e => { const el = e.target.closest('[data-dica]'); if (el) { const r = el.getBoundingClientRect(); mostrarDica(el, r.left, r.bottom); } });
$('#view-dash').addEventListener('focusout', () => dica.hidden = true);

// ---------------------------------------------------------------- lembretes
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const diaSemana = s => new Date(s + 'T12:00').getDay();
const maisDias = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return iso(d); };
// Avisa no dia anterior; vencimento no sábado ou domingo é avisado na quinta.
const diaLembrete = v => maisDias(v, ({6: -2, 0: -3})[diaSemana(v)] ?? -1);
// Contas em aberto cujo dia de lembrete já chegou e que ainda não venceram (o aviso fica até o vencimento).
const lembretes = () => ativas().filter(c => !c.pago_em && c.vencimento && c.vencimento >= hoje() && diaLembrete(c.vencimento) <= hoje())
  .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || b.valor - a.valor);
const nomeDia = s => s === hoje() ? `Hoje (${DIAS[diaSemana(s)]}, ${dataBr(s).slice(0, 5)})`
  : s === maisDias(hoje(), 1) ? `Amanhã (${DIAS[diaSemana(s)]}, ${dataBr(s).slice(0, 5)})`
  : `${DIAS[diaSemana(s)].replace(/^./, x => x.toUpperCase())}, ${dataBr(s)}`;

function itemConta(c, comPagar = true) {
  const [nome, cor] = SITUACAO[situacao(c)];
  return `<div class="item-dia" data-abrir="${c.id}">
    <div class="info"><div class="strong nome-2l">${esc(c.fornecedor)}</div>
      <div class="sub">${esc(docConta(c))}${c.forma_pagamento ? ' · ' + esc(c.forma_pagamento) : ''}${c.pago_em ? ` · paga em ${dataBr(c.pago_em)}` : ''}${
        temDanfe(c) ? ` · <button type="button" class="btn sm ghost" data-danfe="${esc(c.nota_chave)}" style="padding:0 4px">DANFE</button>` : ''}</div></div>
    <div class="num"><div class="strong">${brl(c.valor)}</div>${c.pago_em || !comPagar ? `<span class="pill" style="--c:${cor}">${nome}</span>`
      : `<button type="button" class="btn sm b-pagar" data-pagar="${c.id}" title="Marca como paga com a data de hoje">Pagar</button>`}</div></div>`;
}
// "Pagar" rápido pede um segundo toque, para não registrar pagamento sem querer (no celular é fácil tocar rolando a tela).
function confirmouPagar(b) {
  if (b.dataset.conf) return true;
  b.dataset.conf = '1';
  b.textContent = 'Confirmar';
  b.classList.add('primary');
  setTimeout(() => { if (b.isConnected && !b.disabled) { delete b.dataset.conf; b.textContent = 'Pagar'; b.classList.remove('primary'); } }, 4000);
  return false;
}
async function pagarHoje(id) {
  await atualizar([id], {pago_em: hoje()});
  avisar('Pagamento registrado com a data de hoje.');
  await carregar();
}

function mostrarLembretes(automatico = false) {
  const l = lembretes(), vencidas = ativas().filter(c => situacao(c) === 'vencida');
  if (automatico && !l.length) return;
  const porDia = new Map();
  for (const c of l) porDia.set(c.vencimento, [...(porDia.get(c.vencimento) || []), c]);
  const soma = x => x.reduce((a, c) => a + c.valor, 0);
  const plural = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`;
  dlg.innerHTML = `<form method="dialog" class="lembretes">
    <div><h2>Lembretes de hoje</h2>
      <div class="l-total">${l.length ? `<b>${brl(soma(l))}</b><span class="sub">${plural(l.length, 'conta')} a pagar</span>` : '<span class="sub">Nada para lembrar hoje.</span>'}</div></div>
    ${vencidas.length ? `<div class="erro l-vencidas"><span><b>${plural(vencidas.length, 'conta')} vencida${vencidas.length === 1 ? '' : 's'} sem pagar</b><br>${brl(soma(vencidas))}</span>
      <button type="button" class="btn sm" id="l-vencidas">Ver vencidas</button></div>` : ''}
    ${[...porDia].map(([d, itens]) => `<section class="lembrete-grupo"><h3><span>Vence ${nomeDia(d).replace(/^./, x => x.toLowerCase())}</span><span class="num">${brl(soma(itens))}</span></h3>
      ${itens.map(c => itemConta(c)).join('')}</section>`).join('')}
    <div class="sub">O aviso aparece no dia anterior ao vencimento; o que vence no sábado ou domingo é avisado na quinta. Toque numa conta para abrir.</div>
    <div class="rodape fixo"><button type="button" class="btn" id="l-cal">Ver no calendário</button><button class="btn primary">Ok</button></div></form>`;
  dlg.querySelector('form').onclick = async e => {
    const p = e.target.closest('[data-pagar]'), ab = e.target.closest('[data-abrir]');
    if (p && !confirmouPagar(p)) return;
    if (p) { p.disabled = true; try { await pagarHoje(p.dataset.pagar); mostrarLembretes(); } catch (x) { falha(x); p.disabled = false; } }
    else if (e.target.id === 'l-vencidas') { dlg.close(); irParaLista({situacao: 'vencida'}); }
    else if (e.target.id === 'l-cal') { dlg.close(); calMes = hoje().slice(0, 7); calDia = l[0]?.vencimento || hoje(); mostrar('cal'); }
    else if (ab) { dlg.close(); abrir(contas.find(c => c.id === ab.dataset.abrir)); }
  };
  if (!dlg.open) dlg.showModal();
}
$('#btn-lembretes').onclick = () => mostrarLembretes();

// ---------------------------------------------------------------- calendário
const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
let calMes = hoje().slice(0, 7), calDia = hoje();
function desenharCal() {
  const ini = calMes + '-01', fim = fimDoMes(calMes);
  const porDia = new Map();
  for (const c of ativas()) if (c.vencimento) porDia.set(c.vencimento, [...(porDia.get(c.vencimento) || []), c]);
  const soma = x => x.reduce((a, c) => a + c.valor, 0);
  $('#cal-titulo').textContent = `${NOMES_MES[+calMes.slice(5) - 1]} de ${calMes.slice(0, 4)}`;
  const doMes = ativas().filter(c => c.vencimento >= ini && c.vencimento <= fim && !c.pago_em);
  $('#cal-resumo').textContent = doMes.length ? `A pagar no mês: ${brl(soma(doMes))} (${doMes.length} conta${doMes.length === 1 ? '' : 's'})` : 'Nada a pagar neste mês.';
  let d = maisDias(ini, -diaSemana(ini));
  const ultimo = maisDias(fim, 6 - diaSemana(fim));
  let html = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map(x => `<div class="dow">${x}</div>`).join('');
  for (; d <= ultimo; d = maisDias(d, 1)) {
    const l = porDia.get(d) || [], ab = l.filter(c => !c.pago_em);
    const cls = ['dia', d.slice(0, 7) !== calMes && 'outro', d === hoje() && 'hoje', ab.length && 'vence', d === calDia && 'escolhido'].filter(Boolean).join(' ');
    const rot = `${dataBr(d)}: ${ab.length ? `${ab.length} conta(s) a pagar, ${brl(soma(ab))}` : l.length ? 'tudo pago' : 'nada vence'}`;
    html += `<button class="${cls}" data-dia="${d}" aria-label="${rot}"><span class="n">${+d.slice(8)}</span>${
      ab.length ? `<span class="q"><span class="longo">${ab.length} a pagar</span><span class="curto">● ${ab.length}</span></span><span class="v">${compacto(soma(ab))}</span>`
      : l.length ? `<span class="ok"><span class="longo">✓ ${l.length} paga${l.length === 1 ? '' : 's'}</span><span class="curto">✓</span></span>` : ''}</button>`;
  }
  $('#cal').innerHTML = html;
  const l = (porDia.get(calDia) || []).sort((a, b) => !!a.pago_em - !!b.pago_em || b.valor - a.valor), ab = l.filter(c => !c.pago_em);
  const lemb = !l.length ? '' : `<div class="sub">Lembrete ${diaLembrete(calDia) <= hoje() ? 'foi' : 'será'} em ${DIAS[diaSemana(diaLembrete(calDia))]}, ${dataBr(diaLembrete(calDia))}</div>`;
  $('#cal-dia').innerHTML = `<div><h2>${nomeDia(calDia)}</h2>
      <div class="sub">${l.length ? `${ab.length ? `A pagar: <b style="color:var(--danger)">${brl(soma(ab))}</b>` : 'Tudo pago'} · ${l.length} conta(s) vencendo` : 'Nenhuma conta vence neste dia.'}</div>${lemb}</div>
    <div>${l.map(c => itemConta(c)).join('')}</div>
    <button class="btn sm" id="cal-nova">Nova conta para este dia</button>`;
}
$('#cal').onclick = e => {
  const b = e.target.closest('[data-dia]');
  if (!b) return;
  calDia = b.dataset.dia;
  if (calDia.slice(0, 7) !== calMes) calMes = calDia.slice(0, 7);
  desenharCal();
  // No celular as contas do dia ficam abaixo do calendário: rola até elas.
  if (matchMedia('(max-width:960px)').matches) $('#cal-dia').scrollIntoView({behavior: 'smooth', block: 'start'});
};
$('#cal-ant').onclick = () => { calMes = mesMais(calMes, -1); desenharCal(); };
$('#cal-prox').onclick = () => { calMes = mesMais(calMes, 1); desenharCal(); };
$('#cal-hoje').onclick = () => { calMes = hoje().slice(0, 7); calDia = hoje(); desenharCal(); };
$('#cal-dia').onclick = async e => {
  const p = e.target.closest('[data-pagar]'), ab = e.target.closest('[data-abrir]');
  if (p && !confirmouPagar(p)) return;
  if (p) { p.disabled = true; try { await pagarHoje(p.dataset.pagar); } catch (x) { falha(x); p.disabled = false; } }
  else if (e.target.id === 'cal-nova') abrir(null, {vencimento: calDia});
  else if (ab) abrir(contas.find(c => c.id === ab.dataset.abrir));
};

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

$('#btn-relatorio').onclick = () => {
  const m = hoje().slice(0, 7);
  dlg.innerHTML = `<form><div><h2>Relatórios</h2><div class="sub">Gere em PDF (na janela de impressão, escolha “Salvar como PDF”) ou baixe como planilha.</div></div>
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
    <div class="rodape"><button type="button" class="btn" data-fechar>Cancelar</button>
      <button type="button" class="btn" id="r-csv">Baixar planilha</button><button class="btn primary">Gerar PDF</button></div></form>`;
  const f = dlg.querySelector('form');
  const previa = () => { const l = dadosRelatorio(f); $('#r-previa').textContent = `${l.length} conta(s) · ${brl(l.reduce((a, c) => a + c.valor, 0))}`; };
  f.oninput = previa; previa();
  f.tipo.onchange = () => { if (f.tipo.value === 'paga') f.campo.value = 'pago_em'; else if (f.campo.value === 'pago_em') f.campo.value = 'vencimento'; previa(); };
  $('#r-csv').onclick = () => baixarCsv(f);
  aoSalvar(async () => { gerarPdf(f); return 'Relatório pronto: na janela de impressão, escolha “Salvar como PDF”.'; }, false);
};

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

// Botões "DANFE" em qualquer lugar (lista, janela da conta, lembretes, calendário).
document.addEventListener('click', e => {
  const b = e.target.closest('[data-danfe]');
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  verDanfe(b.dataset.danfe);
}, true);

// ---------------------------------------------------------------- importação
$('#btn-importar').onclick = () => $('#arquivo').click();
$('#arquivo').onchange = async e => {
  const arq = e.target.files[0];
  e.target.value = '';
  if (!arq) return;
  const b = $('#btn-importar');
  b.disabled = true; b.textContent = 'Importando…';
  try {
    let dados;
    try { dados = JSON.parse(await arq.text()); } catch { throw new Error('Este não é um arquivo de notas exportado do sistema.'); }
    const {danfes: mapa, ...semPdf} = dados || {};
    const r = ok(await sb.rpc('contas_pagar_importar', {arquivo: semPdf}));
    const enviados = mapa ? await enviarDanfes(mapa, t => b.textContent = t) : 0;
    avisar((r.novas ? `${r.novas} conta(s) nova(s) adicionada(s). ${r.ja_existiam} já estava(m) no site e não foi(ram) alterada(s).`
      : `Nada novo: as ${r.ja_existiam} conta(s) do arquivo já estavam no site.`) + (enviados ? ` ${enviados} DANFE(s) guardado(s).` : ''));
    await carregar();
  } catch (x) { falha(x); }
  finally { b.disabled = false; b.textContent = 'Importar notas'; }
};

entrar().catch(e => { $('#login').hidden = false; falha(e); });
