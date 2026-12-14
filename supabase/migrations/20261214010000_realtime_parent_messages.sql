-- 保護者からの連絡を、保育士の画面にすぐ届ける（Supabase Realtime）。
-- 届く相手は RLS（staff_msg_read：自分の園の連絡だけ）で絞られる。
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'parent_messages') then
    alter publication supabase_realtime add table public.parent_messages;
  end if;
end $$;
