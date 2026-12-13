-- おうちごはん 初期スキーマ
-- 役割：Sketchbook 管理者（app_admins）／保育士（staff_accounts）／保護者（family_members）
-- 方針：すべてのテーブルで RLS を有効にし、役割ごとに見える行を絞る。

create extension if not exists pgcrypto;

-- ============ マスタ ============
create sequence public.facility_code_seq start 1;
create table public.facilities (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique default ('BF-' || lpad(nextval('public.facility_code_seq')::text, 4, '0')),              -- 保育園ID（BF-0001）。保育士のログインに使う
  name        text not null unique,
  area        text not null default '',
  status      text not null default 'ready' check (status in ('p0', 'ready', 'brief', 'none')),  -- 先行導入／準備済み／説明済み／未接触
  labo_id     text unique,                       -- 献立Labo の園ID
  created_at  timestamptz not null default now()
);

create table public.classes (
  id          uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  name        text not null,                     -- ひよこ組
  age_label   text not null default '',          -- 0歳
  sort        int  not null default 0,
  unique (facility_id, name)
);

create table public.families (
  id          uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  last_name   text not null,
  adults      int  not null default 2,
  invite_code text not null unique,              -- 保護者がアプリをつなぐ招待コード（XXXX-XXXX）
  labo_family_id text,
  created_at  timestamptz not null default now()
);

create type public.child_type as enum ('baby', 'infant', 'toddler');   -- 離乳食／1〜2歳／3〜5歳
create type public.weaning_stage as enum ('初期', '中期', '後期', '完了期');

create table public.children (
  id          uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  class_id    uuid references public.classes(id) on delete set null,
  family_id   uuid references public.families(id) on delete set null,
  labo_child_id text,
  name        text not null,                     -- 田中 ゆい
  call_name   text not null default '',          -- ゆいちゃん
  sex         text check (sex in ('男児', '女児')),
  birth_date  date,                              -- 献立Labo は年月のみ → 月初日で持つ
  age_label   text not null default '',          -- 生年月日がないときの表示用
  type        public.child_type not null,
  stage       public.weaning_stage,              -- 園で提供している離乳食の段階
  home_stage  public.weaning_stage,              -- おうちで進んでいる段階（保護者が更新）
  allergies   text[] not null default '{}',
  height_cm   numeric(5,1),
  weight_kg   numeric(5,2),
  measured_on date,
  active      boolean not null default true,
  sort        int not null default 0,
  updated_at  timestamptz not null default now(),
  unique (facility_id, labo_child_id)
);
create index on public.children (family_id);
create index on public.children (class_id);

-- 献立の取り込み（施設 × 月で置き換え）
create table public.menu_imports (
  id          uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  year_month  text not null,                       -- 2026-12
  file_name   text not null default '',
  imported_at timestamptz not null default now(),
  imported_by uuid references auth.users(id) on delete set null,
  unique (facility_id, year_month)
);

create type public.meal_slot as enum ('午前食', '昼食', 'おやつ', '補食', '夕食');
create type public.menu_stage as enum ('初期', '中期', '後期', '完了期', '乳児', '幼児');

-- 献立の1品。乳児の昼食・おやつは表示時に幼児×0.8で作る（保存は CSV のまま）
create table public.menu_items (
  id          uuid primary key default gen_random_uuid(),
  menu_import_id uuid references public.menu_imports(id) on delete cascade,
  facility_id uuid not null references public.facilities(id) on delete cascade,
  served_on   date not null,
  slot        public.meal_slot not null,
  stage       public.menu_stage not null,
  name        text not null,
  ingredients text[] not null default '{}',
  is_first    boolean not null default false,      -- 園で初めて出す食材を含む
  substitutes jsonb not null default '{}',         -- {アレルゲン: 代替の料理名}
  is_main     boolean not null default false,      -- 主菜
  sort        int not null default 0,
  en numeric, pr numeric, fat numeric, fib numeric, carb numeric, k numeric, ca numeric,
  fe numeric, va numeric, b1 numeric, b2 numeric, vc numeric, salt numeric
);
create index on public.menu_items (facility_id, served_on);

-- 日ごとの補足（赤黄緑の食材、主な食材・調理法、アレルギー対応食の栄養価）
create table public.menu_days (
  facility_id uuid not null references public.facilities(id) on delete cascade,
  date        date not null,
  protein     text,
  method      text,
  red         text,
  yellow      text,
  green       text,
  nutrition   jsonb,                               -- {nut, nutEgg, nutMilk}: {エネルギー:[乳児,幼児], ...}
  primary key (facility_id, date)
);

create table public.roster_imports (
  id          uuid primary key default gen_random_uuid(),
  facility_id uuid references public.facilities(id) on delete cascade,
  imported_at timestamptz not null default now(),
  file_name   text not null default '',
  source      text not null default 'csv' check (source in ('csv', 'manual')),
  new_count   int not null default 0,
  update_count int not null default 0,
  retire_count int not null default 0,
  out_count   int not null default 0,
  operator_id uuid references auth.users(id) on delete set null
);

-- 食品成分（栄養レポート・おうちごはん記録で使う。全園共通）
create table public.foods (
  id          text primary key,                    -- rice
  name        text not null,
  category    text not null,                       -- 主食・主菜…
  portion_g   numeric not null,
  kcal        numeric not null,                    -- 1食分
  protein_g   numeric not null,
  calcium_mg  numeric not null,
  iron_mg     numeric not null,
  allergens   text[] not null default '{}',
  color_group text,                                -- 赤・黄・緑
  min_stage   public.weaning_stage,
  sort        int not null default 0
);

-- ============ 利用者 ============
create table public.app_admins (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  name        text not null default '',
  created_at  timestamptz not null default now()
);

create table public.staff_accounts (
  id          uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  user_id     uuid unique references auth.users(id) on delete set null,  -- PIN ログイン後のセッション用
  name        text not null,
  role        text not null default 'staff' check (role in ('admin', 'staff')),  -- admin = 園長
  pin_hash    text not null,                       -- crypt(pin, gen_salt('bf'))
  active      boolean not null default true,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  tutorial_done boolean not null default false,
  created_at  timestamptz not null default now()
);

create table public.family_members (
  family_id   uuid not null references public.families(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  consent_at  timestamptz,                         -- データ利用の同意
  prefs       jsonb not null default '{}',         -- {homeStyle, big, ...}
  created_at  timestamptz not null default now(),
  primary key (family_id, user_id)
);
create index on public.family_members (user_id);

-- ============ 園の記録 ============
create table public.meal_records (
  id          uuid primary key default gen_random_uuid(),
  child_id    uuid not null references public.children(id) on delete cascade,
  facility_id uuid not null references public.facilities(id) on delete cascade,
  date        date not null,
  meals       jsonb not null default '{"lunch":{},"snack":{}}',  -- {lunch:{料理キー:{a,left[],reason,ai}}, snack:{...}}
  milk        jsonb not null default '[]',                       -- [{slot, ml}]
  comment     text not null default '',
  absent      boolean not null default false,
  status      text not null default 'draft' check (status in ('draft', 'sent', 'edited')),
  photo_show  boolean not null default false,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.staff_accounts(id) on delete set null,
  sent_at     timestamptz,
  sent_by     uuid references public.staff_accounts(id) on delete set null,
  unique (child_id, date)
);
create index on public.meal_records (facility_id, date);

-- 配信時点のスナップショット。保護者はこれだけを読む（下書きは見えない）
create table public.meal_record_publications (
  child_id    uuid not null references public.children(id) on delete cascade,
  date        date not null,
  payload     jsonb not null,                      -- {meals, milk, comment, photoShow, photoPath}
  sent_at     timestamptz not null default now(),
  primary key (child_id, date)
);

create table public.meal_photos (
  id          uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  date        date not null,
  meal        text not null check (meal in ('lunch', 'snack')),
  kind        text not null check (kind in ('after', 'sample')),
  child_id    uuid references public.children(id) on delete cascade,   -- after のとき
  class_id    uuid references public.classes(id) on delete cascade,    -- sample のとき
  child_type  public.child_type,
  storage_path text not null,
  created_by  uuid references public.staff_accounts(id) on delete set null,
  created_at  timestamptz not null default now()
);
create unique index meal_photos_after_uq on public.meal_photos (child_id, date, meal) where kind = 'after';
create unique index meal_photos_sample_uq on public.meal_photos (class_id, child_type, date, meal) where kind = 'sample';

create table public.ai_analyses (
  id          uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  child_id    uuid not null references public.children(id) on delete cascade,
  date        date not null,
  meal        text not null,
  model       text not null,
  seconds     numeric,
  ok          boolean not null,
  result      jsonb,
  created_by  uuid references public.staff_accounts(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- ============ 保護者から ============
create table public.parent_messages (
  id          uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  family_id   uuid not null references public.families(id) on delete cascade,
  child_id    uuid references public.children(id) on delete cascade,
  kind        text not null check (kind in ('food', 'note', 'question')),
  body        text not null,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  read_by     uuid references public.staff_accounts(id) on delete set null
);
create index on public.parent_messages (facility_id, created_at desc);

create table public.home_logs (
  id          uuid primary key default gen_random_uuid(),
  child_id    uuid not null references public.children(id) on delete cascade,
  date        date not null,
  slot        text not null default '',            -- 朝・夜など
  food_id     text references public.foods(id),
  amount      numeric not null default 1,          -- 全部1／半分0.5／少し0.25
  photo_path  text,
  photo_kind  text check (photo_kind in ('before', 'after')),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index on public.home_logs (child_id, date);

-- 離乳食：おうちで食べた食材・試した食材の反応
create table public.food_checks (
  child_id    uuid not null references public.children(id) on delete cascade,
  food_key    text not null,                       -- r1, v2 … または食材名
  label       text not null,
  tried_on    date not null default current_date,
  reaction    text,                                -- 問題なし／口のまわりが少し赤い／食べなかった
  memo        text not null default '',
  updated_at  timestamptz not null default now(),
  primary key (child_id, food_key)
);

-- ============ 計測 ============
create table public.events (
  id          bigint generated always as identity primary key,
  t           timestamptz not null default now(),
  type        text not null,
  surface     text not null check (surface in ('parent', 'staff', 'admin')),
  user_id     uuid default auth.uid(),
  facility_id uuid references public.facilities(id) on delete set null,
  family_id   uuid references public.families(id) on delete set null,
  staff_id    uuid references public.staff_accounts(id) on delete set null,
  params      jsonb not null default '{}'
);
create index on public.events (type, t desc);
create index on public.events (facility_id, t desc);

create table public.settings (
  key   text primary key,
  value jsonb not null
);
insert into public.settings (key, value) values ('ai_model', '"claude-haiku-5-5"');

-- ============ 権限の判定 ============
create or replace function public.is_app_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from app_admins where user_id = auth.uid());
$$;

create or replace function public.my_staff() returns public.staff_accounts
language sql stable security definer set search_path = public as $$
  select * from staff_accounts where user_id = auth.uid() and active limit 1;
$$;

create or replace function public.my_staff_facility() returns uuid
language sql stable security definer set search_path = public as $$
  select facility_id from staff_accounts where user_id = auth.uid() and active limit 1;
$$;

create or replace function public.my_family_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select family_id from family_members where user_id = auth.uid();
$$;

create or replace function public.my_child_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select c.id from children c join family_members m on m.family_id = c.family_id where m.user_id = auth.uid();
$$;

create or replace function public.my_parent_facility_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct f.facility_id from families f join family_members m on m.family_id = f.id where m.user_id = auth.uid();
$$;

-- ============ RLS ============
alter table public.facilities enable row level security;
alter table public.classes enable row level security;
alter table public.families enable row level security;
alter table public.children enable row level security;
alter table public.menu_days enable row level security;
alter table public.menu_items enable row level security;
alter table public.menu_imports enable row level security;
alter table public.roster_imports enable row level security;
alter table public.foods enable row level security;
alter table public.app_admins enable row level security;
alter table public.staff_accounts enable row level security;
alter table public.family_members enable row level security;
alter table public.meal_records enable row level security;
alter table public.meal_record_publications enable row level security;
alter table public.meal_photos enable row level security;
alter table public.ai_analyses enable row level security;
alter table public.parent_messages enable row level security;
alter table public.home_logs enable row level security;
alter table public.food_checks enable row level security;
alter table public.events enable row level security;
alter table public.settings enable row level security;

-- 管理者はすべて読み書き
do $$ declare t text; begin
  foreach t in array array['facilities','classes','families','children','menu_days','menu_items','menu_imports','roster_imports','foods','app_admins','staff_accounts',
    'family_members','meal_records','meal_record_publications','meal_photos','ai_analyses','parent_messages','home_logs',
    'food_checks','events','settings'] loop
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_app_admin()) with check (public.is_app_admin())', t);
  end loop;
end $$;

-- 共通で読めるもの
create policy foods_read on public.foods for select to authenticated using (true);
create policy settings_read on public.settings for select to authenticated using (true);

-- 保育士：自分の園
create policy staff_fac_read on public.facilities for select to authenticated using (id = public.my_staff_facility());
create policy staff_cls_read on public.classes for select to authenticated using (facility_id = public.my_staff_facility());
create policy staff_child_read on public.children for select to authenticated using (facility_id = public.my_staff_facility());
create policy staff_family_read on public.families for select to authenticated using (facility_id = public.my_staff_facility());
create policy staff_menu_read on public.menu_days for select to authenticated using (facility_id = public.my_staff_facility());
create policy staff_menuitem_read on public.menu_items for select to authenticated using (facility_id = public.my_staff_facility());
create policy staff_rec_all on public.meal_records for all to authenticated
  using (facility_id = public.my_staff_facility()) with check (facility_id = public.my_staff_facility());
create policy staff_pub_read on public.meal_record_publications for select to authenticated
  using (child_id in (select id from public.children where facility_id = public.my_staff_facility()));
create policy staff_photo_all on public.meal_photos for all to authenticated
  using (facility_id = public.my_staff_facility()) with check (facility_id = public.my_staff_facility());
create policy staff_ai_all on public.ai_analyses for all to authenticated
  using (facility_id = public.my_staff_facility()) with check (facility_id = public.my_staff_facility());
create policy staff_msg_read on public.parent_messages for select to authenticated using (facility_id = public.my_staff_facility());
create policy staff_msg_update on public.parent_messages for update to authenticated
  using (facility_id = public.my_staff_facility()) with check (facility_id = public.my_staff_facility());
create policy staff_foodcheck_read on public.food_checks for select to authenticated
  using (child_id in (select id from public.children where facility_id = public.my_staff_facility()));
-- 職員一覧は同じ園の職員が読める（PIN ハッシュは列権限で隠す）
create policy staff_staff_read on public.staff_accounts for select to authenticated using (facility_id = public.my_staff_facility());

-- 保護者：自分の家族・子ども
create policy parent_fac_read on public.facilities for select to authenticated using (id in (select public.my_parent_facility_ids()));
create policy parent_cls_read on public.classes for select to authenticated using (facility_id in (select public.my_parent_facility_ids()));
create policy parent_family_read on public.families for select to authenticated using (id in (select public.my_family_ids()));
create policy parent_member_read on public.family_members for select to authenticated using (family_id in (select public.my_family_ids()));
create policy parent_member_update on public.family_members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy parent_child_read on public.children for select to authenticated using (id in (select public.my_child_ids()));
create policy parent_menu_read on public.menu_days for select to authenticated using (facility_id in (select public.my_parent_facility_ids()));
create policy parent_menuitem_read on public.menu_items for select to authenticated using (facility_id in (select public.my_parent_facility_ids()));
create policy parent_pub_read on public.meal_record_publications for select to authenticated using (child_id in (select public.my_child_ids()));
create policy parent_msg_insert on public.parent_messages for insert to authenticated
  with check (family_id in (select public.my_family_ids()) and created_by = auth.uid());
create policy parent_msg_read on public.parent_messages for select to authenticated using (family_id in (select public.my_family_ids()));
create policy parent_home_all on public.home_logs for all to authenticated
  using (child_id in (select public.my_child_ids())) with check (child_id in (select public.my_child_ids()));
create policy parent_foodcheck_all on public.food_checks for all to authenticated
  using (child_id in (select public.my_child_ids())) with check (child_id in (select public.my_child_ids()));

-- 計測イベントは誰でも自分の分を書ける（読むのは管理者だけ）
create policy events_insert on public.events for insert to authenticated with check (user_id = auth.uid());

-- PIN ハッシュは管理者・サーバー以外に見せない
revoke select (pin_hash) on public.staff_accounts from authenticated, anon;

-- ============ 関数（サーバー処理） ============

-- 保育士 PIN の確認。5回まちがえると15分ロック。成功で失敗回数を戻す。
create or replace function public.verify_staff_pin(p_staff uuid, p_pin text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare s staff_accounts;
begin
  select * into s from staff_accounts where id = p_staff for update;
  if not found or not s.active then return 'invalid'; end if;
  if s.locked_until is not null and s.locked_until > now() then return 'locked'; end if;
  if s.pin_hash = crypt(p_pin, s.pin_hash) then
    update staff_accounts set failed_attempts = 0, locked_until = null where id = p_staff;
    return 'ok';
  end if;
  update staff_accounts
     set failed_attempts = failed_attempts + 1,
         locked_until = case when failed_attempts + 1 >= 5 then now() + interval '15 minutes' else null end
   where id = p_staff;
  return case when s.failed_attempts + 1 >= 5 then 'locked' else 'wrong' end;
end $$;
revoke execute on function public.verify_staff_pin(uuid, text) from public, anon, authenticated;

create or replace function public.hash_pin(p_pin text) returns text
language sql volatile set search_path = public, extensions as $$ select crypt(p_pin, gen_salt('bf')); $$;

-- 保育士が PIN を発行・再発行する（園長のみ）。管理者も可。
create or replace function public.set_staff_pin(p_staff uuid, p_pin text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare me staff_accounts; target staff_accounts;
begin
  select * into target from staff_accounts where id = p_staff;
  me := my_staff();
  if not (is_app_admin() or (me.role = 'admin' and me.facility_id = target.facility_id)) then
    raise exception 'forbidden';
  end if;
  if p_pin !~ '^\d{4}$' then raise exception 'PIN は4桁の数字です'; end if;
  update staff_accounts set pin_hash = crypt(p_pin, gen_salt('bf')), failed_attempts = 0, locked_until = null where id = p_staff;
end $$;

create or replace function public.add_staff(p_name text, p_role text, p_pin text, p_facility uuid default null)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare me staff_accounts; fac uuid; new_id uuid;
begin
  me := my_staff();
  fac := coalesce(p_facility, me.facility_id);
  if not (is_app_admin() or (me.role = 'admin' and me.facility_id = fac)) then raise exception 'forbidden'; end if;
  if p_pin !~ '^\d{4}$' then raise exception 'PIN は4桁の数字です'; end if;
  insert into staff_accounts (facility_id, name, role, pin_hash)
  values (fac, p_name, coalesce(p_role, 'staff'), crypt(p_pin, gen_salt('bf'))) returning id into new_id;
  return new_id;
end $$;

-- 園長は同じ園の職員の停止・再開・名前変更ができる
create policy staff_admin_update on public.staff_accounts for update to authenticated
  using (facility_id = public.my_staff_facility() and (public.my_staff()).role = 'admin')
  with check (facility_id = public.my_staff_facility());
-- 自分のチュートリアル済みフラグ
create policy staff_self_update on public.staff_accounts for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 保護者が招待コードで家族につながる
create or replace function public.join_family(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception 'ログインが必要です'; end if;
  select id into fid from families where invite_code = upper(trim(p_code));
  if fid is null then raise exception '招待コードが見つかりません'; end if;
  insert into family_members (family_id, user_id) values (fid, auth.uid()) on conflict do nothing;
  return fid;
end $$;

-- 記録を配信する（スナップショットを保存）。保育士・管理者のみ。
create or replace function public.send_records(p_record_ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare me staff_accounts; r meal_records; n int := 0; ph text;
begin
  me := my_staff();
  for r in select * from meal_records where id = any(p_record_ids) loop
    if not (is_app_admin() or r.facility_id = me.facility_id) then raise exception 'forbidden'; end if;
    if r.absent then continue; end if;
    select storage_path into ph from meal_photos
      where kind = 'after' and child_id = r.child_id and date = r.date order by (meal = 'lunch') desc limit 1;
    insert into meal_record_publications (child_id, date, payload, sent_at)
    values (r.child_id, r.date, jsonb_build_object('meals', r.meals, 'milk', r.milk, 'comment', r.comment,
            'photoShow', r.photo_show, 'photoPath', case when r.photo_show then ph end), now())
    on conflict (child_id, date) do update set payload = excluded.payload, sent_at = excluded.sent_at;
    update meal_records set status = 'sent', sent_at = now(), sent_by = me.id where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- 欠席にしたら保護者側の配信を取り下げる
create or replace function public.on_record_change() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and old.status = 'sent' and new.status = 'sent'
     and (new.meals, new.milk, new.comment, new.absent, new.photo_show) is distinct from (old.meals, old.milk, old.comment, old.absent, old.photo_show)
     and new.sent_at is not distinct from old.sent_at then
    new.status := 'edited';
  end if;
  if new.absent then delete from meal_record_publications where child_id = new.child_id and date = new.date; end if;
  return new;
end $$;
create trigger meal_records_change before insert or update on public.meal_records for each row execute function public.on_record_change();

-- 招待コード（推測しにくい8文字）
create or replace function public.gen_invite_code() returns text language plpgsql volatile set search_path = public, extensions as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; out text := ''; b bytea := gen_random_bytes(8); i int;
begin
  for i in 0..7 loop
    out := out || substr(a, (get_byte(b, i) % 32) + 1, 1);
    if i = 3 then out := out || '-'; end if;
  end loop;
  return out;
end $$;
alter table public.families alter column invite_code set default public.gen_invite_code();

-- ============ Storage ============
insert into storage.buckets (id, name, public) values ('meal-photos', 'meal-photos', false) on conflict do nothing;
insert into storage.buckets (id, name, public) values ('home-photos', 'home-photos', false) on conflict do nothing;

-- パスの先頭を facility_id にする：{facility_id}/{date}/{...}.jpg
create policy "staff read/write own facility photos" on storage.objects for all to authenticated
  using (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = public.my_staff_facility()::text)
  with check (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = public.my_staff_facility()::text);
create policy "parents read published photos" on storage.objects for select to authenticated
  using (bucket_id = 'meal-photos' and name in (
    select p.payload->>'photoPath' from public.meal_record_publications p where p.child_id in (select public.my_child_ids())));
create policy "admin photos" on storage.objects for all to authenticated
  using (bucket_id in ('meal-photos', 'home-photos') and public.is_app_admin())
  with check (bucket_id in ('meal-photos', 'home-photos') and public.is_app_admin());
-- おうちの写真：{child_id}/{date}/{...}.jpg
create policy "parents home photos" on storage.objects for all to authenticated
  using (bucket_id = 'home-photos' and ((storage.foldername(name))[1])::uuid in (select public.my_child_ids()))
  with check (bucket_id = 'home-photos' and ((storage.foldername(name))[1])::uuid in (select public.my_child_ids()));
