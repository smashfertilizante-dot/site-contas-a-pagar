// contas-pagar-usuarios: gestão de usuários do Contas a pagar.
// Só quem tem papel 'admin' em contas_pagar_acesso pode usar. A chave service_role fica só aqui (segredo do servidor).
import { createClient } from "npm:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const adm = createClient(URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const TELAS = ["contas", "dash", "cal", "lixeira", "lembretes", "relatorio", "importar"];
const ORIGENS = ["https://smashfertilizante-dot.github.io", "http://127.0.0.1:8080", "http://localhost:8080"];

function cors(req: Request) {
  const o = req.headers.get("origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ORIGENS.includes(o) ? o : ORIGENS[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
class Erro extends Error { constructor(msg: string, public status = 400) { super(msg); } }

const texto = (v: unknown, max = 80) => String(v ?? "").trim().slice(0, max);
const telasValidas = (t: unknown): string[] | null => {
  if (t == null) return null; // null = todas
  if (!Array.isArray(t)) throw new Erro("Permissões inválidas.");
  return [...new Set(t.map(String).filter((x) => TELAS.includes(x)))];
};
const papelValido = (p: unknown) => (p === "admin" ? "admin" : "usuario");
const emailDe = (login: string) => (login.includes("@") ? login : `${login}@fitthos.local`).toLowerCase();

async function auditar(quem: { id: string; nome: string }, acao: string, alvo: string, rotulo: string, alteracoes: unknown) {
  const { error } = await adm.from("auditoria").insert({
    usuario_id: quem.id, usuario_nome: quem.nome, tabela: "contas_pagar_acesso",
    registro_id: alvo, rotulo: `Usuário: ${rotulo}`, acao, alteracoes,
  });
  if (error) console.error("auditoria", error.message);
}
async function admins() {
  const { data, error } = await adm.from("contas_pagar_acesso").select("user_id").eq("papel", "admin");
  if (error) throw error;
  return data.map((r) => r.user_id as string);
}

Deno.serve(async (req) => {
  const h = { ...cors(req), "Content-Type": "application/json" };
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  try {
    // Quem chamou? (token do usuário logado)
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer /i, "");
    const { data: { user }, error: eu } = await adm.auth.getUser(token);
    if (eu || !user) throw new Erro("Sessão inválida. Entre de novo.", 401);
    const { data: eu2 } = await adm.from("contas_pagar_acesso").select("nome,papel").eq("user_id", user.id).maybeSingle();
    if (eu2?.papel !== "admin") throw new Erro("Só administradores podem gerenciar usuários.", 403);
    const quem = { id: user.id, nome: eu2.nome || user.email || "admin" };

    const b = await req.json().catch(() => ({}));
    switch (b.acao) {
      case "listar": {
        const { data: ac, error } = await adm.from("contas_pagar_acesso").select("user_id,nome,papel,telas,criado_em").order("criado_em");
        if (error) throw error;
        const lista = [];
        for (const a of ac) {
          const { data: u } = await adm.auth.admin.getUserById(a.user_id);
          lista.push({ ...a, email: u?.user?.email ?? "", ultimo_acesso: u?.user?.last_sign_in_at ?? null, eu: a.user_id === user.id });
        }
        // Quem entra pelo outro sistema (tabela perfis) e também enxerga as contas: só para mostrar na tela, não se edita aqui.
        const [{ data: pf, error: e1 }, { data: pm, error: e2 }] = await Promise.all([
          adm.from("perfis").select("user_id,nome,email,papel").eq("ativo", true).order("nome"),
          adm.from("permissoes").select("papel").eq("gerenciar_financeiro", true),
        ]);
        if (e1 || e2) throw e1 ?? e2;
        const externos = [];
        for (const p of pf) {
          if (ac.some((a) => a.user_id === p.user_id) || !(p.papel === "admin" || pm.some((x) => x.papel === p.papel))) continue;
          const { data: u } = await adm.auth.admin.getUserById(p.user_id);
          externos.push({ nome: p.nome, email: u?.user?.email ?? p.email ?? "", ultimo_acesso: u?.user?.last_sign_in_at ?? null });
        }
        return new Response(JSON.stringify({ usuarios: lista, externos, telas: TELAS }), { headers: h });
      }
      case "criar": {
        const login = texto(b.login, 120), nome = texto(b.nome), senha = String(b.senha ?? "");
        if (!/^[a-z0-9._@-]{3,120}$/i.test(login)) throw new Erro("Login inválido (use letras, números, ponto, hífen).");
        if (!nome) throw new Erro("Informe o nome.");
        if (senha.length < 8) throw new Erro("A senha precisa ter pelo menos 8 caracteres.");
        const { data, error } = await adm.auth.admin.createUser({
          email: emailDe(login), password: senha, email_confirm: true,
          user_metadata: { nome, criado_por: "contas-pagar" },
        });
        if (error) throw new Erro(/already|registered|exists/i.test(error.message) ? "Já existe um usuário com esse login." : error.message);
        const linha = { user_id: data.user.id, nome, papel: papelValido(b.papel), telas: telasValidas(b.telas) };
        const { error: e2 } = await adm.from("contas_pagar_acesso").insert(linha);
        if (e2) { await adm.auth.admin.deleteUser(data.user.id); throw e2; }
        await auditar(quem, "Criou", data.user.id, nome, { email: data.user.email, papel: linha.papel, telas: linha.telas });
        return new Response(JSON.stringify({ ok: true, user_id: data.user.id }), { headers: h });
      }
      case "editar": {
        const id = texto(b.user_id, 40);
        const { data: atual } = await adm.from("contas_pagar_acesso").select("*").eq("user_id", id).maybeSingle();
        if (!atual) throw new Erro("Usuário não encontrado.", 404);
        const novo = { nome: texto(b.nome) || atual.nome, papel: papelValido(b.papel), telas: telasValidas(b.telas) };
        if (atual.papel === "admin" && novo.papel !== "admin" && (await admins()).length <= 1) throw new Erro("Precisa ficar pelo menos um administrador.");
        const { error } = await adm.from("contas_pagar_acesso").update(novo).eq("user_id", id);
        if (error) throw error;
        if (b.senha) {
          if (String(b.senha).length < 8) throw new Erro("A senha precisa ter pelo menos 8 caracteres.");
          const { error: es } = await adm.auth.admin.updateUserById(id, { password: String(b.senha) });
          if (es) throw es;
        }
        await auditar(quem, "Alterou", id, novo.nome, { antes: { nome: atual.nome, papel: atual.papel, telas: atual.telas }, depois: novo, senha_trocada: !!b.senha });
        return new Response(JSON.stringify({ ok: true }), { headers: h });
      }
      case "excluir": {
        const id = texto(b.user_id, 40), motivo = texto(b.motivo, 500);
        if (motivo.length < 3) throw new Erro("Informe a justificativa (mínimo 3 caracteres).");
        if (id === user.id) throw new Erro("Você não pode excluir o próprio usuário.");
        const { data: atual } = await adm.from("contas_pagar_acesso").select("*").eq("user_id", id).maybeSingle();
        if (!atual) throw new Erro("Usuário não encontrado.", 404);
        if (atual.papel === "admin" && (await admins()).length <= 1) throw new Erro("Precisa ficar pelo menos um administrador.");
        const { error } = await adm.from("contas_pagar_acesso").delete().eq("user_id", id);
        if (error) throw error;
        // O login só é apagado se foi criado por este sistema e não é usado por outro (tabela perfis).
        const { data: u } = await adm.auth.admin.getUserById(id);
        const { data: perfil } = await adm.from("perfis").select("user_id").eq("user_id", id).maybeSingle();
        let loginApagado = false;
        if (!perfil && u?.user?.user_metadata?.criado_por === "contas-pagar") {
          const { error: ed } = await adm.auth.admin.deleteUser(id);
          loginApagado = !ed;
        }
        await auditar(quem, "Excluiu", id, atual.nome, { motivo, papel: atual.papel, telas: atual.telas, login_apagado: loginApagado });
        return new Response(JSON.stringify({ ok: true, login_apagado: loginApagado }), { headers: h });
      }
      default: throw new Erro("Ação desconhecida.");
    }
  } catch (e) {
    const status = e instanceof Erro ? e.status : 500;
    return new Response(JSON.stringify({ erro: e instanceof Error ? e.message : String(e) }), { status, headers: h });
  }
});
