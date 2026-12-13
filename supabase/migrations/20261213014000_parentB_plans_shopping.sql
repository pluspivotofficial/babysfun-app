-- 保護者アプリ（後半）：作り置きプランの選択と、買い物リストに追加した材料
-- 作り置きの「しっかり5品／軽く2品」（家族 × 食べる週。週は月曜の日付）
create table public.meal_plans (
  family_id   uuid not null references public.families(id) on delete cascade,
  week_start  date not null,
  mode        text not null default 'full' check (mode in ('full', 'light')),
  updated_at  timestamptz not null default now(),
  primary key (family_id, week_start)
);

-- 買い物リストに追加した材料（今夜の1品・レシピ・園の作り方から）。チェックは shopping_checks に item_id = 'x:' || id で持つ
create table public.shopping_items (
  id          uuid primary key default gen_random_uuid(),
  family_id   uuid not null references public.families(id) on delete cascade,
  week_start  date not null,
  name        text not null,
  qty         text not null default '',
  source      text not null default '',              -- 追加した画面の料理名
  created_by  uuid references auth.users(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  unique (family_id, week_start, name, source)
);
create index on public.shopping_items (family_id, week_start);

alter table public.meal_plans enable row level security;
alter table public.shopping_items enable row level security;
create policy admin_all on public.meal_plans for all to authenticated using (public.is_app_admin()) with check (public.is_app_admin());
create policy admin_all on public.shopping_items for all to authenticated using (public.is_app_admin()) with check (public.is_app_admin());
create policy parent_plan_all on public.meal_plans for all to authenticated
  using (family_id in (select public.my_family_ids())) with check (family_id in (select public.my_family_ids()));
create policy parent_shopitem_all on public.shopping_items for all to authenticated
  using (family_id in (select public.my_family_ids())) with check (family_id in (select public.my_family_ids()));
grant select, insert, update, delete on public.meal_plans, public.shopping_items to authenticated;
