-- 保護者アプリ（前半）で使う追加
-- 1) 食材チェック：選ぶのをやめても「試した食材」の記録は残す（picked=false）
alter table public.food_checks add column if not exists picked boolean not null default true;

-- 2) おうちの様子（parent_messages kind=note）が「どの日の記録について」かを持つ。その日すでに送ったかの判断に使う
alter table public.parent_messages add column if not exists ref_date date;
create index if not exists parent_messages_child_ref on public.parent_messages (child_id, kind, ref_date);

-- 3) 計測イベントの重複確認（保護者は events を読めないため）。
--    自分の家族について、同じ type・params を含むイベントがすでにあるかだけを返す。
create or replace function public.parent_event_seen(p_type text, p_family uuid, p_match jsonb default '{}'::jsonb)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when p_family not in (select my_family_ids()) then false
    else exists (select 1 from events where type = p_type and family_id = p_family and params @> coalesce(p_match, '{}'::jsonb))
  end;
$$;
revoke execute on function public.parent_event_seen(text, uuid, jsonb) from public, anon;
grant execute on function public.parent_event_seen(text, uuid, jsonb) to authenticated;
