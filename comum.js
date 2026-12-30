// comum.js: login, permissões, carga de dados, arquivos, janela da conta e utilitários usados por todas as páginas.
// A chave abaixo é pública por natureza: quem protege os dados são o login e as regras do banco.
const sb = supabase.createClient('https://supabaseenvoy-gx6msnkehingltrb5xjp1mce.179.236.84.82.sslip.io', 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJzdXBhYmFzZSIsImlhdCI6MTc5ODY0ODA4MCwiZXhwIjo0OTU0MzIxNjgwLCJyb2xlIjoiYW5vbiJ9.WmgdEf7-ExMaq_o0ErzedLH-dgLOSFfl1i_7ojR4N3U',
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
let contas = [], usuario = '', danfes = new Set(), acesso = null; // acesso = {papel, telas} (telas null = todas)
const sel = new Set();
const ativas = () => contas.filter(c => c.ativo);
const todasTags = () => [...new Set(contas.flatMap(c => c.tags || []))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

function avisar(msg, erro = false) {
  const el = document.createElement('div');
  el.className = 'aviso' + (erro ? ' err' : '');
  el.textContent = msg;
  $('#avisos').append(el);
  setTimeout(() => {
    if (!temMovimento()) return el.remove();
    el.classList.add('sai');
    setTimeout(() => el.remove(), 260);
  }, erro ? 8000 : 4500);
}
// ---------------------------------------------------------------- movimento (durações e curvas ficam no styles.css)
// Falso se o navegador ainda tem o styles.css antigo guardado: aí nada depende de animação.
const temMovimento = () => !!getComputedStyle(document.documentElement).getPropertyValue('--mov-2').trim();
const semMovimento = () => matchMedia('(prefers-reduced-motion:reduce)').matches || !temMovimento();
// Toca uma animação uma única vez: põe a classe e tira depois, para um redesenho não repetir.
function mover(el, classe, ms = 700) {
  if (!el || semMovimento()) return;
  clearTimeout(el.movTempo);
  if (el.movClasse) el.classList.remove(el.movClasse); // outra que ainda tocava (ex.: mês seguinte e logo o anterior)
  el.movClasse = classe;
  void el.offsetWidth; // recomeça se ainda estava tocando
  el.classList.add(classe);
  el.movTempo = setTimeout(() => el.classList.remove(classe), ms);
}
// Durante a troca de página o navegador não entrega cliques ao que está na tela: guarda o clique e entrega assim que ela acaba.
addEventListener('click', e => {
  const raiz = document.documentElement;
  if (e.target !== raiz || !e.isTrusted) return;
  const troca = document.getAnimations().filter(a => a.effect?.pseudoElement?.startsWith('::view-transition'));
  if (!troca.length) return;
  troca.forEach(a => a.finish());
  let vezes = 20;
  (function entregar() {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (el && el !== raiz) {
      el.closest('input,select,textarea,button,a')?.focus();
      el.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, view: window, clientX: e.clientX, clientY: e.clientY, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, metaKey: e.metaKey}));
    } else if (vezes--) requestAnimationFrame(entregar);
  })();
}, true);
// Entrada da tela, uma vez por abertura da página. Se a logo ainda cobre tudo, começa quando ela sai.
// O primeiro clique ou digitação encerra a entrada na hora: a pessoa nunca espera a animação.
let entrou = false;
function animarEntrada() {
  if (entrou || semMovimento()) return;
  entrou = true;
  const app = $('#app');
  let acabou = false;
  const parar = () => { acabou = true; app.classList.remove('entra', 'longa'); removeEventListener('click', parar, true); removeEventListener('input', parar, true); };
  const tocar = () => {
    if (document.hidden) return;
    // Lista muito longa: a tabela aparece direto (mover um quadro com milhares de linhas engasga).
    app.classList.toggle('longa', $$('#app tbody tr').length > 500);
    app.classList.add('entra');
    addEventListener('click', parar, true);
    addEventListener('input', parar, true);
    // O tempo conta a partir do primeiro quadro na tela: num computador lento a entrada não se perde.
    let contando = false;
    const contar = () => {
      if (contando || acabou) return;
      contando = true;
      if (typeof window.contarValores === 'function') window.contarValores();
      setTimeout(parar, 1200);
    };
    requestAnimationFrame(() => requestAnimationFrame(contar));
    setTimeout(contar, 3000); // aba em segundo plano não desenha quadros
  };
  const ab = window.abertura;
  if (ab) (ab.aoSair || ab.aoSumir || (fn => fn()))(tocar); else tocar();
}
// A tela de carregamento some suave. Sem o id, quem espera ela acabar já segue em frente.
function tirarCarregando() {
  const el = $('#carregando');
  if (!el) return;
  if (semMovimento() || $('#abertura')) return el.remove();
  el.removeAttribute('id');
  el.className = 'carregando sai';
  setTimeout(() => el.remove(), 260);
}
const falha = e => avisar(/fetch/i.test(e.message) ? 'Sem conexão com o servidor. Tente de novo.' : e.message || String(e), true);
const ok = r => { if (r.error) throw r.error; return r.data; };

// ---------------------------------------------------------------- acesso
// ---------------------------------------------------------------- tema (fonte da verdade: tabela contas_pagar_preferencias)
// O navegador guarda só uma cópia do tema para pintar a página certa antes do login responder (sem piscar).
const TEMA_CACHE = 'contas-a-pagar-tema';
let temaUsuario = '';
function aplicarTema(t) {
  temaUsuario = t === 'claro' || t === 'escuro' ? t : '';
  if (temaUsuario) document.documentElement.dataset.tema = temaUsuario; else delete document.documentElement.dataset.tema;
  try { temaUsuario ? localStorage.setItem(TEMA_CACHE, temaUsuario) : localStorage.removeItem(TEMA_CACHE); } catch { /* sem cópia local */ }
  for (const r of $$('input[name=tema]')) r.checked = r.value === temaUsuario;
  rotuloTema();
}
// Botão do topo: mostra para qual tema o clique leva. Sem escolha salva, vale o tema do aparelho.
const temaEscuro = () => temaUsuario ? temaUsuario === 'escuro' : matchMedia('(prefers-color-scheme:dark)').matches;
function rotuloTema() { const b = $('#btn-tema'); if (b) b.textContent = temaEscuro() ? 'Modo claro' : 'Modo escuro'; }
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', rotuloTema);
async function carregarTema() {
  const {data, error} = await sb.from('contas_pagar_preferencias').select('tema').maybeSingle();
  if (!error) aplicarTema(data?.tema || '');
}
async function salvarTema(t) {
  const antes = temaUsuario;
  aplicarTema(t);
  const {data: {user}} = await sb.auth.getUser();
  const {error} = await sb.from('contas_pagar_preferencias').upsert({user_id: user.id, tema: temaUsuario, atualizado_em: new Date().toISOString()});
  if (error) { aplicarTema(antes); falha(error); }
}

async function entrar() {
  const {data: {session}} = await sb.auth.getSession();
  if (!session) { $('#app').hidden = true; $('#login').hidden = false; return; }
  const dados = buscarDados(); dados.catch(() => {}); // busca os dados junto com a checagem de acesso
  const meuAcesso = sb.rpc('contas_pagar_meu_acesso').then(ok, () => null);
  carregarTema();
  if (!ok(await sb.rpc('pode_contas_pagar'))) {
    await sb.auth.signOut({scope: 'local'});
    $('#login').hidden = false;
    throw new Error('Este usuário não tem acesso ao contas a pagar.');
  }
  const email = session.user.email || '';
  usuario = email.endsWith('@fitthos.local') ? email.split('@')[0].replace(/^./, c => c.toUpperCase()) : email;
  acesso = await meuAcesso;
  if (!aplicarPermissoes()) return; // foi para uma tela permitida
  await carregar(dados);
  $('#login').hidden = true;
  $('#app').hidden = false;
  try { animarEntrada(); } catch (e) { console.error(e); }
  mostrarNovidades().then(mostrarLembretes); // sem await: nunca segura nem derruba a entrada. Os lembretes vêm depois do aviso.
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
    // Depois do login a primeira tela é o Dashboard (menos em link com filtro e dentro do ControleNF).
    if (PAGINA !== 'dash' && !location.search && parent === window && !window.opener) return location.replace('dashboard.html');
    await entrar();
  } catch (x) { er.textContent = /fetch/i.test(x.message) ? 'Sem conexão com o servidor. Tente de novo.' : x.message; er.hidden = false; }
  finally { b.disabled = false; }
};
// Mostrar/ocultar a senha na tela de entrada.
$('#ver-senha').onclick = () => {
  const i = $('#form-login [name=senha]'), b = $('#ver-senha'), ver = i.type === 'password';
  i.type = ver ? 'text' : 'password';
  b.textContent = ver ? 'Ocultar' : 'Mostrar';
  b.setAttribute('aria-label', ver ? 'Ocultar senha' : 'Mostrar senha');
  b.setAttribute('aria-pressed', ver);
  i.focus();
};
const sair = async () => { await sb.auth.signOut({scope: 'local'}); sessionStorage.removeItem('lembretes-vistos'); location.reload(); };
const trocarSenha = () => {
  dlg.innerHTML = `<form><h2>Trocar senha</h2>
    <label class="campo">Nova senha<input class="input" type="password" name="senha" minlength="8" autocomplete="new-password" required></label>
    <div class="rodape"><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primary">Salvar senha</button></div></form>`;
  aoSalvar(async f => { ok(await sb.auth.updateUser({password: f.senha.value})); return 'Senha alterada.'; }, false);
};

// ---------------------------------------------------------------- dados
// As três buscas rodam ao mesmo tempo (antes eram uma depois da outra).
async function buscarContas() {
  const todas = [];
  for (let i = 0; ; i += 1000) { // a API devolve no máximo 1000 linhas por vez
    const p = ok(await sb.from('contas_pagar').select('*').order('vencimento', {nullsFirst: false}).order('id').range(i, i + 999));
    todas.push(...p);
    if (p.length < 1000) break;
  }
  return todas;
}
const buscarDados = () => Promise.all([buscarContas(), listarDanfes(),
  sb.from('contas_pagar_importacoes').select('gerado_em').order('gerado_em', {ascending: false}).limit(1).then(ok)]);
async function carregar(pre) {
  const [todas, nomes, [u]] = await (pre || buscarDados());
  contas = todas.map(c => ({...c, valor: Number(c.valor), tags: c.tags || [], anexos: c.anexos || []}));
  danfes = nomes;
  $('#ultima').textContent = u ? `Última importação de notas: arquivo de ${new Date(u.gerado_em).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'})}` : 'Nenhuma importação de notas ainda';
  const tags = todasTags(), atual = $('#f-tag')?.value;
  if ($('#f-tag')) $('#f-tag').innerHTML = '<option value="">Todas as tags</option><option value="-">Sem tag</option>' + tags.map(t => `<option>${esc(t)}</option>`).join('');
  if ($('#f-tag')) $('#f-tag').value = tags.includes(atual) || atual === '-' ? atual : '';
  $('#lista-tags').innerHTML = tags.map(t => `<option value="${esc(t)}">`).join('');
  for (const id of [...sel]) if (!contas.some(c => c.id === id)) sel.delete(id);
  desenharPagina();
  const n = lembretes().length;
  $('#m-lembretes').innerHTML = `Lembretes${n ? `<span class="badge">${n}</span>` : ''}`;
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
  if (!ok(await sb.from('contas_pagar').update({anexos: lista}).eq('id', conta.id).select('id')).length) throw new Error(SEM_PERMISSAO);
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
const SEM_PERMISSAO = 'Nada foi alterado: seu usuário não tem permissão ou a conta mudou. Atualize a página.';
async function atualizar(ids, patch) {
  let n = 0;
  for (let i = 0; i < ids.length; i += 80) n += ok(await sb.from('contas_pagar').update(patch).in('id', ids.slice(i, i + 80)).select('id')).length;
  if (ids.length && !n) throw new Error(SEM_PERMISSAO);
  return n;
}
// Apaga de vez pela função do banco, que guarda o motivo no histórico. Só vale para contas sem nota que estão na lixeira.
async function apagarDeVez(lista, motivo) {
  let n = 0;
  for (let i = 0; i < lista.length; i += 80) n += ok(await sb.rpc('contas_pagar_apagar', {ids: lista.slice(i, i + 80).map(c => c.id), motivo}));
  if (!n) throw new Error(SEM_PERMISSAO);
  // Os arquivos saem depois da conta: se algo falhar antes, nenhum anexo se perde.
  if (n === lista.length) try { await apagarArquivosDe(lista); } catch (e) { console.error('Anexos não apagados:', e); }
  return n;
}

// ---------------------------------------------------------------- justificativa de exclusão
// Toda exclusão pede um motivo (mínimo 3 letras). Devolve o texto, ou null se cancelar.
function pedirJustificativa(titulo, texto) {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.className = 'justificativa';
    d.innerHTML = `<form><h2>${esc(titulo)}</h2><div class="sub">${esc(texto)}</div>
      <label class="campo">Justificativa (obrigatória)<textarea class="input" name="motivo" rows="3" maxlength="500" required></textarea></label>
      <div class="erro" role="alert" hidden></div>
      <div class="rodape"><button type="button" class="btn" data-cancelar>Cancelar</button><button class="btn danger">Confirmar exclusão</button></div></form>`;
    document.body.append(d);
    const f = d.querySelector('form'), er = d.querySelector('.erro');
    const fim = v => { d.close(); setTimeout(() => d.remove(), 300); resolve(v); }; // o tempo da janela sumir
    f.querySelector('[data-cancelar]').onclick = () => fim(null);
    d.oncancel = e => { e.preventDefault(); fim(null); };
    f.onsubmit = e => {
      e.preventDefault();
      const m = f.motivo.value.trim();
      if (m.length < 3) { er.textContent = 'Escreva a justificativa da exclusão (mínimo de 3 caracteres).'; er.hidden = false; f.motivo.focus(); return; }
      fim(m);
    };
    d.showModal();
    f.motivo.focus();
  });
}
// Move para a lixeira guardando o motivo no fim das Observações de cada conta.
async function excluirComMotivo(lista, motivo) {
  const marca = `[Excluída em ${dataBr(hoje())} por ${usuario}: ${motivo}]`;
  let n = 0;
  for (const c of lista) n += ok(await sb.from('contas_pagar').update({ativo: false, observacoes: c.observacoes ? `${c.observacoes}\n${marca}` : marca}).eq('id', c.id).select('id')).length;
  if (lista.length && !n) throw new Error(SEM_PERMISSAO);
  return n;
}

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
  if (!c && !podeFazer('lancar')) return avisar('Seu usuário só pode consultar as contas.', true);
  const v = c || modelo || {};
  const nota = c?.origem === 'nota';
  const naLixeira = c && !c.ativo;
  const soLer = c && !(podeFazer('lancar') && (!naLixeira || podeFazer('lixeira'))); // o banco também recusa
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
        <div style="display:${soLer ? 'none' : 'flex'};gap:8px;flex-wrap:wrap;align-items:center;font-weight:400">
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
        ? !podeFazer('lixeira') ? '' : `<button type="button" class="btn primary" id="d-restaurar">Restaurar</button>${nota ? '' : '<button type="button" class="btn danger" id="d-apagar">Apagar de vez</button>'}`
        : soLer ? '' : `<button type="button" class="btn danger" id="d-excluir">Excluir</button><button type="button" class="btn" id="d-duplicar" title="Cria uma conta nova igual, com vencimento um mês depois">Duplicar</button>`}${
        c && temDanfe(c) ? `<button type="button" class="btn" data-danfe="${esc(c.nota_chave)}">Ver DANFE</button>` : ''}</span>
      <button type="button" class="btn" data-fechar>${soLer ? 'Fechar' : 'Cancelar'}</button>
      ${c && !naLixeira && !soLer ? `<button type="button" class="btn" id="d-pago">${c.pago_em ? 'Desfazer pagamento' : 'Pago hoje'}</button>` : ''}
      ${soLer ? '' : `<button class="btn primary">${c ? 'Salvar' : 'Lançar conta'}</button>`}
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
  const podeDividir = !soLer && !naLixeira && !c?.pago_em && (!c || c.total_parcelas === 1);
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
        `<button type="button" class="btn sm" data-anexo-abrir="${esc(a.caminho)}">Abrir</button>${soLer ? '' : `<button type="button" class="btn sm ghost danger" data-anexo-apagar="${esc(a.caminho)}" aria-label="Apagar anexo">×</button>`}`)).join('')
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
    desenharPagina();
    avisar('Anexo guardado.');
  };
  $('#d-anexos').onclick = async e => {
    const ab = e.target.closest('[data-anexo-abrir]'), ap = e.target.closest('[data-anexo-apagar]'), pe = e.target.closest('[data-pendente]');
    if (ab) abrirArquivo('anexos', ab.dataset.anexoAbrir, 'Não foi possível abrir o anexo.');
    else if (pe) { pendentes.splice(+pe.dataset.pendente, 1); desenharAnexos(); }
    else if (ap) {
      const a = c.anexos.find(x => x.caminho === ap.dataset.anexoApagar);
      if (!confirm(`Apagar o anexo “${a?.nome}”? Não dá para desfazer.`)) return;
      try { await apagarAnexo(c, ap.dataset.anexoApagar); desenharAnexos(); desenharPagina(); avisar('Anexo apagado.'); } catch (x) { falha(x); }
    }
  };

  if (soLer) {
    form.querySelectorAll('input,select,textarea').forEach(x => { x.disabled = true; });
    editor.onclick = null;
    editor.querySelectorAll('button').forEach(b => b.remove());
    editor.querySelector('input').placeholder = tags.length ? '' : 'Sem tags';
    form.querySelector('h2').insertAdjacentHTML('afterend', '<div class="sub">Somente consulta: seu usuário não pode alterar esta conta.</div>');
  }
  aoSalvar(async f => {
    if (soLer) throw new Error(SEM_PERMISSAO);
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
  if ($('#d-pago')) $('#d-pago').onclick = () => {
    const f = dlg.querySelector('form');
    f.pago_em.value = c.pago_em ? '' : hoje();
    f.requestSubmit();
  };
  acao('#d-excluir', async () => {
    const m = await pedirJustificativa('Excluir conta', `Mover a conta de ${c.fornecedor} (${brl(c.valor)}) para a lixeira. Dá para restaurar depois.`);
    if (!m) return;
    return (await excluirComMotivo([c], m)) && 'Conta movida para a lixeira.';
  });
  acao('#d-restaurar', async () => (await atualizar([c.id], {ativo: true})) && 'Conta restaurada.');
  acao('#d-apagar', async () => {
    const m = await pedirJustificativa('Apagar de vez', `Apagar de vez a conta de ${c.fornecedor} (${brl(c.valor)})${c.anexos.length ? ` e os ${c.anexos.length} anexo(s)` : ''}. Não dá para desfazer.`);
    if (!m) return;
    await apagarDeVez([c], m);
    return 'Conta apagada.';
  });
  if ($('#d-duplicar')) $('#d-duplicar').onclick = () => abrir(null, {
    fornecedor: c.fornecedor, descricao: c.descricao, valor: c.valor, vencimento: dataMaisMes(c.vencimento),
    forma_pagamento: c.forma_pagamento, documento: c.origem === 'manual' ? c.documento : '', fornecedor_doc: c.fornecedor_doc,
    pix_chave: c.pix_chave, tags: c.tags, observacoes: c.observacoes,
  });
}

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
    <div class="num"><div class="strong">${brl(c.valor)}</div>${c.pago_em || !comPagar || !podeFazer('lancar') ? `<span class="pill" style="--c:${cor}">${nome}</span>`
      : `<button type="button" class="btn sm b-pagar" data-pagar="${c.id}" title="Marca como paga com a data de hoje">Pagar</button>`}</div></div>`;
}
// "Pagar" rápido pede um segundo toque, para não registrar pagamento sem querer (no celular é fácil tocar rolando a tela).
function confirmouPagar(b) {
  if (b.dataset.conf) return true;
  b.dataset.conf = '1';
  const rotulo = b.textContent;
  b.textContent = 'Confirmar';
  b.classList.add('primary');
  setTimeout(() => { if (b.isConnected && !b.disabled) { delete b.dataset.conf; b.textContent = rotulo; b.classList.remove('primary'); } }, 4000);
  return false;
}
async function pagarHoje(id) {
  await atualizar([id], {pago_em: hoje()});
  avisar('Pagamento registrado com a data de hoje.');
  await carregar();
}
// Botões "DANFE" em qualquer lugar (lista, janela da conta, lembretes, calendário).
document.addEventListener('click', e => {
  const b = e.target.closest('[data-danfe]');
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  verDanfe(b.dataset.danfe);
}, true);

// ---------------------------------------------------------------- páginas
const PAGINA = document.body.dataset.pagina;
// Redesenha a tela aberta (cada página define só a sua função de desenho).
let preparada = false;
function desenharPagina() {
  if (!preparada && typeof prepararPagina === 'function') { preparada = true; prepararPagina(); }
  for (const f of ['desenhar', 'desenharDash', 'desenharCal', 'desenharRelatorio', 'desenharConfig', 'desenharChecklist', 'desenharNotas']) if (typeof window[f] === 'function') window[f]();
  try { if (typeof lembretesNaEntrada === 'function') desenharLembretes(); } catch (e) { console.error(e); }
}
// Aviso do que mudou na versão (novidades.js). É um extra: se falhar, o site segue igual. Dentro do ControleNF não aparece.
// O arquivo vem sempre novo, sem cache: a cada versão basta editar os textos nele.
async function mostrarNovidades() {
  if (parent !== window) return;
  try {
    await new Promise((certo, erro) => document.head.append(Object.assign(document.createElement('script'), {src: 'novidades.js?v=' + Date.now(), onload: certo, onerror: erro})));
    await novidadesNaEntrada();
  } catch (e) { console.error(e); }
}
// Os lembretes são um extra: se falharem, o site abre do mesmo jeito.
// Logo depois de uma publicação o navegador pode misturar arquivos antigos e novos (cache); se o lembretes.js atual não veio com a página, busca aqui.
async function mostrarLembretes() {
  try {
    if (typeof lembretesNaEntrada !== 'function') await new Promise((certo, erro) => {
      document.head.append(Object.assign(document.createElement('script'), {src: 'lembretes.js?v=20261231b', onload: certo, onerror: erro}));
    });
    lembretesNaEntrada();
  } catch (e) { console.error('Lembretes indisponíveis:', e); }
}
// Permissões por tela: esconde do menu as telas não liberadas e sai de uma tela proibida.
const podeTela = m => m === 'config' || m === 'checklist' || !Array.isArray(acesso?.telas) || acesso.telas.includes(m);
// Se a abertura com a logo ainda está tocando (abertura.js), a troca automática de tela espera ela acabar.
const trocarTela = ir => window.abertura ? window.abertura.depois(ir) : ir();
// O que a pessoa pode fazer além de consultar. É só para a tela: quem garante é o banco (função contas_pagar_pode).
const podeFazer = a => acesso?.papel === 'admin' || !Array.isArray(acesso?.telas) || acesso.telas.includes({lancar: 'contas', lixeira: 'lixeira', importar: 'importar'}[a]);
function aplicarPermissoes() {
  $('#btn-nova').hidden = !podeFazer('lancar');
  $$('#menu [data-m]').forEach(a => { a.hidden = !podeTela(a.dataset.m); });
  if (podeTela(PAGINA)) return true;
  const primeira = $$('#menu [data-m]').find(a => !a.hidden && a.dataset.m !== 'lembretes'); // Lembretes é janela, não tela
  trocarTela(() => location.replace((primeira ? primeira.getAttribute('href') : 'configuracoes.html') + (params.has('lembretes') ? '?lembretes=1' : '')));
  return false;
}
const params = new URLSearchParams(location.search);
$('#btn-nova').onclick = () => abrir(null);
// Menu lateral: marca a página atual; no celular abre como gaveta.
(() => {
  const menu = $('#menu'), fundo = $('#menu-fundo'), abrirBtn = $('#btn-menu');
  const abrirMenu = sim => { menu.classList.toggle('aberto', sim); fundo.hidden = !sim; abrirBtn.setAttribute('aria-expanded', sim); };
  abrirBtn.onclick = () => abrirMenu(true);
  $('#menu-fechar').onclick = fundo.onclick = () => abrirMenu(false);
  $$('#menu [data-m]').forEach(a => a.setAttribute('aria-current', a.dataset.m === PAGINA));
  menu.addEventListener('click', e => { if (e.target.closest('button')) abrirMenu(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('aberto')) abrirMenu(false); });
})();
// Botão Atualizar: recarrega a página para buscar os dados mais novos do banco.
(() => {
  const acoes = $('header .acoes'); if (!acoes) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn'; b.id = 'btn-atualizar';
  // Desenho em vez do caractere: ele obrigava o Windows a carregar uma fonte só de símbolos e travava a primeira tela.
  b.innerHTML = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.7-4M12.2 1.2v3.1H9.1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg> Atualizar'; b.title = 'Atualizar a página'; b.setAttribute('aria-label', 'Atualizar a página');
  b.onclick = () => { b.disabled = true; b.textContent = 'Atualizando…'; location.reload(); };
  acoes.prepend(b);
  // Trocar o tema direto do topo (guardado no banco, igual em Configurações).
  if (!['dash', 'cal', 'relatorio'].includes(PAGINA)) return;
  const t = document.createElement('button');
  t.type = 'button'; t.className = 'btn'; t.id = 'btn-tema';
  t.onclick = () => salvarTema(temaEscuro() ? 'claro' : 'escuro').catch(falha);
  b.after(t);
  rotuloTema();
})();
// ---------------------------------------------------------------- ponte com o ControleNF
// O ControleNF (programa local, em 127.0.0.1) mostra o site dentro dele, consulta os pagamentos e anexa comprovantes.
// Só responde à janela que contém o site e roda neste computador, sempre com o login de quem está no site.
const ORIGEM_PONTE = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;
addEventListener('message', async e => {
  const d = e.data || {};
  if (e.source !== parent || parent === window || !ORIGEM_PONTE.test(e.origin) || !String(d.tipo).startsWith('controlenf-ponte-')) return;
  const responder = m => parent.postMessage({tipo: 'controlenf-resposta', id: d.id, ...m}, e.origin);
  if (d.tipo === 'controlenf-ponte-ping') return responder({ok: true});
  try {
    for (let i = 0; i < 300 && $('#carregando'); i++) await new Promise(r => setTimeout(r, 100));
    const {data: {session}} = await sb.auth.getSession();
    if (!session || $('#app').hidden) return responder({erro: 'login', msg: 'Entre no site com seu usuário.'});
    if (d.tipo === 'controlenf-ponte-consultar') {
      const campos = ['id', 'nota_chave', 'documento', 'fornecedor_doc', 'parcela', 'total_parcelas', 'vencimento', 'valor', 'forma_pagamento', 'pago_em', 'anexos'];
      const lista = (await buscarContas()).filter(c => c.ativo).map(c => Object.fromEntries(campos.map(k => [k, c[k]])));
      return responder({ok: true, contas: lista});
    }
    if (d.tipo === 'controlenf-ponte-anexar') {
      const [conta] = ok(await sb.from('contas_pagar').select('id, anexos').eq('id', d.conta));
      if (!conta) throw new Error('A conta não foi encontrada no site.');
      await enviarAnexo(conta, d.arquivo, 'comprovante');
      await carregar();
      return responder({ok: true});
    }
    if (d.tipo === 'controlenf-ponte-abrir') {
      const r = ok(await sb.storage.from('anexos').createSignedUrl(d.caminho, 600));
      return responder({ok: true, url: r.signedUrl});
    }
    responder({erro: 'falha', msg: 'Pedido desconhecido.'});
  } catch (x) { responder({erro: 'falha', msg: x.message || String(x)}); }
});

// Entra depois que o script da página foi carregado.
addEventListener('DOMContentLoaded', () => entrar().catch(e => { $('#login').hidden = false; falha(e); }).finally(tirarCarregando));
