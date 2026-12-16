-- 武蔵中原の園に、テスト用の園児・家族を入れ、ほかの園の献立を写す。
-- Supabase の SQL Editor に貼って Run。何度実行しても同じ結果になる（重複して増えない）。
-- テスト用のデータは labo の ID が TEST- で始まる。消すときは test-nakahara-cleanup.sql。

do $$
declare
  fac uuid;
  n_fac int;
  src uuid;
  d0 date := (now() at time zone 'Asia/Tokyo')::date;
  d_from date := d0 - 30;
  d_to date := (date_trunc('month', d0) + interval '2 month - 1 day')::date;   -- 来月末まで
  cls jsonb := '{}';
  fam jsonb := '{}';
  c record;
  v uuid;
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  i int;
begin
  select count(*), min(id::text)::uuid into n_fac, fac from facilities where name like '%武蔵中原%';
  if n_fac <> 1 then raise exception '「武蔵中原」を含む園が % 件あります（1件のときだけ実行できます）', n_fac; end if;

  -- クラス（名簿の取り込みと同じ「0歳クラス」の形。すでにあれば使う）
  for i in 0..5 loop
    insert into classes (facility_id, name, age_label, sort) values (fac, i || '歳クラス', i || '歳', i)
      on conflict (facility_id, name) do nothing;
    select id into v from classes where facility_id = fac and name = i || '歳クラス';
    cls := cls || jsonb_build_object(i::text, v);
  end loop;

  -- 家族（招待コードは XXXX-XXXX）
  for c in select * from (values ('TEST-F1', 'テスト'), ('TEST-F2', 'テスト'), ('TEST-F3', 'テスト')) t(lid, last_name) loop
    select id into v from families where facility_id = fac and labo_family_id = c.lid;
    if v is null then
      loop
        code := '';
        for i in 1..8 loop
          code := code || substr(chars, 1 + floor(random() * length(chars))::int, 1);
          if i = 4 then code := code || '-'; end if;
        end loop;
        exit when not exists (select 1 from families where invite_code = code);
      end loop;
      insert into families (facility_id, last_name, invite_code, labo_family_id) values (fac, c.last_name, code, c.lid) returning id into v;
    end if;
    fam := fam || jsonb_build_object(c.lid, v);
  end loop;

  -- 園児（年齢は今日から逆算。0歳は離乳食、1〜2歳、3〜5歳）
  for c in select * from (values
      ('TEST-01', 'テスト あおい', 'あおいちゃん', '女児', 7,  'baby',    '中期',  0, 'TEST-F1', '{}'::text[]),
      ('TEST-02', 'テスト いつき', 'いつきくん',   '男児', 10, 'baby',    '後期',  0, 'TEST-F3', '{卵}'::text[]),
      ('TEST-03', 'テスト うた',   'うたちゃん',   '女児', 18, 'infant',  null,    1, 'TEST-F2', '{}'::text[]),
      ('TEST-04', 'テスト えいた', 'えいたくん',   '男児', 30, 'infant',  null,    2, 'TEST-F1', '{乳}'::text[]),
      ('TEST-05', 'テスト おと',   'おとちゃん',   '女児', 44, 'toddler', null,    3, 'TEST-F1', '{}'::text[]),
      ('TEST-06', 'テスト かい',   'かいくん',     '男児', 56, 'toddler', null,    4, 'TEST-F2', '{えび,かに}'::text[]),
      ('TEST-07', 'テスト きこ',   'きこちゃん',   '女児', 68, 'toddler', null,    5, 'TEST-F3', '{}'::text[])
    ) t(lid, name, call_name, sex, months, typ, stage, age, flid, allergies) loop
    insert into children (facility_id, class_id, family_id, labo_child_id, name, call_name, sex, birth_date, age_label, type, stage, allergies, sort)
    values (fac, (cls ->> c.age::text)::uuid, (fam ->> c.flid)::uuid, c.lid, c.name, c.call_name, c.sex,
            date_trunc('month', d0 - make_interval(months => c.months))::date,
            case when c.age = 0 then c.months || 'ヶ月' else c.age || '歳' end,
            c.typ::child_type, c.stage::weaning_stage, c.allergies, 900 + c.months)
    on conflict (facility_id, labo_child_id) do nothing;
  end loop;

  -- 献立：武蔵中原に献立がない日だけ、ほかの園で献立がいちばん多い園から写す（30日前〜来月末）
  select facility_id into src from menu_items
    where facility_id <> fac and served_on between d_from and d_to
    group by facility_id order by count(*) desc limit 1;
  if src is null then
    raise notice 'ほかの園にも、この期間の献立がありません。献立は写していません';
  else
    insert into menu_items (facility_id, served_on, slot, stage, name, ingredients, is_first, substitutes, is_main, sort,
                            en, pr, fat, fib, carb, k, ca, fe, va, b1, b2, vc, salt)
    select fac, m.served_on, m.slot, m.stage, m.name, m.ingredients, m.is_first, m.substitutes, m.is_main, m.sort,
           m.en, m.pr, m.fat, m.fib, m.carb, m.k, m.ca, m.fe, m.va, m.b1, m.b2, m.vc, m.salt
    from menu_items m
    where m.facility_id = src and m.served_on between d_from and d_to
      and not exists (select 1 from menu_items x where x.facility_id = fac and x.served_on = m.served_on);

    insert into menu_days (facility_id, date, protein, method, red, yellow, green, nutrition)
    select fac, d.date, d.protein, d.method, d.red, d.yellow, d.green, d.nutrition
    from menu_days d
    where d.facility_id = src and d.date between d_from and d_to
    on conflict (facility_id, date) do nothing;
  end if;
end $$;

-- 結果：テストの家族の招待コードと、武蔵中原の献立がある日数
select f.labo_family_id as 家族, f.invite_code as 招待コード,
       string_agg(ch.name || '（' || ch.age_label || '）', '、' order by ch.sort) as 園児
from families f join facilities fa on fa.id = f.facility_id
left join children ch on ch.family_id = f.id
where fa.name like '%武蔵中原%' and f.labo_family_id like 'TEST-%'
group by f.labo_family_id, f.invite_code
union all
select '献立のある日', count(distinct served_on)::text, min(served_on)::text || ' 〜 ' || max(served_on)::text
from menu_items m join facilities fa on fa.id = m.facility_id
where fa.name like '%武蔵中原%'
order by 1;
