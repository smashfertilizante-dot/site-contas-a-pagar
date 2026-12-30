-- Notas fiscais (antigo Controle NF) dentro do Contas a pagar.
-- APLICAR SÓ COM O OK DO DONO, no editor SQL do Supabase da VPS, depois de um backup.
--
-- Completa as tabelas de notas da v1.14, que continuam no banco. Não apaga nada
-- (nenhum DROP, DELETE ou TRUNCATE). Roda tudo ou nada e pode ser rodado mais de uma vez.
--
-- O que muda:
--   1. contas_pagar_notas: duas colunas novas (excluida_em, excluida_motivo), para excluir e restaurar.
--   2. Tabela nova contas_pagar_nf_tags (nome e cor das tags), com regras de acesso.
--   3. Função contas_pagar_pode: só os três casos de notas. Ver = tela "Notas fiscais";
--      alterar e importar = telas "Notas fiscais" + "Contas". Os demais casos ficam iguais.
--   4. Função contas_pagar_notas_antes (gatilho): nota trazida do Controle NF mantém a data de importação antiga.
-- As policies, grants, situações e o gatilho de auditoria que já existem não mudam.
begin;

do $$ begin
  if to_regclass('public.contas_pagar_notas') is null or to_regclass('public.contas_pagar_nf_situacoes') is null
     or to_regprocedure('public.contas_pagar_pode(text)') is null or to_regprocedure('public.contas_pagar_notas_antes()') is null then
    raise exception 'A estrutura de notas da v1.14 não está neste banco. Nada foi alterado.';
  end if;
end $$;

-- ---------------------------------------------------------------- 1. excluir e restaurar
alter table public.contas_pagar_notas
  add column if not exists excluida_em     timestamptz,
  add column if not exists excluida_motivo text;

-- ---------------------------------------------------------------- 2. tags
create table if not exists public.contas_pagar_nf_tags (
  nome text primary key check (length(btrim(nome)) between 1 and 40),
  cor  text not null default '#475569' check (cor ~ '^#[0-9a-fA-F]{6}$')
);
alter table public.contas_pagar_nf_tags enable row level security;
revoke all on public.contas_pagar_nf_tags from anon, authenticated;
grant select, insert, update, delete on public.contas_pagar_nf_tags to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'contas_pagar_nf_tags' and policyname = 'nf_tag_ler') then
    create policy nf_tag_ler on public.contas_pagar_nf_tags for select to authenticated
      using ((select public.contas_pagar_pode('notas_ler')));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'contas_pagar_nf_tags' and policyname = 'nf_tag_gravar') then
    create policy nf_tag_gravar on public.contas_pagar_nf_tags for all to authenticated
      using ((select public.contas_pagar_pode('notas_editar'))) with check ((select public.contas_pagar_pode('notas_editar')));
  end if;
end $$;

-- ---------------------------------------------------------------- 3. quem pode (só mudam os casos notas_*)
create or replace function public.contas_pagar_pode(acao text)
 returns boolean
 language sql
 stable security definer
 set search_path to ''
as $function$
  select public.pode('gerenciar_financeiro') or exists (
    select 1 from public.contas_pagar_acesso a
    where a.user_id = (select auth.uid()) and (a.papel = 'admin' or a.telas is null or case contas_pagar_pode.acao
      when 'ler' then a.telas && array['contas','dash','cal','lembretes','relatorio','lixeira','importar']
      when 'ler_lixeira' then a.telas && array['contas','lixeira']
      when 'lancar' then 'contas' = any(a.telas)
      when 'lixeira' then 'lixeira' = any(a.telas)
      when 'importar' then 'importar' = any(a.telas)
      when 'notas_ler' then 'notas' = any(a.telas)
      when 'notas_editar' then a.telas @> array['notas','contas']
      when 'notas_importar' then a.telas @> array['notas','contas']
      else false end))
$function$;

-- ---------------------------------------------------------------- 4. gatilho: data de importação antiga
create or replace function public.contas_pagar_notas_antes()
 returns trigger
 language plpgsql
 set search_path to ''
as $function$
declare uid uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    -- Aceita uma data passada (nota que veio do Controle NF), nunca no futuro. Quem importou é sempre o usuário logado.
    if uid is not null then new.importado_em := least(coalesce(new.importado_em, now()), now()); new.importado_por := uid; end if;
  else
    if new.chave is distinct from old.chave or new.importado_em is distinct from old.importado_em
       or new.importado_por is distinct from old.importado_por then
      raise exception 'A chave e a importação da nota não podem ser alteradas.' using errcode = '42501';
    end if;
    if uid is not null and not public.contas_pagar_pode('notas_importar') and
       (to_jsonb(new) - array['situacao','tags','manifestado','observacao','incluir_contas','pagamento_real','atualizado_em','atualizado_por'])
       is distinct from
       (to_jsonb(old) - array['situacao','tags','manifestado','observacao','incluir_contas','pagamento_real','atualizado_em','atualizado_por']) then
      raise exception 'Seu usuário só pode alterar a situação, as tags e a observação da nota.' using errcode = '42501';
    end if;
  end if;
  new.tags := coalesce((select array_agg(distinct t order by t) from unnest(new.tags) t where btrim(t) <> ''), '{}');
  new.atualizado_em := now();
  new.atualizado_por := uid;
  return new;
end $function$;

commit;

-- Faz a API do Supabase enxergar a tabela e as colunas novas sem reiniciar.
notify pgrst, 'reload schema';
