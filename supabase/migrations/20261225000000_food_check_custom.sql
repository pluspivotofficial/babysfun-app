-- 食材チェック：保育園ごとの食材の有効・無効と、園で追加した食材
-- ・enabled=false の食材は保護者アプリ・保育園の画面・献立Labo への書き出しに出さない
-- ・added=true は園で追加した食材（献立Labo のマスタを取り込み直しても消さない）
-- ・同じ食材を別の段階にも入れられるように、主キーに段階を入れる
alter table public.food_check_foods add column if not exists enabled boolean not null default true;
alter table public.food_check_foods add column if not exists added boolean not null default false;
alter table public.food_check_foods drop constraint if exists food_check_foods_pkey;
alter table public.food_check_foods add primary key (labo_facility_id, stage, labo_food_id);
