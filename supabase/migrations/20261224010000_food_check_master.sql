-- 食材チェック：献立Labo の食材マスタ（施設ID・月齢区分・食品群・食材ID・食材名）を取り込み、
-- 0歳クラスの家庭が「おうちで食べたか」を食材IDごとに記録して、献立Labo に書き出す。

-- 1) 食材マスタ。献立Labo の施設ID（マスタの持ち主）× 食材ID で1行
create table if not exists public.food_check_foods (
  labo_facility_id   text not null,
  labo_facility_name text not null default '',
  labo_food_id       text not null,
  name               text not null,
  stage              text not null check (stage in ('初期', '中期', '後期', '完了期', '乳児食')),
  food_group         text not null default '',
  sort               int  not null default 0,
  imported_at        timestamptz not null default now(),
  primary key (labo_facility_id, labo_food_id)
);
create index if not exists food_check_foods_stage on public.food_check_foods (labo_facility_id, stage, sort);

-- 2) 取り込みの履歴
create table if not exists public.food_check_imports (
  id                 bigint generated always as identity primary key,
  labo_facility_id   text not null,
  labo_facility_name text not null default '',
  file_name          text not null default '',
  food_count         int  not null default 0,
  imported_at        timestamptz not null default now(),
  imported_by        uuid references auth.users(id) on delete set null
);

-- 3) 保育園が使う食材マスタ（献立Labo の施設ID）。空なら食材チェックは出さない
alter table public.facilities add column if not exists food_master text;

-- 4) 記録：food_key に献立Labo の食材IDを入れる。picked = おうちで食べた。
--    書き出し用に、どのマスタの食材かを持つ（古い試作の記録は空のまま残る）
alter table public.food_checks add column if not exists labo_facility_id text;

alter table public.food_check_foods enable row level security;
alter table public.food_check_imports enable row level security;

drop policy if exists admin_all on public.food_check_foods;
create policy admin_all on public.food_check_foods for all to authenticated
  using (public.is_app_admin()) with check (public.is_app_admin());
drop policy if exists admin_all on public.food_check_imports;
create policy admin_all on public.food_check_imports for all to authenticated
  using (public.is_app_admin()) with check (public.is_app_admin());
-- マスタは食材名の一覧なので、ログインしている人なら読める（保護者・保育士）
drop policy if exists food_master_read on public.food_check_foods;
create policy food_master_read on public.food_check_foods for select to authenticated using (true);

grant select, insert, update, delete on public.food_check_foods, public.food_check_imports to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
