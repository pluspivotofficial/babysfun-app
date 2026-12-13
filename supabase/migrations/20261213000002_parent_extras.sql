-- 保護者アプリで使う追加の記録

create table public.growth_measurements (
  id          uuid primary key default gen_random_uuid(),
  child_id    uuid not null references public.children(id) on delete cascade,
  measured_on date not null,
  height_cm   numeric(5,1),
  weight_kg   numeric(5,2),
  source      text not null default '献立Labo',
  unique (child_id, measured_on)
);

create table public.child_dislikes (
  child_id    uuid not null references public.children(id) on delete cascade,
  food        text not null,
  created_at  timestamptz not null default now(),
  primary key (child_id, food)
);

-- 買い物リストのチェック（家族 × 週 × 品目）
create table public.shopping_checks (
  family_id   uuid not null references public.families(id) on delete cascade,
  week_start  date not null,
  item_id     text not null,
  checked     boolean not null default true,
  updated_at  timestamptz not null default now(),
  primary key (family_id, week_start, item_id)
);

-- 園からのお知らせ
create table public.facility_news (
  id          uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  posted_on   date not null default current_date,
  title       text not null,
  body        text not null default '',
  link        text,                                  -- menu / food
  created_at  timestamptz not null default now()
);

alter table public.growth_measurements enable row level security;
alter table public.child_dislikes enable row level security;
alter table public.shopping_checks enable row level security;
alter table public.facility_news enable row level security;

create policy admin_all on public.growth_measurements for all to authenticated using (public.is_app_admin()) with check (public.is_app_admin());
create policy admin_all on public.child_dislikes for all to authenticated using (public.is_app_admin()) with check (public.is_app_admin());
create policy admin_all on public.shopping_checks for all to authenticated using (public.is_app_admin()) with check (public.is_app_admin());
create policy admin_all on public.facility_news for all to authenticated using (public.is_app_admin()) with check (public.is_app_admin());

create policy parent_growth_read on public.growth_measurements for select to authenticated using (child_id in (select public.my_child_ids()));
create policy staff_growth_read on public.growth_measurements for select to authenticated
  using (child_id in (select id from public.children where facility_id = public.my_staff_facility()));
create policy parent_dislike_all on public.child_dislikes for all to authenticated
  using (child_id in (select public.my_child_ids())) with check (child_id in (select public.my_child_ids()));
create policy parent_shop_all on public.shopping_checks for all to authenticated
  using (family_id in (select public.my_family_ids())) with check (family_id in (select public.my_family_ids()));
create policy parent_news_read on public.facility_news for select to authenticated using (facility_id in (select public.my_parent_facility_ids()));
create policy staff_news_all on public.facility_news for all to authenticated
  using (facility_id = public.my_staff_facility()) with check (facility_id = public.my_staff_facility());

-- 保護者はおうちの離乳食の段階を更新できる（子どもの他の項目は変えられない）
create or replace function public.set_home_stage(p_child uuid, p_stage public.weaning_stage)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_child not in (select my_child_ids()) then raise exception 'forbidden'; end if;
  update children set home_stage = p_stage, updated_at = now() where id = p_child;
end $$;
