-- Sketchbook 管理画面で使う追加
-- 1) 保育園ID（BF-xxxx）の発番：シーケンスの値がすでに使われていたら飛ばす（シードが BF-0001 を直接入れるため）
-- 2) KPI の集計ビュー（security_invoker：見る人の RLS がそのまま効く。管理者は全件、他の人は自分の見える範囲だけ）

-- ============ 保育園ID ============
create or replace function public.next_facility_code() returns text
language plpgsql volatile security definer set search_path = public as $$
declare c text;
begin
  loop
    c := 'BF-' || lpad(nextval('public.facility_code_seq')::text, 4, '0');
    exit when not exists (select 1 from facilities where code = c);
  end loop;
  return c;
end $$;
revoke execute on function public.next_facility_code() from public, anon;
grant execute on function public.next_facility_code() to authenticated, service_role;
alter table public.facilities alter column code set default public.next_facility_code();

-- 次に発番される保育園ID（シーケンスは進めない。登録ボタンの表示用）
create or replace function public.peek_facility_code() returns text
language plpgsql stable security definer set search_path = public as $$
declare n bigint; c text;
begin
  if not is_app_admin() then raise exception 'forbidden'; end if;
  select last_value + case when is_called then 1 else 0 end into n from facility_code_seq;
  loop
    c := 'BF-' || lpad(n::text, 4, '0');
    exit when not exists (select 1 from facilities where code = c);
    n := n + 1;
  end loop;
  return c;
end $$;
revoke execute on function public.peek_facility_code() from public, anon;
grant execute on function public.peek_facility_code() to authenticated;

-- シーケンスを使用中の最大番号に合わせる（scripts/seed.mjs が呼ぶ）
create or replace function public.setval_facility_seq() returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare m bigint;
begin
  if not (is_app_admin() or auth.role() = 'service_role') then raise exception 'forbidden'; end if;
  select coalesce(max(substring(code from '^BF-(\d+)$')::bigint), 0) into m from facilities;
  if m > 0 then perform setval('public.facility_code_seq', m, true); end if;
  return m;
end $$;
revoke execute on function public.setval_facility_seq() from public, anon;
grant execute on function public.setval_facility_seq() to authenticated, service_role;
do $$ declare m bigint; begin
  select coalesce(max(substring(code from '^BF-(\d+)$')::bigint), 0) into m from public.facilities;
  if m > 0 then perform setval('public.facility_code_seq', m, true); end if;
end $$;

-- ============ KPI 集計ビュー ============
-- 園・日ごとの記録（在園の0〜2歳児のみ）
create or replace view public.admin_record_days with (security_invoker = true) as
select r.facility_id, r.date,
  count(*) filter (where r.absent)::int as absent,
  count(*) filter (where not r.absent and r.status in ('sent', 'edited'))::int as sent,
  count(*) filter (where not r.absent and r.status in ('sent', 'edited')
                   and to_char(r.sent_at at time zone 'Asia/Tokyo', 'HH24:MI') <= '16:30')::int as ontime,
  max(r.sent_at) filter (where not r.absent and r.status in ('sent', 'edited')) as last_sent
from public.meal_records r
join public.children c on c.id = r.child_id
where c.active and c.type <> 'toddler'
group by r.facility_id, r.date;

-- 園・日ごとの「記録が配信された家庭」と、そのうち同じ日（JST）に record_view がある家庭
create or replace view public.admin_view_days with (security_invoker = true) as
with sf as (
  select distinct r.facility_id, r.date, c.family_id
  from public.meal_records r join public.children c on c.id = r.child_id
  where c.family_id is not null and c.active and c.type <> 'toddler'
    and not r.absent and r.status in ('sent', 'edited')
), v as (
  select distinct e.family_id, (e.t at time zone 'Asia/Tokyo')::date as d
  from public.events e where e.type = 'record_view' and e.family_id is not null
)
select sf.facility_id, sf.date, count(*)::int as sent_families, count(v.family_id)::int as viewed_families
from sf left join v on v.family_id = sf.family_id and v.d = sf.date
group by sf.facility_id, sf.date;

-- 園・日ごとの、配信済み記録（スナップショット）の料理の量。食材単位の記録率に使う
create or replace view public.admin_ing_days with (security_invoker = true) as
select c.facility_id, p.date,
  count(*) filter (where d.value ->> 'a' in ('半分', '少し', '食べず'))::int as partial,
  count(*) filter (where d.value ->> 'a' in ('半分', '少し', '食べず')
                   and jsonb_typeof(d.value -> 'left') = 'array' and jsonb_array_length(d.value -> 'left') > 0)::int as with_left
from public.meal_record_publications p
join public.children c on c.id = p.child_id
cross join lateral jsonb_each(coalesce(p.payload -> 'meals', '{}'::jsonb)) m
cross join lateral jsonb_each(case when jsonb_typeof(m.value) = 'object' then m.value else '{}'::jsonb end) d
where c.active and c.type <> 'toddler'
group by c.facility_id, p.date;

-- 家庭・日ごとの保護者の利用（保護者画面のイベントがある日＝アプリを開いた日）
create or replace view public.admin_family_activity with (security_invoker = true) as
select e.family_id, (e.t at time zone 'Asia/Tokyo')::date as day,
  bool_or(e.type = 'record_view') as viewed,
  bool_or(e.type = 'food_check') as food
from public.events e
where e.surface = 'parent' and e.family_id is not null
group by e.family_id, (e.t at time zone 'Asia/Tokyo')::date;

-- 園・提供日ごとの献立の品数（園の給食がある日の判定・献立タブの月一覧）
create or replace view public.admin_menu_days with (security_invoker = true) as
select facility_id, served_on, count(*)::int as n
from public.menu_items group by facility_id, served_on;

-- イベントの種類ごとの件数
create or replace view public.admin_event_counts with (security_invoker = true) as
select type, count(*)::int as n from public.events group by type;

grant select on public.admin_record_days, public.admin_view_days, public.admin_ing_days,
  public.admin_family_activity, public.admin_menu_days, public.admin_event_counts to authenticated;
